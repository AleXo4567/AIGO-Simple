"""Проверки на временной копии. Интернет и ключ провайдера не нужны."""
import hashlib
import json
import secrets
import shutil
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient


class SimpleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        root = Path(temp.name).resolve()
        backend = root / "backend"
        backend.mkdir()
        (backend / "knowledge").mkdir()
        for name in ("database.py", "orchestrator.py", "assistant_tools.py", "rag_indexer.py",
                     "config.yaml", "knowledge/AIGO.txt"):
            shutil.copy(Path(__file__).parent / name, backend / name)
        (root / "server").mkdir()
        cls.path = root / "server" / "db.json"
        cls.path.write_text('{"tasks":[{"id":7}],"nextId":8}')
        cls.user = {"username": "student@example.com", "password": secrets.token_hex(8)}
        hashed = hashlib.pbkdf2_hmac("sha256", cls.user["password"].encode(), b"salt", 100000).hex()
        with sqlite3.connect(backend / "history.db") as db:
            db.executescript("""
                CREATE TABLE users(username, name, salt, password_hash);
                CREATE TABLE messages(id INTEGER PRIMARY KEY, username, chat_id, role, content, attachment, sources);
                CREATE TABLE files(id, username, name, image);
                CREATE TABLE facts(username, name, value);
                INSERT INTO messages VALUES (1,'student@example.com','old','user','Привет','null','[]');
                INSERT INTO facts VALUES ('student@example.com','город','Казань');
                INSERT INTO files VALUES ('oldfile','student@example.com','old.txt',0);
            """)
            db.execute("INSERT INTO users VALUES (?, 'Student', 'salt', ?)", (cls.user["username"], hashed))
        db.close()
        sys.path.insert(0, str(backend))
        cls.addClassCleanup(sys.path.remove, str(backend))
        import orchestrator
        cls.api = orchestrator
        assert orchestrator.database.FILE == cls.path
        cls.client = TestClient(orchestrator.app)

    def login(self, credentials):
        response = self.client.post("/v1/auth/login", json=credentials)
        self.assertEqual(response.status_code, 200)
        return {"Authorization": "Bearer " + response.json()["token"]}

    def test_import(self):
        self.api.database.initialize()
        headers = self.login(self.user)
        self.assertEqual(self.client.get("/v1/chats/old", headers=headers).json()[0]["content"], "Привет")
        data = json.loads(self.path.read_text(encoding="utf-8"))
        self.assertEqual(data["tasks"], [{"id": 7}])
        self.assertEqual(data["nextId"], 8)
        self.assertEqual(data["facts"][0]["value"], "Казань")
        self.assertEqual(data["files"][0]["id"], "oldfile")
        self.assertEqual(sum(m["chat_id"] == "old" for m in data["messages"]), 1)

    def test_access(self):
        other = {"name": "Second", "username": "two@example.com", "password": secrets.token_hex(8)}
        register = "/v1/auth/register"
        self.assertEqual(self.client.post(register, json=other).status_code, 201)
        self.assertEqual(self.client.post(register, json=other).status_code, 400)
        self.assertEqual(self.client.post(register, json={**other, "username":"test@example.com", "name":" " * 3}).status_code, 400)
        first = self.login(self.user)
        second = self.login(other)
        item = self.client.post("/v1/upload", files={"file": ("sample.txt", b"sample")}, headers=first).json()
        url = "/v1/files/" + item["id"]
        self.assertEqual(self.client.get(url).status_code, 401)
        self.assertEqual(self.client.get(url, headers=second).status_code, 404)
        self.assertEqual(self.client.get(url, headers=first).content, b"sample")
        self.assertEqual(self.client.post("/v1/auth/logout", headers=first).status_code, 204)
        self.assertEqual(self.client.get(url, headers=first).status_code, 401)
        self.assertEqual(self.client.get("/v1/auth/me", headers=second).status_code, 200)

    def test_model_selection(self):
        headers = self.login(self.user)
        body = {"chat_id": "models", "mode": "chat", "text": "Привет"}
        deepseek = "deepseek-v4.1-flash-1214"
        models = self.client.get("/v1/models").json()["extra"]
        self.assertIn(deepseek, [item["id"] for item in models])
        with patch("assistant_tools.request_api", new_callable=AsyncMock) as api:
            api.return_value = {"choices": [{"message": {"content": "OK"}}]}
            for model, expected in [("local", self.api.CFG["ollama_model"]),
                                    ("cloud", self.api.CFG["cloud_model"]), (deepseek, deepseek)]:
                body["model"] = model
                response = self.client.post("/v1/chat/completions", headers=headers, json=body)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(api.call_args.args[1]["model"], expected)
                self.assertEqual(api.call_args.args[2], model != "local")
            body["model"] = "unknown"
            self.assertEqual(self.client.post("/v1/chat/completions", headers=headers, json=body).status_code, 400)
            self.assertEqual(api.await_count, 3)

    def test_task_proposal(self):
        headers = self.login(self.user)
        body = {"chat_id": "plan", "mode": "chat", "model": "cloud", "text": "Создай мне задачу по WEB"}
        def send():
            return self.client.post("/v1/chat/completions", headers=headers, json=body)

        with patch.object(self.api, "answer", AsyncMock()) as answer:
            for invalid in ("oops", "[]", '{"type":"task","title":"WEB","steps":[" "]}'):
                answer.return_value = invalid
                self.assertEqual(send().status_code, 502)
            answer.return_value = '{"type":"task","title":"WEB","steps":["Angular","CRUD"]}'
            proposal = send().json()[-1]["proposal"]
            self.assertTrue(answer.call_args.kwargs["task"])
            self.assertEqual(proposal["steps"], ["Angular", "CRUD"])
            self.assertEqual(proposal["status"], "pending")
            self.assertEqual(self.api.database.read()["tasks"], [{"id": 7}])
            body["text"] = "Как создать задачу?"
            self.assertNotIn("proposal", send().json()[-1])

    def test_assistant(self):
        headers = self.login(self.user)
        def send(mode):
            body = {"chat_id":"demo","mode":mode,"model":"local","text":"Angular"}
            res = self.client.post("/v1/chat/completions", headers=headers, json=body)
            self.assertEqual(res.status_code, 200)
            return res.json()[-1]
        with patch.object(self.api, "answer", AsyncMock(return_value="OK")):
            self.assertEqual(send("knowledge")["sources"][0]["title"], "AIGO.txt")
            with patch.object(self.api, "web_search", AsyncMock(return_value=[{"title":"Test","text":"test"}])):
                self.assertEqual(send("web")["sources"][0]["title"], "Test")
        with patch.object(self.api, "generate_image", AsyncMock(return_value=b"test-image")):
            url = "/v1/files/" + send("image")["file"]["id"]
            self.assertEqual(self.client.get(url, headers=headers).content, b"test-image")
            self.assertEqual(self.client.get(url).status_code, 401)


if __name__ == "__main__":
    unittest.main()
