"""Loopback-only demo. Uploaded images and results are not persisted."""
import base64
import json
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from extractor import BASE, MAX_BYTES, extract_document
from review_store import save_review

PORT = 8787
BUSY = threading.Lock()


class OCRServer(ThreadingHTTPServer):
    def server_bind(self):
        # On Windows, address reuse can leave two app versions on one port.
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def reply(self, status, body, mime="application/json; charset=utf-8"):
        payload = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(payload)

    def valid_host(self):
        return self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def do_GET(self):
        if not self.valid_host():
            return self.reply(403, {"error": "Use the localhost address."})
        assets = {"/": ("index.html", "text/html; charset=utf-8"),
                  "/app.js": ("app.js", "text/javascript; charset=utf-8"),
                  "/style.css": ("style.css", "text/css; charset=utf-8")}
        asset = assets.get(self.path)
        if not asset:
            return self.reply(404, {"error": "Not found"})
        self.reply(200, (BASE / "web" / asset[0]).read_bytes(), asset[1])

    def do_POST(self):
        if not self.valid_host() or self.headers.get("Origin") not in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"):
            return self.reply(403, {"error": "Upload through the local review screen."})
        if self.path not in ("/api/extract", "/api/reviews"):
            return self.reply(404, {"error": "Not found"})
        if not BUSY.acquire(blocking=False):
            return self.reply(429, {"error": "Another extraction is running. Retry shortly."})
        try:
            self.connection.settimeout(40)
            size = int(self.headers.get("Content-Length", "0"))
            if self.path == "/api/reviews" and not 0 < size <= 512 * 1024:
                raise ValueError("Reviewed record is too large to save.")
            if not 0 < size <= MAX_BYTES * 4 // 3 + 4096:
                raise ValueError("Upload must be smaller than 10 MB.")
            body = json.loads(self.rfile.read(size))
            if self.path == "/api/reviews":
                return self.reply(200, {"reviewId": save_review(body)})
            content = base64.b64decode(body["image"], validate=True)
            enhance = body.get("enhance", True)
            if not isinstance(enhance, bool):
                raise ValueError("Invalid enhancement setting.")
            self.reply(200, extract_document(content, enhance=enhance, rotation=body.get("rotation", 0),
                                            layout=body.get("layout", "detect"), page=body.get("page", 1), preview=True))
        except (ValueError, KeyError, TypeError) as exc:
            self.reply(400, {"error": str(exc)})
        except Exception:
            self.reply(500, {"error": "Could not save the local review." if self.path == "/api/reviews" else
                            "Extraction failed. Check the local installation or retry with another file."})
        finally:
            BUSY.release()


if __name__ == "__main__":
    print(f"CareGuide OCR: http://127.0.0.1:{PORT} (Ctrl+C to stop)", flush=True)
    server = OCRServer(("127.0.0.1", PORT), Handler)
    server.daemon_threads = True
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
