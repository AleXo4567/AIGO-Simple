"""Единый файл для Express и FastAPI. Изменения выполняются под общей блокировкой."""
import json
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILE = ROOT.parent / "server" / "db.json"
LOCK = FILE.with_suffix(".json.lock")


def _load():
    return json.loads(FILE.read_text(encoding="utf-8-sig"))


@contextmanager
def locked():
    FILE.parent.mkdir(parents=True, exist_ok=True)
    for _ in range(500):
        try:
            LOCK.touch(exist_ok=False)
            break
        except (FileExistsError, PermissionError):
            time.sleep(0.01)
    else:
        raise TimeoutError("Не удалось получить блокировку db.json")
    try:
        yield
    finally:
        LOCK.unlink()


def read():
    # Windows может отказать в замене файла, пока другой процесс его читает.
    with locked():
        return _load()


@contextmanager
def change():
    with locked():
        db = _load() if FILE.exists() else {"tasks": [], "nextId": 1}
        yield db
        temp = FILE.with_suffix(".json.tmp")
        temp.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")
        temp.replace(FILE)


def import_legacy(db, source):
    # Прежняя база открывается только для чтения. Порядок сообщений сохраняется.
    with sqlite3.connect(source.as_uri() + "?mode=ro", uri=True) as old:
        old.row_factory = sqlite3.Row
        for table in ("users", "messages", "facts", "files"):
            db[table] = [dict(row) for row in old.execute(f"SELECT * FROM {table} ORDER BY rowid")]
    for item in db["messages"]:
        item["file"] = json.loads(item.pop("attachment") or "null")
        item["sources"] = json.loads(item["sources"] or "[]")
    for item in db["files"]:
        item["image"] = bool(item["image"])


def initialize():
    with change() as db:
        if not isinstance(db.get("tasks"), list) or not isinstance(db.get("nextId"), int):
            raise ValueError("Проверьте структуру server/db.json")
        source = ROOT / "history.db"
        if "users" not in db and source.exists():
            import_legacy(db, source)
        for key in ("users", "messages", "facts", "files", "sessions"):
            db.setdefault(key, [])
            if not isinstance(db[key], list):
                raise ValueError(f"Некорректный раздел {key}")


def find_user(email):
    return next((u for u in read()["users"] if u["username"] == email), None)


def owned_file(username, key):
    return next((f for f in read()["files"] if f["username"] == username and f["id"] == key), None)
