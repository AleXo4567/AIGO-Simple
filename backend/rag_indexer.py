"""Локальная база знаний. Обновляется при запуске сервера."""
import re
import sqlite3
from pathlib import Path

FOLDER = Path(__file__).parent / "knowledge"
INDEX = sqlite3.connect(":memory:", check_same_thread=False)


def rebuild():
    FOLDER.mkdir(exist_ok=True)
    with INDEX as db:
        db.execute("CREATE VIRTUAL TABLE IF NOT EXISTS notes USING fts5(source UNINDEXED, body)")
        db.execute("DELETE FROM notes")
        for path in FOLDER.rglob("*"):
            if path.suffix.lower() not in {".txt", ".md"} or not path.is_file():
                continue
            text = path.read_text(encoding="utf-8-sig", errors="replace")
            for pos in range(0, len(text), 800):
                db.execute("INSERT INTO notes VALUES (?, ?)", (path.name, text[pos:pos+1000]))


def retrieve(question: str) -> list[dict]:
    words = re.findall(r"[^\W_]{3,}", question.lower())
    query = " OR ".join(f'"{w[:7]}"*' for w in words[:20] if w not in {"как", "что", "для", "это", "или"})
    if not query:
        return []
    with INDEX as db:
        rows = db.execute("SELECT source, body FROM notes WHERE notes MATCH ? ORDER BY rank LIMIT 3", (query,))
        return [{"title": name, "text": text} for name, text in rows]


if __name__ == "__main__":
    rebuild()
