"""Serve this folder without caching, so that a refresh never mixes old files with new."""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Fresh(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 5190
print(f"http://127.0.0.1:{port}", flush=True)
ThreadingHTTPServer(("127.0.0.1", port), Fresh).serve_forever()
