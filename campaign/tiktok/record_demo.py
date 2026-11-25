"""
Registra una demo dell'app vera (build web servita in locale) e la impagina in un video TikTok 1080×1920.
Uso: python3 campaign/tiktok/record_demo.py http://localhost:8099 campaign/tiktok/out/d1-demo.mp4
Nessun mockup: sono screenshot dell'app in esecuzione, con il wallet salvato solo nel browser di registrazione.
"""
import asyncio, json, re, subprocess, sys, time
from pathlib import Path
from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FONT = ROOT / 'node_modules/@expo-google-fonts/montserrat'
SFX = ROOT / 'assets/sfx'
W, H = 390, 844
TMP = Path('/tmp/demo')

async def main(base, out):
    TMP.mkdir(exist_ok=True)
    for f in TMP.glob('*.jpg'): f.unlink()
    frames, marks, t0 = [], [], None
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, locale='en-GB', has_touch=True)
        pg = await c.new_page()
        await pg.route(re.compile(r'supabase\.co|frankfurter'), lambda r: r.fulfill(status=200, body='{}', content_type='application/json'))
        await pg.goto(base + '/airport/VIE'); await pg.wait_for_timeout(2500)
        running = True; paused = [False]
        async def nav(url, wait):
            paused[0] = True; await asyncio.sleep(0.15)
            await pg.goto(url); await pg.wait_for_timeout(wait); await pg.mouse.move(195, 520); paused[0] = False
        async def shoot():
            i = 0
            while running:
                if paused[0]:
                    await asyncio.sleep(0.03); continue
                path = TMP / f'{i:05d}.jpg'
                try:
                    await pg.screenshot(path=str(path), type='jpeg', quality=90, timeout=1500)
                    frames.append((time.monotonic(), path)); i += 1
                except Exception:
                    await asyncio.sleep(0.05)
        await pg.mouse.move(195, 520)
        t0 = time.monotonic()
        task = asyncio.create_task(shoot())
        mark = lambda text: marks.append((time.monotonic() - t0, text))
        async def scroll(dy, steps=24):
            for _ in range(steps):
                await pg.mouse.wheel(0, dy / steps); await pg.wait_for_timeout(28)

        mark('Vienna. Two lounges.\\\nWithout a card: you pay.')
        await pg.wait_for_timeout(900); await scroll(430); await pg.wait_for_timeout(2300)
        mark('Now tell the app\\\nwhat is in your pocket.')
        await nav(base + '/pass', 1200)
        row = pg.get_by_text('N26 Metal', exact=True).first
        await row.scroll_into_view_if_needed(); await scroll(160, 10); await pg.wait_for_timeout(700)
        box = await row.bounding_box()
        await pg.mouse.click(W - 46, box['y'] + box['height'] / 2 + 12)
        tap = time.monotonic() - t0
        await pg.wait_for_timeout(1700)
        mark('Same airport.\\\nNow both are free.')
        await nav(base + '/airport/VIE', 1500); await pg.wait_for_timeout(500); await scroll(430); await pg.wait_for_timeout(2400)
        mark('Open one: prices, hours,\\\nsource and date.')
        await pg.get_by_text('VIENNA Lounge', exact=True).first.click(); await pg.wait_for_timeout(1300)
        await scroll(700, 60); await pg.wait_for_timeout(1500)
        total = time.monotonic() - t0
        running = False; await task; await b.close()

    # elenco frame con durate reali
    lines = []
    for (t, path), nxt in zip(frames, frames[1:] + [(t0 + total, None)]):
        lines += [f"file '{path}'", f'duration {max(0.02, nxt[0] - t):.3f}']
    (TMP / 'list.txt').write_text('\n'.join(lines) + f"\nfile '{frames[-1][1]}'\n")

    PW, PH = 720, 1558            # telefono nel quadro
    PX, PY = (1080 - PW) // 2, 250
    font = FONT / '800ExtraBold/Montserrat_800ExtraBold.ttf'
    fmed = FONT / '600SemiBold/Montserrat_600SemiBold.ttf'
    draw = []
    for (t, text), nxt in zip(marks, marks[1:] + [(total, '')]):
        for k, line in enumerate(text.split('\\\n')):
            safe = line.replace(':', '\\:').replace("'", '’').replace(',', '\\,')
            draw.append(f"drawtext=fontfile={font}:text='{safe}':fontcolor=white:fontsize=52:x=(w-text_w)/2:y={86 + k * 66}:enable='between(t,{t:.2f},{nxt[0]:.2f})'")
    draw.append(f"drawtext=fontfile={fmed}:text='LoungeCompy · real app, real data':fontcolor=0xF0A202:fontsize=30:x=(w-text_w)/2:y=1840")
    from PIL import Image, ImageDraw
    def rounded(w, h, r, name):
        im = Image.new('L', (w, h), 0); ImageDraw.Draw(im).rounded_rectangle([0, 0, w - 1, h - 1], r, fill=255)
        im.save(TMP / name); return str(TMP / name)
    m_ph, m_bz = rounded(PW, PH, 56, 'm_ph.png'), rounded(PW + 20, PH + 20, 66, 'm_bz.png')
    n0 = 5  # primi ingressi audio dopo video e due maschere
    fc = (f"color=c=0x0B2545:s=1080x1920:r=30:d={total:.2f}[bg];"
          f"color=c=0x16365F:s={PW + 20}x{PH + 20}:r=30:d={total:.2f}[bzc];[bzc][2:v]alphamerge[bezel];"
          f"[0:v]fps=30,scale={PW}:{PH}:flags=lanczos[phc];[phc][1:v]alphamerge[ph];"
          f"[bg][bezel]overlay={PX - 10}:{PY - 10}[b1];[b1][ph]overlay={PX}:{PY}:shortest=1,{','.join(draw)}[v];"
          f"[3:a]volume=0.8,adelay=50|50[a0];[4:a]volume=0.9,adelay={int(tap * 1000)}|{int(tap * 1000)}[a1];"
          + ''.join(f"[{n0 + i}:a]volume=0.35,adelay={int(t * 1000)}|{int(t * 1000)}[w{i}];" for i, (t, _) in enumerate(marks[1:]))
          + f"[a0][a1]{''.join(f'[w{i}]' for i in range(len(marks) - 1))}amix=inputs={1 + len(marks)}:normalize=0,apad,atrim=0:{total:.2f}[a]")
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(TMP / 'list.txt'),
           '-loop', '1', '-i', m_ph, '-loop', '1', '-i', m_bz,
           '-i', str(SFX / 'whoosh.mp3'), '-i', str(SFX / 'chime.mp3')]
    for _ in marks[1:]: cmd += ['-i', str(SFX / 'whoosh.mp3')]
    cmd += ['-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
            '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', '-t', f'{total:.2f}', out]
    subprocess.run(cmd, check=True)
    print(f'{out}: {total:.1f}s, {len(frames)} screenshot ({len(frames) / total:.0f} fps)')

asyncio.run(main(sys.argv[1], sys.argv[2]))
