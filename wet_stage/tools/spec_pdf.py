"""docs/spec.md を docs/spec.pdf にする (Python の markdown と Chrome が要る)。使い方: python tools/spec_pdf.py [spec | cost]"""
import asyncio, os, pathlib, re, sys
import markdown
from playwright.async_api import async_playwright
D = pathlib.Path(__file__).resolve().parent.parent / 'docs'; NAME = sys.argv[1] if len(sys.argv) > 1 else 'spec'
CSS = '''@page{size:A4;margin:15mm 13mm 16mm}body{font:10pt/1.62 "Yu Gothic UI",Meiryo,sans-serif;color:#1c2430}h1{font-size:19pt;margin:0 0 6px;padding-bottom:5px;border-bottom:3px solid #1f6fd0}h2{font-size:14pt;margin:1.5em 0 .5em;padding-bottom:3px;border-bottom:1px solid #cfd6df;break-after:avoid}h3{font-size:11.5pt;margin:1.2em 0 .35em;color:#174f94;break-after:avoid}p,ul,ol{margin:.45em 0}li{margin:.12em 0}
table{border-collapse:collapse;margin:.6em 0;font-size:8.9pt;line-height:1.5;width:100%}tr{break-inside:avoid}th,td{border:1px solid #cfd6df;padding:3px 7px;vertical-align:top;text-align:left}thead{display:table-header-group}th{background:#eaf1f9}tr:nth-child(even) td{background:#f8fafc}table.kv th{white-space:nowrap}
code{font:8.6pt Consolas,"MS Gothic",monospace;background:#f0f3f6;padding:0 3px;border-radius:3px}pre{background:#f5f7f9;border:1px solid #d5dbe2;border-radius:5px;padding:7px 10px;break-inside:avoid;line-height:1.45}pre code{background:none;padding:0}
figure{margin:.7em 0;break-inside:avoid;text-align:center}figure img{width:100%;max-height:228mm;object-fit:contain}figcaption{font-size:8.8pt;color:#4b5563;margin-top:2px;text-align:left}img[src="cone.svg"],img[src="taps.svg"]{width:76%}img[src="plan.svg"]{width:80%}img[src="fast.jpg"]{max-height:116mm}img[src="maps.png"]{width:88%;image-rendering:pixelated}'''
def keep(m):   # 短い表はページをまたがせない
    return m.group(0).replace('<table', '<table style="break-inside:avoid"', 1) if m.group(0).count('<tr') <= 14 else m.group(0)
def html():
    t = (D / f'{NAME}.md').read_text(encoding='utf-8'); m = markdown.Markdown(extensions=['tables', 'fenced_code', 'sane_lists', 'toc'], extension_configs={'toc': {'toc_depth': '2-2'}}); b = re.sub(r'<table.*?</table>', keep, m.convert(t), flags=re.S)
    return f'<!doctype html><html lang="ja"><meta charset="utf-8"><base href="{D.as_uri()}/"><title>{re.search('# (.*)', t).group(1)}</title><style>{CSS}nav{{border:1px solid #cfd6df;border-radius:6px;padding:4px 14px;margin:.8em 0;font-size:9.4pt}}nav ul{{columns:2;margin:.3em 0;padding-left:1.1em}}</style>' + b.replace('</h1>', '</h1><!--n-->', 1).replace('<h2', f'<nav>{m.toc}</nav><h2', 1)
async def main():
    tmp = D / '_spec.html'; tmp.write_text(html(), encoding='utf-8')
    try:
        async with async_playwright() as pw:
            b = await pw.chromium.launch(channel='chrome', headless=True); p = await b.new_page(); await p.goto(tmp.as_uri()); await p.wait_for_load_state('networkidle')
            await p.pdf(path=str(D / f'{NAME}.pdf'), prefer_css_page_size=True, print_background=True, display_header_footer=True, header_template='<i></i>', footer_template='<div style="font:7pt sans-serif;color:#7a8490;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'); await b.close()
    finally: tmp.unlink()
    print(os.path.getsize(D / f'{NAME}.pdf') // 1024, 'KB')
asyncio.run(main())
