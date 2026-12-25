import { useEffect, useMemo, useRef, useState } from 'react';
import { strands } from '../data/derive';
import { frames, paintBraid, paintTail, smooth, type Point } from './braid';
import { Info, ageText, usePage, useReducedMotion, useWidth } from './context';

export const HAIR = {
  collect: { dark: '#7a5410', mid: '#e0ac3c', light: '#fbe08c' },
  search: { dark: '#57290c', mid: '#ab6326', light: '#dc9a52' },
  shorten: { dark: '#75694a', mid: '#cfc39c', light: '#f7f1d8' },
} as const;
const ORDER = ['collect', 'search', 'shorten'] as const;
const THUMB = 44;

/**
 * The learning curve as a braid that climbs out of the bog: x is age, y is the number of solved
 * tasks, the thickness of each strand is measured too. A native range input lies on top of it,
 * so dragging, tapping and arrow keys all come for free.
 */
export function Landscape({ onTouch }: { onTouch: () => void }) {
  const { run, t, age, setAge } = usePage();
  const reduced = useReducedMotion();
  const [box, width] = useWidth<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const small = width < 700;
  const height = small ? 196 : 262;
  const water = height - (small ? 52 : 62);
  const left = small ? 58 : Math.max(96, (width - 1200) / 2 + 84); // room for the scale

  const right = small ? 40 : Math.max(110, (width - 1200) / 2 + 70);
  const n = run.ages.length;
  const reach = small ? 11 : 17;

  const best = Math.max(...run.ages.map((a) => a.solved), run.blind[String(run.opened)]?.solved ?? 0, 0.05);
  const grid = best > 0.5 ? 0.25 : best > 0.2 ? 0.1 : 0.05;
  const plot = water - (small ? 60 : 78);

  const g = useMemo(() => {
    if (!width) return null;
    const xOf = (i: number) => left + (i / Math.max(1, n - 1)) * (width - left - right);
    const floor = water - reach * 0.55; // zero solved: the braid floats, half in the water
    const yOf = (v: number) => floor - (v / best) * plot;
    const pts: Point[] = run.ages.map((a, i) => ({ x: xOf(i), y: yOf(a.solved) }));
    const path = smooth([{ x: -40, y: water + reach * 1.8 }, { x: left - reach * 1.6, y: water }, ...pts]);
    const f = frames([...path, { x: path[path.length - 1]!.x + 1, y: path[path.length - 1]!.y }]);
    const w = strands(run);
    const look = {
      reach, period: reach * 6.4, looks: ORDER.map((k) => HAIR[k]),
      width: (s: number, x: number) => {
        const v = w[ORDER[s]!];
        const at = Math.max(0, Math.min(n - 1, ((x - left) / (width - left - right)) * (n - 1)));
        const i = Math.min(n - 2, Math.floor(at));
        const val = n > 1 ? v[i]! + (at - i) * (v[i + 1]! - v[i]!) : v[0]!;
        return 0.5 + 0.62 * val;
      },
    };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const full = document.createElement('canvas');
    full.width = width * dpr;
    full.height = height * dpr;
    const c = full.getContext('2d');
    if (c) {
      c.scale(dpr, dpr);
      paintBraid(c, f, look);
    }
    return { xOf, yOf, f, look, full, dpr };
  }, [run, width, height, left, right, n, reach, water, plot, best]);

  const [shown, setShown] = useState(age);
  const pos = useRef(age);
  useEffect(() => {
    if (reduced) {
      pos.current = age;
      setShown(age);
      return;
    }
    const from = pos.current;
    const t0 = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const k = Math.min(1, Math.max(0, now - t0) / 240);
      pos.current = from + (age - from) * (1 - (1 - k) ** 3);
      setShown(pos.current);
      if (k < 1) id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [age, reduced]);

  const tieX = g ? g.xOf(shown) : 0;
  const end = g?.f.find((p) => p.x >= tieX) ?? g?.f[g.f.length - 1];

  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (!g || !c || !end) return;
    c.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    c.clearRect(0, 0, width, height);
    // What is still to come: the measured curve as a single hair.
    c.beginPath();
    g.f.filter((p) => p.x > end.x).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.strokeStyle = 'rgba(22,70,76,.45)';
    c.lineWidth = 1.25;
    c.stroke();
    paintTail(c, end, { ...g.look, length: small ? 40 : 62 });
    // Everything behind the tie.
    c.save();
    c.beginPath();
    const dx = end.ny;
    const dy = -end.nx;
    const far = 4000;
    c.moveTo(end.x + end.nx * far, end.y + end.ny * far);
    c.lineTo(end.x - end.nx * far, end.y - end.ny * far);
    c.lineTo(end.x - end.nx * far - dx * far, end.y - end.ny * far - dy * far);
    c.lineTo(end.x + end.nx * far - dx * far, end.y + end.ny * far - dy * far);
    c.closePath();
    c.clip();
    c.drawImage(g.full, 0, 0, width, height);
    c.restore();
    // The tie: a coral band wound around the end.
    c.save();
    c.translate(end.x, end.y);
    c.rotate(Math.atan2(dy, dx));
    const r = reach * 0.92;
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(-7 + k * 4, -r);
      c.quadraticCurveTo(-3.5 + k * 4, 0, -7 + k * 4, r);
      c.lineWidth = 4.4;
      c.lineCap = 'round';
      c.strokeStyle = k % 2 ? '#d8492f' : '#f0654a';
      c.stroke();
    }
    c.restore();
    // Bog water in front of everything that has not climbed out yet.
    c.beginPath();
    c.moveTo(0, height);
    c.lineTo(0, water);
    for (let x = 0; x <= width + 8; x += 8) c.lineTo(x, water + Math.sin(x / 47) * 1.6 + Math.sin(x / 19 + 2) * 0.9);
    c.lineTo(width, height);
    c.closePath();
    const deep = c.createLinearGradient(0, water, 0, height);
    deep.addColorStop(0, 'rgba(14,50,55,.8)');
    deep.addColorStop(0.55, 'rgba(14,50,55,1)');
    c.fillStyle = deep;
    c.fill();
    // Rings where the braid leaves the water.
    const out = g.f.find((p) => p.y < water - reach);
    const exit = out && out.x < end.x ? out : end;
    c.strokeStyle = 'rgba(169,195,198,.5)';
    c.lineWidth = 1;
    for (const q of [1.4, 2.3, 3.4]) {
      c.beginPath();
      c.ellipse(exit.x, water + 5, reach * q, reach * q * 0.16, 0, 0, Math.PI * 2);
      c.stroke();
    }
    reeds(c, width, water, small);
  }, [g, end, width, height, water, reach, small]);

  // What blind search solves with the same work: where a newborn starts and what practice has to beat.
  const blind = run.blind[String(run.opened)]?.solved;
  const labelX = width * (small ? 0.4 : 0.52);
  const clear = !!g && blind !== undefined && g.f.every((p) => p.x < labelX - 10 || p.x > labelX + (small ? 170 : 230) || p.y < g.yOf(blind) - reach - 2 || p.y > g.yOf(blind) + reach + 26);
  const a = run.ages[age]!;
  const label = age === 0 ? t.hero.birth : t.hero.old(ageText(t, a.spent, age));
  const solved = Math.round(a.solved * run.tasks.length);
  const ticks = Array.from({ length: Math.floor(best / grid) }, (_, i) => (i + 1) * grid);
  // The flag floats clear of the curve wherever it would cover a peak; a thread ties it to the end.
  const span = small ? 192 : 232;
  const flip = end ? end.x > width - (small ? 176 : 200) : false;
  const from = end ? (flip ? end.x + 26 - span : end.x - 26) : 0;
  const peak = g && end ? Math.min(end.y, ...g.f.filter((p) => p.x > from - 6 && p.x < from + span).map((p) => p.y + (p.x > end.x ? reach - 4 : 0))) : 0;

  return (
    <div className="landscape" ref={box} style={{ height }}>
      {g && ticks.map((v) => (
        <span key={v} className="tick" style={{ top: g.yOf(v) }} aria-hidden="true">{!(end && end.x < 190 && Math.abs(peak - reach - 14 - g.yOf(v)) < 30) && <i>{Math.round(v * 100)}</i>}</span>
      ))}
      {g && blind !== undefined && (
        <span className="bar" style={{ top: g.yOf(blind) }} aria-hidden="true">
          {clear && <i style={{ left: labelX }}>{t.hero.blind(Math.round(blind * 100))}</i>}
        </span>
      )}
      <canvas ref={canvas} width={width * (g?.dpr ?? 1)} height={height * (g?.dpr ?? 1)} style={{ width, height }} aria-hidden="true" />
      {g && end && (
        <>
          <span className="plumb" style={{ left: end.x, top: end.y + reach, height: Math.max(0, water + 4 - end.y - reach) }} aria-hidden="true" />
          {peak < end.y - 8 && <span className="plumb" style={{ left: end.x, top: peak - reach - 8, height: end.y - peak }} aria-hidden="true" />}
          <input
            type="range" className="ageinput" min={0} max={n - 1} step={1} value={age}
            aria-label={t.hero.slider} aria-valuetext={`${label}, ${t.hero.solved(solved, run.tasks.length)}`}
            style={{ left: left - THUMB / 2, width: width - left - right + THUMB }}
            onPointerDown={onTouch} onKeyDown={onTouch}
            onChange={(e) => {
              onTouch();
              setAge(Number(e.target.value));
            }}
          />
          <span className="knob" style={{ left: end.x, top: water + 16 }} aria-hidden="true" />
          <span className="agelabel" style={{ left: Math.min(width - 76, Math.max(48, end.x)), top: water + 32 }} aria-hidden="true">{label}</span>
          <p className={`flag${flip ? ' flip' : ''}`} style={{ left: end.x, top: peak - reach }}>
            <b>{t.hero.solved(solved, run.tasks.length)}</b>
            <Info what={t.hero.solved(solved, run.tasks.length)}>{t.hero.solvedInfo(run.opened)}</Info>
            {age === 0 && blind !== undefined && solved === Math.round(blind * 100) && <small>{t.hero.sameAsBlind}</small>}
          </p>
        </>
      )}
    </div>
  );
}

function reeds(c: CanvasRenderingContext2D, width: number, water: number, small: boolean) {
  const rand = (i: number) => {
    const v = Math.sin(i * 91.7) * 9301.13;
    return v - Math.floor(v);
  };
  const clumps = small ? [width - 14] : [width * 0.965, width * 0.925, 18];
  clumps.forEach((x0, k) => {
    for (let i = 0; i < 13; i++) {
      const s = k * 40 + i;
      const h = (small ? 34 : 58) * (0.45 + rand(s) * 0.8);
      const x = x0 + (rand(s + 7) - 0.5) * (small ? 20 : 44);
      const bend = (rand(s + 13) - 0.4) * 26;
      c.beginPath();
      c.moveTo(x - 1.3, water + 5);
      c.quadraticCurveTo(x, water - h * 0.6, x + bend, water - h);
      c.quadraticCurveTo(x + 1.5, water - h * 0.55, x + 1.5, water + 5);
      c.fillStyle = i % 3 ? '#1d5157' : '#3f7478';
      c.fill();
    }
  });
}

export function StrandLegend() {
  const { t } = usePage();
  return (
    <ul className="strands" aria-label={t.hero.strands}>
      {ORDER.map((k) => (
        <li key={k}>
          <svg width="30" height="10" aria-hidden="true">
            <path d="M1 7C9 -1 20 10 29 3" fill="none" stroke={HAIR[k].dark} strokeWidth="6" strokeLinecap="round" />
            <path d="M1 7C9 -1 20 10 29 3" fill="none" stroke={HAIR[k].mid} strokeWidth="4" strokeLinecap="round" />
            <path d="M2 6C9 -2 20 9 28 2" fill="none" stroke={HAIR[k].light} strokeWidth="1" strokeLinecap="round" />
          </svg>
          {t.hero.strandNames[k]}
          <Info what={t.hero.strandNames[k]}>{t.hero.strandInfo[k]}</Info>
        </li>
      ))}
    </ul>
  );
}
