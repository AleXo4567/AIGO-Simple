"""Локальный запуск AIGO Simple в Windows x64."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess as sp
import sys
import tempfile
import threading
import time
import urllib.request
import webbrowser
import zipfile

ROOT = Path(__file__).resolve().parents[1]
RT = ROOT / ".runtime"
BACK = ROOT / "backend"
NODE = RT / "node/node-v24.15.0-win-x64"
SITE = "http://127.0.0.1:4216"
PY = sys.executable
children = []
stop = threading.Event()


def download(name, url, expected):
    target = RT / name
    if not target.exists():
        print(f"Загрузка {name}…")
        tmp = target.with_name(name + ".part")
        for attempt in range(4):
            result = sp.run(["curl.exe", "-fL", "--connect-timeout", "25",
                             "--speed-limit", "1024", "--speed-time", "90",
                             "--progress-bar", "--continue-at", "-", "-o", tmp, url])
            if not result.returncode:
                break
            if result.returncode not in (6, 7, 18, 28, 35, 52, 55, 56, 92) or attempt == 3:
                result.check_returncode()
            print(f"Соединение прервано. Повторная загрузка {name}…")
            time.sleep(2 ** attempt)
        tmp.replace(target)
    with target.open("rb") as f:
        actual = hashlib.file_digest(f, "sha256").hexdigest()
    if actual != expected:
        target.unlink()
        raise RuntimeError(f"Контрольная сумма {name} не совпала. Повторите запуск.")
    return target


def unpack(name, url, digest):
    folder = RT / name
    if folder.is_dir():
        return
    archive = download(name + ".zip", url, digest)
    with tempfile.TemporaryDirectory(dir=RT) as tmp:
        extracted = Path(tmp) / name
        with zipfile.ZipFile(archive) as z:
            z.extractall(extracted)
        extracted.rename(folder)
    archive.unlink()


def install(folder, files, marker, command):
    fingerprint = hashlib.sha256(b"\0".join(
        (folder / f).read_bytes().replace(b"\r\n", b"\n") for f in files
    )).hexdigest()
    stamp = folder / marker
    if stamp.exists() and stamp.read_text() == fingerprint:
        return
    print("Установка зависимостей:", folder.name)
    sp.run(command, cwd=folder, check=True)
    stamp.write_text(fingerprint)


def setup():
    unpack("node", "https://nodejs.org/dist/v24.15.0/node-v24.15.0-win-x64.zip",
           "cc5149eabd53779ce1e7bdc5401643622d0c7e6800ade18928a767e940bb0e62")
    os.environ["PATH"] = os.pathsep.join([str(NODE), os.environ["PATH"]])
    os.environ.update(NG_CLI_ANALYTICS="false", npm_config_cache=str(RT / "npm-cache"),
                      PIP_DISABLE_PIP_VERSION_CHECK="1", PIP_CACHE_DIR=str(RT / "pip-cache"),
                      NO_PROXY="localhost,127.0.0.1,::1")
    install(BACK, ["requirements.txt", "requirements-win.lock"], RT / "python/.installed",
            [PY, "-m", "pip", "install", "--no-warn-script-location", "--only-binary=:all:",
             "--timeout", "60",
             "-r", "requirements.txt", "-c", "requirements-win.lock"])
    for directory in ("client", "server"):
        install(ROOT / directory, ["package.json", "package-lock.json"], "node_modules/.installed",
                [NODE / "node.exe", NODE / "node_modules/npm/bin/npm-cli.js",
                 "ci", "--include=dev", "--no-fund", "--no-audit"])


def start(folder, *command):
    process = sp.Popen(command, cwd=folder, stdin=sp.DEVNULL)
    children.append(process)
    return process


def check_services():
    for process in children:
        if process.poll() is not None:
            raise RuntimeError(f"Служба завершилась: {process.args[0]} (код {process.returncode})")


def wait_ready(url, seconds=120):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        check_services()
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                return json.load(response)
        except OSError:
            time.sleep(0.5)
    raise RuntimeError(f"Сервис не ответил: {url}")


def port_in_use(port):
    with socket.socket() as sock:
        sock.settimeout(0.5)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def running_aigo():
    local_http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with local_http.open(SITE + "/", timeout=3) as response:
            if b"<title>AIGO</title>" not in response.read(8192):
                return False
        with local_http.open(SITE + "/v1/models", timeout=3) as response:
            aigo_models = {item["id"] for item in json.load(response)["data"]
                           if item.get("owned_by") == "aigo"}
        return bool(aigo_models)
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return False


def stop_children():
    for child in reversed(children):
        if child.poll() is None:
            child.terminate()
            child.wait(timeout=10)
    children.clear()


def stop_on_enter():
    try:
        input()
        stop.set()
    except EOFError:
        pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", choices=["skip"], help=argparse.SUPPRESS)  # Совместимость со старой командой запуска
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--setup-only", action="store_true")
    parser.add_argument("--reuse-running", action="store_true")
    args = parser.parse_args()
    if not args.setup_only:
        ports = (4216, 3016, 8016)
        occupied = [str(port) for port in ports if port_in_use(port)]
        if occupied:
            if args.reuse_running and len(occupied) == len(ports) and running_aigo():
                print(f"AIGO уже работает: {SITE}/\nСерверы остаются в исходном окне запуска.")
                if not args.no_browser:
                    webbrowser.open(SITE + "/")
                return
            raise SystemExit(f"Заняты порты: {', '.join(occupied)}. "
                             "Остановите предыдущий запуск или освободите эти порты и повторите попытку.")
    setup()
    if args.setup_only:
        return
    start(BACK, PY, "-m", "uvicorn", "orchestrator:app", "--host", "127.0.0.1", "--port", "8016")
    wait_ready("http://127.0.0.1:8016/v1/models")
    start(ROOT / "server", NODE / "node.exe", "node_modules/ts-node/dist/bin.js", "src/index.ts")
    wait_ready("http://127.0.0.1:3016/v1/models")
    start(ROOT / "client", NODE / "node.exe", "node_modules/@angular/cli/bin/ng.js",
          "serve", "--host", "127.0.0.1", "--port", "4216")
    wait_ready(SITE + "/v1/models")
    print(f"\nAIGO Simple готова: {SITE}/\nДля остановки нажмите Enter в этом окне.")
    if not args.no_browser:
        webbrowser.open(SITE + "/")
    threading.Thread(target=stop_on_enter, daemon=True).start()
    while not stop.wait(1):
        check_services()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    finally:
        stop_children()
