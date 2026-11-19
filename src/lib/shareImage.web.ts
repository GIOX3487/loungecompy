import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { font } from '@/theme/tokens';
import type { ShareCardData, ShareOutcome } from './shareTypes';

const W = 1080;
const H = 1350;
const NAVY = '#0B2545';
const GOLD = '#F0A202';
// aeroplano a 24×24 (Material), tracciato con Path2D
const PLANE = 'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z';

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines: number): number {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      lines++;
      const last = lines >= maxLines;
      ctx.fillText(last ? `${line}…` : line, x, y);
      y += lh;
      if (last) return y;
      line = words[i];
    } else line = test;
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lh;
  }
  return y;
}

/** Disegna la scheda sul canvas (stessa composizione della vista di anteprima). */
function draw(data: ShareCardData): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const pad = 96;
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  let y = 230;
  ctx.fillStyle = GOLD;
  ctx.font = `400 30px ${font.regular}, sans-serif`;
  ctx.letterSpacing = '8px';
  ctx.fillText(data.airport.toUpperCase(), pad, y);
  ctx.letterSpacing = '0px';

  y += 110;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `200 88px ${font.extraLight}, sans-serif`;
  y = wrap(ctx, data.loungeName, pad, y, W - pad * 2, 100, 3);

  y += 30;
  for (let i = 1; i <= 5; i++) {
    ctx.save();
    ctx.translate(pad + (i - 1) * 84, y);
    ctx.scale(3, 3);
    const p = new Path2D(PLANE);
    if (i <= Math.round(data.stars)) {
      ctx.fillStyle = GOLD;
      ctx.fill(p);
    } else {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.2;
      ctx.stroke(p);
    }
    ctx.restore();
  }
  y += 140;
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  ctx.font = `300 34px ${font.light}, sans-serif`;
  ctx.fillText(data.ratedLabel, pad, y);

  if (data.comment) {
    y += 90;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `300 46px ${font.light}, sans-serif`;
    wrap(ctx, `«${data.comment}»`, pad, y, W - pad * 2, 64, 6);
  }

  const fy = H - 150;
  ctx.font = `300 52px ${font.light}, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Lounge', pad, fy);
  const lw = ctx.measureText('Lounge').width;
  ctx.font = `italic 300 52px ${font.lightItalic}, sans-serif`;
  ctx.fillStyle = GOLD;
  ctx.fillText('Compy', pad + lw, fy);
  ctx.font = `300 30px ${font.light}, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.textAlign = 'right';
  ctx.fillText(data.url.replace(/^https?:\/\//, ''), W - pad, fy);
  ctx.textAlign = 'left';
  return cv;
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/**
 * Web: scheda PNG disegnata su canvas e condivisa con la Web Share API (con file se il browser lo consente);
 * altrimenti solo testo + link con la Web Share API; senza di essa, il testo si copia negli appunti.
 * `cardRef` non serve sul web (la scheda si disegna dai dati).
 */
export async function shareRatingCard(args: {
  cardRef: RefObject<ComponentRef<typeof View> | null>;
  data: ShareCardData;
  message: string;
  fileName: string;
  dialogTitle: string;
}): Promise<ShareOutcome> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  try {
    if (nav?.share && nav.canShare) {
      const blob = await new Promise<Blob | null>((ok) => draw(args.data).toBlob(ok, 'image/png'));
      if (blob) {
        const file = new File([blob], args.fileName, { type: 'image/png' });
        if (nav.canShare({ files: [file] })) {
          await nav.share({ files: [file], title: args.dialogTitle, text: args.message });
          return 'shared';
        }
      }
    }
    if (nav?.share) {
      await nav.share({ title: args.dialogTitle, text: args.message });
      return 'shared';
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled';
  }
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(args.message);
      return 'copied';
    }
  } catch {
    // niente appunti
  }
  return 'failed';
}
