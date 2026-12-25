/** The transformer from src/braid/model.py: RMSNorm, rotary positions, SwiGLU, KV cache. */
import { MAX_PROG } from './lang';
import { END, N_OUT, WORD0 } from './tokens';

type Tensor = { name: string; shape: number[]; kind: 'i8' | 'f32'; offset: number; scale?: number };
export type Manifest = { config: { dim: number; layers: number; heads: number; ff: number }; tensors: Tensor[] };
export type Sample = { prog: number[]; probs: number[][] };

const EPS = 1e-6;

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

type Block = Record<'n1' | 'n2' | 'qkv' | 'out' | 'up' | 'down', Float32Array> & { k: Float32Array; v: Float32Array };

export class Model {
  private blocks: Block[];
  private emb: Float32Array;
  private last: Float32Array;
  private head: Float32Array;
  private c: Manifest['config'];
  private freq: Float64Array;
  private pos = 0;
  private cap = 128;

  constructor(manifest: Manifest, blob: ArrayBuffer) {
    const { dim, layers, heads, ff } = (this.c = manifest.config);
    const w = dequantize(manifest, blob);
    const get = (name: string, size: number) => {
      const t = w.get(name);
      if (t?.length !== size) throw new Error(`weight file does not match its manifest: ${name}`);
      return t;
    };
    this.emb = w.get('emb.weight')!;
    this.last = get('norm.weight', dim);
    this.head = get('head.weight', N_OUT * dim);
    this.blocks = Array.from({ length: layers }, (_, i) => {
      const t = (n: string, size: number) => get(`blocks.${i}.${n}.weight`, size);
      return {
        n1: t('n1', dim), n2: t('n2', dim), qkv: t('qkv', 3 * dim * dim), out: t('out', dim * dim),
        up: t('up', 2 * ff * dim), down: t('down', dim * ff),
        k: new Float32Array(this.cap * dim), v: new Float32Array(this.cap * dim),
      };
    });
    const hd = dim / heads;
    this.freq = Float64Array.from({ length: hd / 2 }, (_, i) => 10_000 ** ((-2 * i) / hd));
  }

  /** Feed one token at the current position; returns the logits when asked for. */
  private feed(token: number, wantLogits: boolean): Float32Array | null {
    const { dim, heads, ff } = this.c;
    const hd = dim / heads;
    const half = hd / 2;
    const p = this.pos;
    if (p >= this.cap) throw new Error('prompt too long');
    const x = this.emb.slice(token * dim, (token + 1) * dim);
    const h = new Float32Array(dim);
    const qkv = new Float32Array(3 * dim);
    const mix = new Float32Array(dim);
    const gate = new Float32Array(2 * ff);
    const inner = new Float32Array(ff);
    const att = new Float64Array(p + 1);
    for (const b of this.blocks) {
      norm(x, b.n1, h);
      mul(b.qkv, h, qkv);
      for (let d = 0; d < 2; d++)
        for (let e = 0; e < heads; e++)
          for (let i = 0; i < half; i++) {
            const o = d * dim + e * hd + i;
            const cos = Math.cos(p * this.freq[i]!);
            const sin = Math.sin(p * this.freq[i]!);
            const u = qkv[o]!;
            const v = qkv[o + half]!;
            qkv[o] = u * cos - v * sin;
            qkv[o + half] = u * sin + v * cos;
          }
      b.k.set(qkv.subarray(dim, 2 * dim), p * dim);
      b.v.set(qkv.subarray(2 * dim), p * dim);
      mix.fill(0);
      for (let e = 0; e < heads; e++) {
        const o = e * hd;
        let top = -Infinity;
        for (let t = 0; t <= p; t++) {
          let s = 0;
          for (let i = 0; i < hd; i++) s += qkv[o + i]! * b.k[t * dim + o + i]!;
          att[t] = s / Math.sqrt(hd);
          if (att[t]! > top) top = att[t]!;
        }
        let z = 0;
        for (let t = 0; t <= p; t++) z += att[t] = Math.exp(att[t]! - top);
        for (let t = 0; t <= p; t++) {
          const a = att[t]! / z;
          for (let i = 0; i < hd; i++) mix[o + i]! += a * b.v[t * dim + o + i]!;
        }
      }
      mul(b.out, mix, h);
      for (let i = 0; i < dim; i++) x[i]! += h[i]!;
      norm(x, b.n2, h);
      mul(b.up, h, gate);
      for (let i = 0; i < ff; i++) {
        const g = gate[ff + i]!;
        inner[i] = (gate[i]! * g) / (1 + Math.exp(-g)); // a * silu(g)
      }
      mul(b.down, inner, h);
      for (let i = 0; i < dim; i++) x[i]! += h[i]!;
    }
    this.pos++;
    if (!wantLogits) return null;
    norm(x, this.last, h);
    const logits = new Float32Array(N_OUT);
    mul(this.head, h, logits);
    return logits;
  }

  /** Read a prompt from scratch and return the logits after its last token. */
  prefill(ids: number[]): Float32Array {
    this.pos = 0;
    ids.slice(0, -1).forEach((id) => this.feed(id, false));
    return this.feed(ids[ids.length - 1]!, true)!;
  }

  /** k programs for one prompt; `rand = null` is greedy. The prompt is read once and shared. */
  *sample(prompt: number[], k: number, rand: (() => number) | null): Generator<Sample> {
    const first = this.prefill(prompt);
    for (let j = 0; j < k; j++) {
      this.pos = prompt.length; // forget the previous attempt, keep the prompt
      let logits = first;
      const s: Sample = { prog: [], probs: [] };
      for (let t = 0; t < MAX_PROG; t++) {
        const p = softmax(logits, t === 0);
        s.probs.push(p);
        const tok = rand ? draw(p, rand()) : p.indexOf(Math.max(...p));
        if (tok === END) break;
        s.prog.push(tok);
        if (t < MAX_PROG - 1) logits = this.feed(WORD0 + tok, true)!;
      }
      yield s;
    }
  }
}

function softmax(logits: Float32Array, banEnd: boolean): number[] {
  const top = Math.max(...logits);
  const p = Array.from(logits, (v, i) => (banEnd && i === END ? 0 : Math.exp(v - top)));
  const z = p.reduce((a, b) => a + b, 0);
  return p.map((v) => v / z);
}

function draw(p: number[], u: number): number {
  let i = 0;
  for (let acc = p[0]!; acc <= u && i < p.length - 1; acc += p[++i]!);
  while (p[i] === 0 && i > 0) i--; // rounding at the very end must not pick a banned word
  return i;
}
