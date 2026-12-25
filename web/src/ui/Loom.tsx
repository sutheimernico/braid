import { useEffect, useMemo, useRef } from 'react';
import { WORDS, show } from '../engine/lang';
import type { Opened } from '../engine/search';
import { frames, noise, paintBraid, paintTail, smooth, type Point, type StrandLook } from './braid';
import { usePage, useWidth } from './context';

const N = WORDS.length;
const FLAX: StrandLook[] = [
  { dark: '#7a5410', mid: '#e0ac3c', light: '#fbe08c' }, { dark: '#8a5a10', mid: '#f0c659', light: '#fff0b8' }, { dark: '#75694a', mid: '#dccb92', light: '#f7f1d8' },
];
const DULL: StrandLook[] = [
  { dark: '#2f3f40', mid: '#7d9294', light: '#b9cacb' }, { dark: '#2f3f40', mid: '#8fa3a4', light: '#c9d7d8' }, { dark: '#33403c', mid: '#6f8583', light: '#a9bcbc' },
];
const THREAD = { model: ['#f0c659', '#dba545', '#f6dd97'], blind: ['#8da6a8', '#a9bfc0', '#6f8c8f'] } as const;

type Props = {
  who: 'model' | 'blind'; opened: Opened[]; shown: number;
  /** the finished program, once the race has reached it */
  found: number[] | null;
  /** columns, shared by both looms so that the same path looks the same on both */
  steps: number; label: string; height: number;
};

const hash = (prog: number[]) => prog.reduce((h, w) => (h * 43 + w + 1) % 1_000_003, 7);

/**
 * The search as threads on a loom. Column = step, peg = word, thread = a path really searched.
 * Blind search mats up; a good policy leaves a few threads. The solution is plaited into a braid.
 */
export function Loom({ who, opened, shown, found, steps, label, height }: Props) {
  const { lang } = usePage();
  const [box, width] = useWidth<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<{ c: HTMLCanvasElement; drawn: number; key: unknown } | null>(null);
  const small = width < 330;

  const geo = useMemo(() => {
    const left = small ? 12 : 22;
    const right = small ? 26 : 58;
    const top = 16;
    const x = (step: number) => left + (step / steps) * (width - left - right);
    const y = (word: number) => top + ((word + 0.5) / N) * (height - 2 * top);
    /** Threads through the same peg lie next to each other like hair instead of on one line. */
    const at = (prog: number[]): Point => {
      if (!prog.length) return { x: x(0), y: height / 2 };
      const j = noise(hash(prog)) - 0.5;
      return { x: x(prog.length) + j * 5, y: y(prog[prog.length - 1]!) + j * 6 };
    };
    return { x, y, at, key: {} };
  }, [width, height, steps, small]);

  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext('2d');
    if (!el || !c || !width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let l = layer.current;
    // The mat of threads only ever grows, so it lives on its own canvas and each thread is drawn once.
    if (!l || l.key !== geo.key || l.drawn > shown || el.dataset.run !== String(opened.length ? opened[0]!.stacks : '')) {
      const base = document.createElement('canvas');
      base.width = width * dpr;
      base.height = height * dpr;
      base.getContext('2d')?.scale(dpr, dpr);
      l = layer.current = { c: base, drawn: 0, key: geo.key };
      el.dataset.run = String(opened.length ? opened[0]!.stacks : '');
    }
    const b = l.c.getContext('2d')!;
    const colors = THREAD[who];
    const thread = (from: Point, to: Point, part = 1) => {
      const mid = (from.x + to.x) / 2;
      b.beginPath();
      b.moveTo(from.x, from.y);
      if (part === 1) b.bezierCurveTo(mid, from.y, mid, to.y, to.x, to.y);
      else {
        const e = part * part * (3 - 2 * part);
        b.quadraticCurveTo(from.x + (to.x - from.x) * part * 0.55, from.y, from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * e);
      }
      b.stroke();
    };
    for (; l.drawn < shown; l.drawn++) {
      const { prog, fresh, probs } = opened[l.drawn]!;
      const here = geo.at(prog);
      const i = l.drawn;
      b.strokeStyle = colors[i % 3]!;
      if (i < 60) {
        // Loose ends: the words tried here that led somewhere new.
        for (const w of fresh) {
          b.globalAlpha = probs ? 0.1 + 0.6 * Math.sqrt(probs[w]!) : 0.16;
          b.lineWidth = 0.8;
          thread(here, geo.at([...prog, w]), 0.4);
        }
      }
      if (!prog.length) continue;
      b.globalAlpha = i < 60 ? 0.85 : Math.max(0.13, 0.85 * (60 / i) ** 0.42);
      b.lineWidth = i < 60 ? 1.5 : 0.9;
      thread(geo.at(prog.slice(0, -1)), here);
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, height);
    const now = found || !shown ? null : opened[shown - 1]!;
    for (let s = 1; s <= steps; s++)
      for (let w = 0; w < N; w++) {
        const p = now && s === now.prog.length + 1 ? (now.probs?.[w] ?? 1 / N) : 0;
        c.beginPath();
        c.arc(geo.x(s), geo.y(w), p ? 1.2 + 4 * Math.sqrt(p) : 1, 0, 7);
        c.fillStyle = p ? '#fff3c4' : '#4a787c';
        c.globalAlpha = p ? 0.35 + 0.65 * Math.sqrt(p) : 0.7;
        c.fill();
      }
    c.globalAlpha = found ? 0.55 : 1;
    c.drawImage(l.c, 0, 0, width, height);
    c.globalAlpha = 1;
    const start = geo.at([]);
    c.beginPath();
    c.arc(start.x, start.y, 4.5, 0, 7);
    c.fillStyle = '#eaf3f3';
    c.fill();
    if (now?.prog.length) {
      const p = geo.at(now.prog);
      c.beginPath();
      c.arc(p.x, p.y, 4.5, 0, 7);
      c.fillStyle = '#f0654a';
      c.fill();
    }
    if (found) plait(c, found);

    function plait(ctx: CanvasRenderingContext2D, prog: number[]) {
      const reach = small ? 5 : 8;
      const knots = prog.map((_, i) => geo.at(prog.slice(0, i + 1)));
      const f = frames(smooth([start, ...knots], 2), 1.5);
      const look = { reach, period: reach * 6, looks: who === 'model' ? FLAX : DULL, width: () => 1.05 };
      const end = f[f.length - 1];
      if (!end) return;
      paintTail(ctx, end, { ...look, length: small ? 18 : 32 });
      paintBraid(ctx, f, look);
      ctx.save();
      ctx.translate(end.x, end.y);
      ctx.rotate(Math.atan2(-end.nx, end.ny));
      ctx.fillStyle = '#f0654a';
      ctx.beginPath();
      ctx.roundRect(-4, -reach - 1, 7, 2 * reach + 2, 2.5);
      ctx.fill();
      ctx.restore();
      if (small) return; // the program is written out below the loom
      ctx.font = "600 15px 'Spline Sans Mono', monospace";
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      knots.forEach((k, i) => {
        const up = k.y > 34;
        const y = k.y + (up ? -reach - 9 : reach + 20);
        ctx.strokeStyle = '#0d2f34';
        ctx.lineWidth = 6;
        ctx.strokeText(WORDS[prog[i]!]!, k.x, y);
        ctx.fillStyle = who === 'model' ? '#ffe7a3' : '#e3eeee';
        ctx.fillText(WORDS[prog[i]!]!, k.x, y);
      });
    }
  }, [geo, opened, shown, found, steps, width, height, small, who, lang]);

  return (
    <div className="loom" ref={box} style={{ height }}>
      <canvas
        ref={canvas} role="img" aria-label={label} data-testid={`loom-${who}`} data-shown={shown} data-found={found ? show(found) : undefined}
        width={width * Math.min(2, window.devicePixelRatio || 1)} height={height * Math.min(2, window.devicePixelRatio || 1)} style={{ width, height }}
      />
    </div>
  );
}
