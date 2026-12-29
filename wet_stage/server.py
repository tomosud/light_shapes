"""手元で開くための静的サーバー (127.0.0.1 だけ)。使い方: python server.py [ポート] | --open (空いているポートを探してブラウザーで開く)"""
import functools
import http.server
import os
import socket
import sys
import webbrowser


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
    busy = lambda p: socket.socket().connect_ex(('127.0.0.1', p)) == 0   # Windows では使用中のポートにも重ねて入れてしまうので、先に確かめる
    show = '--open' in sys.argv
    port = next(p for p in range(8797, 8897) if not busy(p)) if show or len(sys.argv) < 2 else int(sys.argv[1])
    root = os.path.dirname(os.path.abspath(__file__))
    print(f'http://127.0.0.1:{port}/  (Ctrl+C to stop)')
    server = Server(('127.0.0.1', port), functools.partial(Handler, directory=root))
    if show:
        webbrowser.open(f'http://127.0.0.1:{port}/')
    server.serve_forever()
