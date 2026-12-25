/**
 * A three-strand braid along any curve. Each strand swings sideways as sin(t) while its height is
 * sin(2t); with the strands a third of a turn apart, that is exactly a hair braid: at every
 * crossing one strand is above and the other below, alternating. Painting pieces by height gives
 * correct overlaps without any special cases.
 */
export type Point = { x: number; y: number };
export type StrandLook = { dark: string; mid: string; light: string };

type Frame = Point & { nx: number; ny: number; s: number };

/** Monotone cubic (Fritsch–Carlson): passes through every point and never overshoots a value. */
export function smooth(pts: Point[], step = 3): Point[] {
  if (pts.length < 2) return pts;
  const n = pts.length;
  const d = Array.from({ length: n - 1 }, (_, i) => (pts[i + 1]!.y - pts[i]!.y) / (pts[i + 1]!.x - pts[i]!.x));
  const m = pts.map((_, i) => (i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!)));
  const out: Point[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const h = b.x - a.x;
    const k = Math.max(1, Math.round(h / step));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: a.x + t * h,
        y: (2 * t3 - 3 * t2 + 1) * a.y + (t3 - 2 * t2 + t) * h * m[i]! + (3 * t2 - 2 * t3) * b.y + (t3 - t2) * h * m[i + 1]!,
      });
    }
  }
  out.push(pts[n - 1]!);
  return out;
}

/** Points at equal arc length with unit normals. */
export function frames(path: Point[], gap = 2): Frame[] {
  const out: Point[] = [];
  let carry = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (; carry < len; carry += gap) out.push({ x: a.x + ((b.x - a.x) * carry) / len, y: a.y + ((b.y - a.y) * carry) / len });
    carry -= len;
  }
  return out.map((p, i) => {
    // A wide window keeps the braid from kinking where the curve bends sharply.
    const a = out[Math.max(0, i - 14)]!;
    const b = out[Math.min(out.length - 1, i + 14)]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { ...p, nx: -(b.y - a.y) / l, ny: (b.x - a.x) / l, s: i * gap };
  });
}

export const swing = (t: number) => ({ side: Math.sin(t), height: Math.sin(2 * t) });
export const PHASES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3] as const;

export const noise = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

type Opts = {
  /** half the braid's width */
  reach: number;
  /** length of one full weave */
  period: number;
  looks: readonly StrandLook[];
  /** strand thickness factor (about 0.6..1.2) at a position along the path */
  width: (strand: number, x: number) => number;
};

export function paintBraid(ctx: CanvasRenderingContext2D, f: Frame[], o: Opts): void {
  if (f.length < 4) return;
  const turn = (2 * Math.PI) / o.period;
  // Height changes sign every quarter turn, never at a crossing, so whole quarters are either
  // above or below: painting them in one go avoids visible joints.
  type Piece = { strand: number; from: number; to: number; height: number };
  const pieces: Piece[] = [];
  PHASES.forEach((ph, strand) => {
    const quarter = (i: number) => Math.floor((f[i]!.s * turn + ph) / (Math.PI / 2));
    for (let i = 0, from = 0; i < f.length; i++) {
      if (i < f.length - 1 && quarter(i + 1) === quarter(from)) continue;
      const mid = f[(from + i) >> 1]!.s * turn + ph;
      pieces.push({ strand, from: Math.max(0, from - 1), to: Math.min(f.length - 1, i + 1), height: Math.sign(swing(mid).height) });
      from = i + 1;
    }
  });
  pieces.sort((a, b) => a.height - b.height);

  const at = (strand: number, i: number, across: number): Point => {
    const p = f[i]!;
    const t = p.s * turn + PHASES[strand]!;
    // The strand runs diagonally, so its own cross direction leans against the braid's.
    const lean = Math.cos(t) * o.reach * 0.62 * turn;
    const l = Math.hypot(1, lean);
    const half = o.reach * 0.5 * o.width(strand, p.x);
    const side = swing(t).side * o.reach * 0.62 + (across * half) / l;
    const along = (-across * half * lean) / l;
    return { x: p.x + p.nx * side + p.ny * along, y: p.y + p.ny * side - p.nx * along };
  };

  const hairs = Math.max(9, Math.round(o.reach * 0.75));
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (const q of pieces) {
    const look = o.looks[q.strand]!;
    const line = (across: number) => {
      ctx.beginPath();
      for (let i = q.from; i <= q.to; i++) {
        const p = at(q.strand, i, across);
        if (i === q.from) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    };
    // Body, a touch wider than the hair, so that every crossing gets a shadow line.
    ctx.beginPath();
    for (let i = q.from; i <= q.to; i++) {
      const p = at(q.strand, i, -1.12);
      if (i === q.from) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    for (let i = q.to; i >= q.from; i--) {
      const p = at(q.strand, i, 1.12);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = look.dark;
    ctx.fill();
    for (let h = 0; h < hairs; h++) {
      const u = ((h + 0.5) / hairs) * 2 - 1;
      const r = noise(h + q.strand * 57);
      const light = Math.cos(u * 1.35 + 0.35) + (r - 0.5) * 0.5 - 0.1;
      ctx.strokeStyle = light > 0.72 ? look.light : light > 0.25 ? look.mid : look.dark;
      ctx.lineWidth = ((o.reach / hairs) * 0.95) * (0.65 + 0.5 * r);
      line(u);
      ctx.stroke();
    }
    if (q.height < 0) {
      // Hair that runs underneath lies in the shade of the strand above it, deepest at the crossing.
      const a = at(q.strand, q.from, 0);
      const b = at(q.strand, q.to, 0);
      const shade = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      shade.addColorStop(0.1, 'rgba(58,32,8,0)');
      shade.addColorStop(0.5, 'rgba(58,32,8,.42)');
      shade.addColorStop(0.9, 'rgba(58,32,8,0)');
      line(0);
      ctx.strokeStyle = shade;
      ctx.lineWidth = o.reach * o.width(q.strand, f[q.from]!.x);
      ctx.stroke();
    }
  }
}

/** Loose hair after the tie: three hanks that part, sag and thin out. */
export function paintTail(ctx: CanvasRenderingContext2D, end: Frame, o: Opts & { length: number }): void {
  const dx = end.ny;
  const dy = -end.nx;
  for (let k = 0; k < 66; k++) {
    const strand = k % 3;
    const r = noise(k);
    const r2 = noise(k + 99);
    const u = (r - 0.5) * 2;
    const len = o.length * (0.55 + 0.45 * r2);
    const start = u * o.reach * 0.3;
    const fan = u * o.reach * 1.25 + (strand - 1) * o.reach * 0.35;
    const p = (t: number, spread: number) => ({
      x: end.x + dx * len * t + end.nx * spread,
      y: end.y + dy * len * t + end.ny * spread + t * t * len * 0.3,
    });
    const b = p(0.35, start + fan * 0.75);
    const c = p(0.7, fan);
    const e = p(1, fan * (0.75 + 0.3 * r2));
    const look = o.looks[strand]!;
    ctx.beginPath();
    ctx.moveTo(end.x + end.nx * start, end.y + end.ny * start);
    ctx.bezierCurveTo(b.x, b.y, c.x, c.y, e.x, e.y);
    ctx.strokeStyle = r2 > 0.6 ? look.light : r2 > 0.25 ? look.mid : look.dark;
    ctx.lineWidth = 0.7 + r2;
    ctx.stroke();
  }
}
