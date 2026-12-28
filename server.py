"""手元で開くための静的サーバー (127.0.0.1 だけ)。使い方: python server.py [ポート]"""
import functools
import http.server
import os
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128   # 既定の 5 だと、JS とシェーダーを一度に取りに来たときに断ることがある


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.wgsl': 'text/plain; charset=utf-8'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8786
    root = os.path.dirname(os.path.abspath(__file__))
    print(f'http://127.0.0.1:{port}/  (Ctrl+C to stop)')
    Server(('127.0.0.1', port), functools.partial(Handler, directory=root)).serve_forever()
