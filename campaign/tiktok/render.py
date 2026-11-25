"""
Render dei video TikTok "Scalo per scalo" (1080×1920, 30 fps, H.264 + AAC).

Uso:  python3 campaign/tiktok/render.py [ID ...]      (senza ID: tutti i video in specs.json)
Uscita: campaign/tiktok/out/<id>.mp4, <id>_cover.jpg, <id>_caption.txt

Ogni fotogramma è disegnato da template.html con window.render(t): niente animazioni CSS, quindi ogni frame è identico
a ogni esecuzione. I suoni vengono da assets/sfx (gli stessi dell'app) e sono mixati con ffmpeg.
"""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FPS = 30
FONTDIR = ROOT / 'node_modules/@expo-google-fonts/montserrat'
SFX = ROOT / 'assets/sfx'
OUT = HERE / 'out'


def template() -> str:
    geo = json.loads(subprocess.check_output(
        ['node', '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '-e',
         "import('./src/components/brandGeometry.ts').then(g=>console.log(JSON.stringify({L:g.L_PATH,P:g.PLANE_PATH})))"],
        cwd=ROOT))
    html = (HERE / 'template.html').read_text()
    return html.replace('FONTDIR', FONTDIR.as_uri()).replace('L_PATH_HERE', geo['L']).replace('PLANE_HERE', geo['P'])


async def render_one(browser, html: str, spec: dict):
    OUT.mkdir(exist_ok=True)
    page = await browser.new_page(viewport={'width': 1080, 'height': 1920})
    tmp = HERE / '.page.html'
    tmp.write_text(html)
    await page.goto(tmp.as_uri())
    await page.evaluate('s => { window.SPEC = s }', spec)
    await page.evaluate('document.fonts.ready')
    total = await page.evaluate('window.duration()')
    sounds = await page.evaluate('window.sounds()')
    n = int(round(total * FPS))
    silent = OUT / f"{spec['id']}.silent.mp4"
    enc = subprocess.Popen(
        ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(silent)],
        stdin=subprocess.PIPE)
    for i in range(n):
        await page.evaluate('t => window.render(t)', i / FPS)
        enc.stdin.write(await page.screenshot(type='jpeg', quality=92))
    enc.stdin.close()
    enc.wait()
    # copertina: il gancio a tabellone fermo
    await page.evaluate('t => window.render(t)', 2.2)
    await page.screenshot(path=str(OUT / f"{spec['id']}_cover.jpg"), type='jpeg', quality=92)
    await page.close()
    tmp.unlink()

    # mix dei suoni sulla traccia video
    inputs, filters = [], []
    for k, s in enumerate(sounds):
        inputs += ['-i', str(SFX / f"{s['s']}.mp3")]
        ms = int(s['t'] * 1000)
        filters.append(f"[{k + 1}:a]volume={s['v']},adelay={ms}|{ms}[a{k}]")
    mix = ''.join(f'[a{k}]' for k in range(len(sounds)))
    filters.append(f"{mix}amix=inputs={len(sounds)}:normalize=0,apad,atrim=0:{total:.3f}[aout]")
    subprocess.run(
        ['ffmpeg', '-y', '-loglevel', 'error', '-i', str(silent), *inputs, '-filter_complex', ';'.join(filters),
         '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', str(OUT / f"{spec['id']}.mp4")],
        check=True)
    silent.unlink()
    (OUT / f"{spec['id']}_caption.txt").write_text(spec['caption'].strip() + '\n')
    print(f"{spec['id']}: {total:.1f}s, {n} frame")


async def main(ids):
    specs = json.loads((HERE / 'specs.json').read_text())
    if ids:
        specs = [s for s in specs if s['id'] in ids]
    html = template()
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for spec in specs:
            await render_one(browser, html, spec)
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main(sys.argv[1:]))
