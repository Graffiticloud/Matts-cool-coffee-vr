"""Convert a splat capture (.ply/.splat/.ksplat/.sog/.spz) to compact .spz with Spark's own transcoder, headless.
Needs: npm i three@0.180.0 @sparkjsdev/spark@2.4.0 in WORK, and Playwright Chromium.
usage: python3 -I transcode.py WORK in.ply out.spz [--max-sh 1] [--opacity 0.02] [--clip x0,y0,z0,x1,y1,z1]"""
import sys, os, base64, shutil, argparse, threading, functools, http.server
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('work'); ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--max-sh', type=int, default=1); ap.add_argument('--opacity', type=float); ap.add_argument('--clip')
a = ap.parse_args(); work = os.path.abspath(a.work)
shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'page.html'), os.path.join(work, '_spz.html'))
name = '_in' + os.path.splitext(a.src)[1].lower(); shutil.copy(a.src, os.path.join(work, name))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=work))
threading.Thread(target=srv.serve_forever, daemon=True).start()
opts = {'maxSh': a.max_sh}
if a.opacity is not None: opts['opacityThreshold'] = a.opacity
if a.clip: v = [float(x) for x in a.clip.split(',')]; opts['clipXyz'] = {'min': v[:3], 'max': v[3:]}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.set_default_timeout(120000)
    pg.on('pageerror', lambda e: print('PAGEERR', e))
    pg.goto(f'http://127.0.0.1:{srv.server_port}/_spz.html'); pg.wait_for_function('window.ready === true')
    r = pg.evaluate('([u, o]) => window.transcode(u, o)', ['/' + name, opts]); b.close()
srv.shutdown(); os.remove(os.path.join(work, name)); os.remove(os.path.join(work, '_spz.html'))
open(a.out, 'wb').write(base64.b64decode(r['b64']))
print(f"{a.out}: {os.path.getsize(a.out)/1e6:.2f} MB (from {os.path.getsize(a.src)/1e6:.2f} MB), clipped {r['clipped']}")
