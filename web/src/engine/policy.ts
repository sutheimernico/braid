/** The state-reading transformer from src/braid/policy.py. Every size comes from the manifest. */
import { SHOWN, TOK, VALS, type Features } from './features';
import { MAX_PROG, WORDS } from './lang';

type Tensor = { name: string; shape: number[]; kind: 'i8' | 'f32'; offset: number; scale?: number };
type Config = { dim: number; layers: number; heads: number; ff: number; val: number; slot: number };
export type Manifest = { config: Config; tensors: Tensor[] };

const EPS = 1e-6;
const N_KIND = 19;
const N_VAL = 202;
const EXTRA = 3; // per number: size, equal to the goal here, contained in the goal

function dequantize(manifest: Manifest, blob: ArrayBuffer): Map<string, Float32Array> {
  const out = new Map<string, Float32Array>();
  for (const t of manifest.tensors) {
    const n = t.shape.reduce((a, b) => a * b, 1);
    if (t.kind === 'f32') {
      out.set(t.name, new Float32Array(blob, t.offset, n));
      continue;
    }
    const rows = t.shape[0]!;
    const cols = n / rows;
    const q = new Int8Array(blob, t.offset, n);
    const scale = new Float32Array(blob, t.scale!, rows);
    const a = new Float32Array(n);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) a[r * cols + c] = q[r * cols + c]! * scale[r]!;
    out.set(t.name, a);
  }
  return out;
}

/** y = W x for a row-major [out, in] matrix. Four running sums let the JIT pipeline the additions. */
function mul(w: Float32Array, x: Float32Array, y: Float32Array): void {
  const n = x.length;
  for (let r = 0, o = 0; r < y.length; r++, o += n) {
    let a = 0, b = 0, c = 0, d = 0, i = 0;
    for (; i + 3 < n; i += 4) {
      a += w[o + i]! * x[i]!;
      b += w[o + i + 1]! * x[i + 1]!;
      c += w[o + i + 2]! * x[i + 2]!;
      d += w[o + i + 3]! * x[i + 3]!;
    }
    for (; i < n; i++) a += w[o + i]! * x[i]!;
    y[r] = a + b + c + d;
  }
}

function norm(x: Float32Array, g: Float32Array, y: Float32Array): void {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! * x[i]!;
  const k = 1 / Math.sqrt(s / x.length + EPS);
  for (let i = 0; i < x.length; i++) y[i] = x[i]! * k * g[i]!;
}

const relu = (x: Float32Array) => {
  for (let i = 0; i < x.length; i++) if (x[i]! < 0) x[i] = 0;
};

type Block = Record<'n1' | 'n2' | 'qkv' | 'out' | 'up' | 'down', Float32Array>;

export class Policy {
  private c: Config;
  private w: Record<'cls' | 'kind' | 'val' | 'read' | 'join' | 'lift' | 'norm' | 'word' | 'left', Float32Array>;
  private blocks: Block[];

  constructor(manifest: Manifest, blob: ArrayBuffer) {
    const { dim, layers, ff, val, slot } = (this.c = manifest.config);
    const all = dequantize(manifest, blob);
    const get = (name: string, size: number) => {
      const t = all.get(name);
      if (t?.length !== size) throw new Error(`weights do not match the manifest: ${name}`);
      return t;
    };
    this.w = {
      cls: get('cls', dim), kind: get('kind.weight', N_KIND * slot), val: get('val.weight', N_VAL * val),
      read: get('read.weight', slot * VALS * (val + EXTRA)), join: get('join.weight', ff * TOK * slot),
      lift: get('lift.weight', dim * ff), norm: get('norm.weight', dim),
      word: get('word.weight', WORDS.length * dim), left: get('left.weight', MAX_PROG * dim),
    };
    this.blocks = Array.from({ length: layers }, (_, i) => {
      const t = (n: string, size: number) => get(`blocks.${i}.${n}.weight`, size);
      return {
        n1: t('n1', dim), n2: t('n2', dim), qkv: t('qkv', 3 * dim * dim), out: t('out', dim * dim),
        up: t('up', ff * dim), down: t('down', dim * ff),
      };
    });
  }

  /** One token per example: its stack slots and its goal, read number by number and joined. */
  private embed({ kind, vals }: Features, e: number): Float32Array {
    const { dim, ff, val, slot } = this.c;
    const wide = val + EXTRA;
    const goal = (e * TOK + TOK - 1) * VALS;
    const num = new Float32Array(VALS * wide);
    const part = new Float32Array(slot);
    const slots = new Float32Array(TOK * slot);
    for (let j = 0; j < TOK; j++) {
      const at = e * TOK + j;
      for (let i = 0; i < VALS; i++) {
        const v = vals[at * VALS + i]!;
        const o = i * wide;
        num.set(this.w.val.subarray(v * val, (v + 1) * val), o);
        let inside = 0;
        for (let g = 0; g < VALS; g++) if (vals[goal + g] === v) inside = 1;
        num[o + val] = v ? (v - 100) / 20 : 0;
        num[o + val + 1] = v && vals[goal + i] === v ? 1 : 0;
        num[o + val + 2] = v ? inside : 0;
      }
      mul(this.w.read, num, part);
      for (let i = 0; i < slot; i++) part[i]! += this.w.kind[kind[at]! * slot + i]!;
      relu(part);
      slots.set(part, j * slot);
    }
    const mid = new Float32Array(ff);
    mul(this.w.join, slots, mid);
    relu(mid);
    const out = new Float32Array(dim);
    mul(this.w.lift, mid, out);
    return out;
  }

  /** Logits over the next word and over the number of words still needed. */
  read(f: Features): { word: Float32Array; left: Float32Array } {
    const { dim, heads, ff } = this.c;
    const hd = dim / heads;
    const x = [this.w.cls.slice(), ...Array.from({ length: SHOWN }, (_, e) => this.embed(f, e))];
    const h = new Float32Array(dim);
    const mid = new Float32Array(ff);
    for (const b of this.blocks) {
      const qkv = x.map((t) => {
        const q = new Float32Array(3 * dim);
        norm(t, b.n1, h);
        mul(b.qkv, h, q);
        return q;
      });
      const mixed = qkv.map((q) => {
        const mix = new Float32Array(dim);
        for (let e = 0; e < heads; e++) {
          const o = e * hd;
          const att = qkv.map((k) => {
            let s = 0;
            for (let i = 0; i < hd; i++) s += q[o + i]! * k[dim + o + i]!;
            return s / Math.sqrt(hd);
          });
          softmax(att).forEach((a, t) => {
            for (let i = 0; i < hd; i++) mix[o + i]! += a * qkv[t]![2 * dim + o + i]!;
          });
        }
        return mix;
      });
      x.forEach((t, k) => {
        mul(b.out, mixed[k]!, h);
        for (let i = 0; i < dim; i++) t[i]! += h[i]!;
        norm(t, b.n2, h);
        mul(b.up, h, mid);
        relu(mid);
        mul(b.down, mid, h);
        for (let i = 0; i < dim; i++) t[i]! += h[i]!;
      });
    }
    norm(x[0]!, this.w.norm, h);
    const word = new Float32Array(WORDS.length);
    const left = new Float32Array(MAX_PROG);
    mul(this.w.word, h, word);
    mul(this.w.left, h, left);
    return { word, left };
  }
}

export function softmax(logits: ArrayLike<number>): number[] {
  const v = Array.from(logits);
  const top = Math.max(...v);
  const p = v.map((x) => Math.exp(x - top));
  const z = p.reduce((a, b) => a + b, 0);
  return p.map((x) => x / z);
}
