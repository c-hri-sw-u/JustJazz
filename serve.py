"""Serve this folder, and pass the band's questions on to a decision model.

Nothing is cached, so that a refresh never mixes old files with new. The key stays in
.env.local: this server reads it, and never sends it, or any other hidden file, to a page.
"""
import http.client
import json
import os
import queue
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

HERE = os.path.dirname(os.path.abspath(__file__))
HOST = "openrouter.ai"
MODEL = "perplexity/pplx-decider-flash-v1.2"  # fast, cheap, and fits the occasion: see tools/compare.js
PATIENCE = 2  # seconds; by then the band has long decided for itself
LONGEST = 12_000  # bytes in one question
port = int(sys.argv[1]) if len(sys.argv) > 1 else 5190


def settings():
    """Read afresh each time, so that a key can be added while this runs."""
    found = {}
    try:
        with open(os.path.join(HERE, ".env.local"), encoding="utf-8") as f:
            for line in f:
                name, eq, value = line.strip().removeprefix("export ").partition("=")
                if eq and not name.startswith("#"):
                    found[name.strip()] = value.strip().strip("\"'")
    except FileNotFoundError:
        pass
    get = lambda name: found.get(name) or os.environ.get(name)
    return get("OPENROUTER_API_KEY"), get("JAZZ_MODEL") or MODEL


idle = queue.LifoQueue()  # connections kept open: a new one costs time the band does not have


def ask(key, body):
    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    while True:
        try:
            line, kept = idle.get_nowait(), True
        except queue.Empty:
            line, kept = http.client.HTTPSConnection(HOST, timeout=PATIENCE), False
        try:
            line.request("POST", "/api/v1/decisions", body, headers)
            reply = line.getresponse()
            status, text = reply.status, reply.read()
        except TimeoutError:
            line.close()
            raise
        except (http.client.HTTPException, OSError):
            line.close()
            if kept:
                continue  # it had been closed at the other end: try another
            raise
        idle.put(line)
        return status, text


class Server(ThreadingHTTPServer):
    # The page asks for dozens of files at once. With the usual 5 in line, the rest are turned
    # away, and the page may not start.
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args):
        super().__init__(*args, directory=HERE)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        if any(part.startswith(".") for part in unquote(self.path.split("?")[0]).replace("\\", "/").split("/")):
            self.send_error(404)
            return None
        return super().send_head()

    def say(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/api/decide":
            return super().do_GET()
        key, model = settings()
        self.say(200, {"ready": bool(key), "model": model})

    def do_POST(self):
        self.close_connection = True
        # Only this page may spend the key: not another site, nor a name that points here.
        ours = self.headers.get("Host") in (f"127.0.0.1:{port}", f"localhost:{port}")
        if self.path != "/api/decide" or not ours or self.headers.get("Content-Type") != "application/json":
            return self.say(403, {"error": "not allowed"})
        key, model = settings()
        if not key:
            return self.say(503, {"error": "no OPENROUTER_API_KEY in .env.local"})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= LONGEST:
                raise ValueError
            asked = json.loads(self.rfile.read(size))
            body = json.dumps({"model": model, "state": asked["state"], "questions": asked["questions"]})
        except (ValueError, KeyError, TypeError):
            return self.say(400, {"error": "not a question"})
        try:
            status, text = ask(key, body)
            data = json.loads(text)
        except TimeoutError:
            return self.say(504, {"error": "too slow"})
        except (http.client.HTTPException, OSError, ValueError):
            return self.say(502, {"error": "no answer"})
        if status != 200:
            error = data.get("error") if isinstance(data, dict) else None
            print(f"model: {status} {error}", flush=True)
            return self.say(502, {"error": "refused", "status": status})
        self.say(200, {"answers": data.get("answers", {}), "cost": (data.get("usage") or {}).get("cost")})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"http://127.0.0.1:{port}", flush=True)
    Server(("127.0.0.1", port), Handler).serve_forever()
