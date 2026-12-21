"""FastAPI. Авторизация, история, файлы и один запрос на сообщение."""
import hashlib
import json
import os
import re
import secrets
import database
import time
from datetime import datetime, timedelta, timezone
from typing import Literal

import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from assistant_tools import CFG, ROOT, answer, generate_image, web_search
from rag_indexer import rebuild, retrieve

app = FastAPI()
database.initialize()
FILES = ROOT / "uploads"
FILES.mkdir(exist_ok=True)
env = ROOT / ".env"
if not env.exists():
    env.write_text("AITUNNEL_API_KEY=\n", encoding="utf-8")
load_dotenv(env)
SECRET = os.getenv("AIGO_JWT_SECRET")
if not SECRET:
    SECRET = secrets.token_hex(32)
    with env.open("a", encoding="utf-8") as file:
        file.write(f"\nAIGO_JWT_SECRET={SECRET}\n")



rebuild()


class Credentials(BaseModel):
    username: str
    password: str
    name: str = ""


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100000).hex()


def session(request: Request):
    token = request.headers.get("Authorization", "").removeprefix("Bearer ")
    try:
        claims = jwt.decode(token, SECRET, algorithms=["HS256"], options={"require": ["exp", "jti", "sub"]})
        for item in database.read()["sessions"]:
            if item["id"] == claims["jti"] and item["username"] == claims["sub"]:
                return item
    except jwt.InvalidTokenError:
        pass
    raise HTTPException(401, "Войдите в аккаунт")


def current_user(active=Depends(session)):
    return active["username"]


@app.get("/v1/auth/available")
def available(email: str):
    return {"available": database.find_user(email.strip().lower()) is None}


@app.post("/v1/auth/register", status_code=201)
def register(user: Credentials):
    email = user.username.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(email) > 254:
        raise HTTPException(400, "Проверьте email")
    if not 6 <= len(user.password) <= 128 or not 2 <= len(user.name.strip()) <= 40:
        raise HTTPException(400, "Проверьте длину имени и пароля")
    salt = secrets.token_hex(16)
    hashed = password_hash(user.password, salt)
    with database.change() as db:
        if any(u["username"] == email for u in db["users"]):
            raise HTTPException(400, "Этот email уже занят")
        db["users"].append({"username": email, "name": user.name.strip(), "salt": salt, "password_hash": hashed})
    return {"username": email}


@app.post("/v1/auth/login")
def login(user: Credentials):
    email = user.username.strip().lower()
    row = database.find_user(email)
    if not row or not secrets.compare_digest(password_hash(user.password, row["salt"]), row["password_hash"]):
        raise HTTPException(401, "Неверный email или пароль")
    sid = secrets.token_hex(16)
    expires = int((datetime.now(timezone.utc) + timedelta(days=7)).timestamp())
    token = jwt.encode({"sub": email, "jti": sid, "exp": expires}, SECRET, algorithm="HS256")
    with database.change() as db:
        db["sessions"] = [s for s in db["sessions"] if s["expires"] > time.time()]
        db["sessions"].append({"id": sid, "username": email, "expires": expires})
    return {"username": email, "name": row["name"], "token": token}


@app.post("/v1/auth/logout", status_code=204)
def logout(active=Depends(session)):
    with database.change() as db:
        db["sessions"] = [s for s in db["sessions"] if s["id"] != active["id"]]


@app.get("/v1/auth/me")
def me(username: str = Depends(current_user)):
    row = database.find_user(username)
    if not row:
        raise HTTPException(401, "Пользователь не найден")
    return {"username": username, "name": row["name"]}



@app.get("/v1/models")
def models():
    # Список фиксирован в config.yaml, запрос к провайдеру здесь не нужен.
    ids = [CFG["ollama_model"], CFG["cloud_model"], *CFG["cloud_models"]]
    return {"data": [{"id": model, "owned_by": "aigo"} for model in ids],
            "extra": [{"id": key, "name": name} for key, name in CFG["cloud_models"].items()]}


@app.get("/v1/chats")
def chats(username: str = Depends(current_user)):
    titles = {}
    for message in database.read()["messages"]:
        if message["username"] == username:
            key = message["chat_id"]
            titles[key] = titles.pop(key, message["content"][:42])
    return [{"id": key, "title": titles[key]} for key in reversed(titles)]


@app.get("/v1/chats/{chat_id}")
def history(chat_id: str, username: str = Depends(current_user)):
    return [{k: m[k] for k in ("role", "content", "file", "sources", "proposal") if k in m}
            for m in database.read()["messages"] if m["username"] == username and m["chat_id"] == chat_id]


@app.delete("/v1/chats/{chat_id}", status_code=204)
def delete_chat(chat_id: str, username: str = Depends(current_user)):
    with database.change() as db:
        db["messages"] = [m for m in db["messages"] if m["username"] != username or m["chat_id"] != chat_id]


def store_file(username, name, data, image=False):
    key = secrets.token_hex(20)
    (FILES / key).write_bytes(data)
    item = {"id": key, "name": name, "image": image}
    with database.change() as db:
        db["files"].append({**item, "username": username})
    return item


@app.post("/v1/upload")
async def upload(file: UploadFile, username: str = Depends(current_user)):
    data = await file.read(10 * 1024 * 1024 + 1)
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "Максимальный размер файла — 10 МБ")
    return store_file(username, file.filename or "Файл", data)


@app.get("/v1/files/{key}")
def download(key: str, username: str = Depends(current_user)):
    row = database.owned_file(username, key)
    if not row or not (FILES / key).is_file():
        raise HTTPException(404, "Файл не найден")
    return FileResponse(FILES / key, media_type="image/png" if row["image"] else "application/octet-stream",
                        filename=None if row["image"] else row["name"],
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


def memory(username, command=""):
    if command and command != "?":
        remove = command.lower().startswith("забыть ")
        key, _, value = command.partition("=")
        key = (command[7:] if remove else key).strip().lower()
        if not key or (not remove and not value.strip()):
            raise HTTPException(400, "Введите факт в формате «Город = Казань»")
        with database.change() as db:
            db["facts"] = [f for f in db["facts"] if f["username"] != username or f["name"] != key]
            if not remove:
                db["facts"].append({"username": username, "name": key, "value": value.strip()})
    return "\n".join(sorted(f"{f['name']}: {f['value']}" for f in database.read()["facts"]
                            if f["username"] == username))


# Распознаём прямую команду, чтобы не менять обычные ответы.
TASK_COMMAND = re.compile(
    r"^(?:пожалуйста[,\s]+)?(?:создай(?:те)?|добавь(?:те)?|составь(?:те)?|сделай(?:те)?)"
    r"[,\s]+(?:(?:мне|пожалуйста|новую)[,\s]+){0,3}задачу\b", re.I)


def parse_task(reply):
    # ID и состояние задаёт приложение. Модель предлагает только название и шаги.
    try:
        raw = re.sub(r"^\x60{3}(?:json)?\s*|\s*\x60{3}$", "", reply.strip(), flags=re.I)
        data = json.loads(raw)
        if not isinstance(data, dict) or data.get("type") != "task":
            raise ValueError
        title, steps = data.get("title"), data.get("steps")
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 150:
            raise ValueError
        if not isinstance(steps, list) or not 1 <= len(steps) <= 20:
            raise ValueError
        if any(not isinstance(s, str) or not 1 <= len(s.strip()) <= 300 for s in steps):
            raise ValueError
        return {"id": secrets.token_hex(16), "status": "pending", "title": title.strip(),
                "steps": [s.strip() for s in steps]}
    except (ValueError, RecursionError):
        raise HTTPException(502, "Не удалось разобрать задачу. Попросите модель составить от 1 до 20 шагов.")


class Message(BaseModel):
    chat_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")
    text: str = Field(max_length=8000)
    model: str
    mode: Literal["chat", "web", "knowledge", "image", "memory"]
    file_id: str | None = None


@app.post("/v1/chat/completions")
async def send(message: Message, username: str = Depends(current_user)):
    # Принимаем только модели из списка приложения.
    if message.model not in ("local", "cloud") and message.model not in CFG["cloud_models"]:
        raise HTTPException(400, "Выберите модель из списка")
    text = message.text.strip()
    attachment = None
    if message.file_id:
        row = database.owned_file(username, message.file_id)
        if not row or row["image"]:
            raise HTTPException(404, "Вложение не найдено")
        attachment = {"id": message.file_id, "name": row["name"], "image": False}

    if not text and not (attachment and message.mode == "chat"):
        raise HTTPException(400, "Введите сообщение")

    sources = []
    picture = None
    proposal = None
    if message.mode == "image":
        picture = store_file(username, "AIGO.png", await generate_image(text), True)
        reply = "Готово"
    elif message.mode == "memory":
        reply = memory(username, text) or "Память пока пуста"
    elif not text:
        reply = "Файл сохранён"
    else:
        if message.mode == "knowledge":
            sources = retrieve(text)
        if message.mode == "web":
            sources = await web_search(text)
        if message.mode != "chat" and not sources:
            reply = "Ничего не найдено. Попробуйте другие ключевые слова."
        else:
            previous = history(message.chat_id, username)
            if message.mode == "chat" and TASK_COMMAND.match(text):
                reply = await answer(text, message.model, previous, "", [], task=True)
                proposal = parse_task(reply)
                reply = "Предложение задачи"
            else:
                reply = await answer(text, message.model, previous, memory(username), sources)

    links = [{"title": s["title"], "url": s.get("url")} for s in sources]
    with database.change() as db:
        for role, content, file, refs in [
            ("user", text or attachment["name"], attachment, []),
            ("assistant", reply, picture, links)
        ]:
            db["messages"].append({"username": username, "chat_id": message.chat_id, "role": role,
                                   "content": content, "file": file, "sources": refs})
        if proposal:
            db["messages"][-1]["proposal"] = proposal
    return history(message.chat_id, username)
