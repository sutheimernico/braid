import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { testRun } from '../data/testRun';
import type { Dreams } from '../data/types';
import { parse } from '../engine/lang';
import { attempts } from '../engine/solve';
import { rng } from '../engine/rng';
import type { Request } from '../engine/worker';
import { PHASES, frames, smooth, swing } from './braid';

/** Stands in for the worker: a scripted "model" whose programs depend on the checkpoint. */
let script: Record<string, string[]>;
let broken = false;
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  postMessage(q: Request | { warm: string[] }) {
    if ('warm' in q) return;
    const send = (m: object) => this.onmessage?.({ data: { id: q.id, ...m } });
    queueMicrotask(() => {
      if (broken) return send({ type: 'error', message: 'HTTP 404' });
      send({ type: 'ready' });
      const progs = script[q.url.match(/age\d+/)![0]]!;
      const model = { *sample() { for (let i = 0; i < q.k; i++) yield { prog: parse(progs[i % progs.length]!), probs: Array.from({ length: 11 }, () => Array(42).fill(1 / 42) as number[]) }; } };
      for (const attempt of attempts(model, q.examples, q.k, rng(1))) send({ type: 'attempt', attempt });
      send({ type: 'done' });
    });
  }
  terminate() {}
}

let reduced = true;
let run = testRun();
beforeEach(() => {
  reduced = true;
  broken = false;
  run = testRun();
  script = { age00: ['rev', '1 +'], age01: ['sum rev'], age02: ['rev', 'sort rev'] };
  localStorage.clear();
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('matchMedia', () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => run }));
  vi.stubGlobal('scrollTo', vi.fn());
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** In small steps, because React only renders (and sets the next timer) when an act ends. */
const pass = async (ms: number, step = 20) => {
  for (let t = 0; t < ms; t += step) await act(async () => { await vi.advanceTimersByTimeAsync(step); });
};
const open = async () => {
  render(<App />);
  await pass(400);
};
const program = () => screen.getByTestId('program').textContent;
const setAge = (v: number) => fireEvent.change(screen.getAllByRole('slider')[0]!, { target: { value: String(v) } });

describe('page', () => {
  it('answers differently at different ages', async () => {
    await open();
    expect(program()).toBe('sortrev');
    expect(screen.getByText('Passt auf alle vier Beispiele.')).toBeTruthy();
    expect(screen.getByText(/auch bei den 16 Beispielen/)).toBeTruthy();
    setAge(0);
    await pass(400);
    expect(screen.getByText('32 Versuche, keiner passt.')).toBeTruthy();
    expect(screen.getByTestId('history').children).toHaveLength(32);
  });

  it('grows up by itself, word by word, until somebody takes over', async () => {
    reduced = false;
    await open();
    const slider = () => (screen.getAllByRole('slider')[0] as HTMLInputElement).value;
    expect(slider()).toBe('0');
    await pass(150);
    const early = program()!.length;
    expect(early).toBeGreaterThan(0);
    await pass(12_000, 100);
    expect(slider()).toBe('2');
    fireEvent.click(screen.getByText('Von Geburt an abspielen'));
    await pass(300);
    expect(slider()).toBe('0');
    fireEvent.click(screen.getByText('Anhalten'));
    await pass(5000, 100);
    expect(slider()).toBe('0');
  }, 30_000);

  it('steps through the program and shows the stack changing', async () => {
    await open();
    fireEvent.click(screen.getByText('Schritt für Schritt'));
    const stack = () => screen.getByTestId('stack').textContent;
    expect(stack()).toBe('[0 3 1]');
    fireEvent.click(screen.getByText('Nächstes Wort'));
    expect(stack()).toBe('[0 1 3]');
    fireEvent.keyDown(screen.getByTestId('stack'), { key: 'ArrowRight' });
    expect(stack()).toBe('[3 1 0]');
    expect(screen.getByText(/Das ist das Ergebnis/)).toBeTruthy();
    fireEvent.click(screen.getByText('Schritt zurück'));
    expect(stack()).toBe('[0 1 3]');
  });

  it('refuses invalid examples and solves valid ones', async () => {
    script.age02 = ['sum'];
    await open();
    fireEvent.click(screen.getByText('Eigene Beispiele'));
    const first = screen.getByLabelText('Beispiel 1, Eingabe');
    fireEvent.change(first, { target: { value: '1 zwei' } });
    fireEvent.click(screen.getByText('Lösen lassen'));
    expect(screen.getByText(/nur ganze Zahlen/)).toBeTruthy();
    expect(screen.getByTestId('taskname').textContent).toBe('absteigend sortieren');
    fireEvent.change(first, { target: { value: '1 2' } });
    ['3', '7', '5', '6'].forEach((v, i) => fireEvent.change(screen.getByLabelText(`Beispiel ${i + 1}, Ergebnis`), { target: { value: v } }));
    ['1 2', '3 4', '1 4', '2 4'].forEach((v, i) => fireEvent.change(screen.getByLabelText(`Beispiel ${i + 1}, Eingabe`), { target: { value: v } }));
    fireEvent.click(screen.getByText('Lösen lassen'));
    await pass(400);
    expect(screen.getByTestId('taskname').textContent).toBe('Deine Beispiele');
    expect(program()).toBe('sum');
    expect(screen.queryByText(/16 Beispielen/)).toBeNull(); // nothing hidden to check against
  });

  it('recovers from weights that do not load', async () => {
    broken = true;
    await open();
    expect(screen.getAllByText(/Gewichte für dieses Alter/).length).toBeGreaterThan(0);
    broken = false;
    fireEvent.click(screen.getAllByText('Noch mal versuchen')[0]!);
    await pass(400);
    expect(program()).toBe('sortrev');
  });

  it('recovers from data that does not load', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 }));
    await open();
    expect(screen.getByRole('alert').textContent).toContain('ließen sich nicht laden');
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => run }));
    fireEvent.click(screen.getByText('Noch mal versuchen'));
    await pass(400);
    expect(program()).toBe('sortrev');
  });

  it('switches every text to English and remembers it', async () => {
    await open();
    fireEvent.click(screen.getByText('EN'));
    expect(screen.getByText('Fits all four examples.')).toBeTruthy();
    expect(screen.getByTestId('taskname').textContent).toBe('sort descending');
    expect(localStorage.getItem('braid-lang')).toBe('en');
  });

  it('fills the task grid with age and sends a tapped task to the top', async () => {
    await open();
    const solved = () => screen.getByTestId('taskgrid').querySelectorAll('[data-solved]').length;
    expect(solved()).toBe(2);
    setAge(0);
    expect(solved()).toBe(0);
    fireEvent.click(screen.getByLabelText(/^Summe der Liste/));
    expect(screen.getByTestId('taskname').textContent).toBe('Summe der Liste');
  });

  it('shows recorded test-time learning only when it exists', async () => {
    await open();
    expect(screen.queryByText('Es lernt noch während der Prüfung')).toBeNull();
    cleanup();
    const rounds = (n: number) => Array.from({ length: n }, (_, i) => ({ best: i / 4, prog: `${i} +`, runs: 1 }));
    run.dreams = { ckpt: '', failed: 1, rows: [
      { task: 'sort descending', seed: 0, learn: true, right: true, samples: 200, prog: 'sort rev', rounds: rounds(4) },
      { task: 'sort descending', seed: 0, learn: false, right: false, samples: 300, prog: null, rounds: rounds(5) },
    ] } satisfies Dreams;
    await open();
    expect(screen.getByText('Aufgezeichnet, läuft nicht im Browser')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Runde 5'), { target: { value: '1' } });
    expect(screen.getByTestId('dream-learn').textContent).toContain('1 +');
    expect(screen.getByTestId('dream-learn').textContent).not.toContain('Gelöst');
  });
});

describe('braid', () => {
  it('crosses like hair: whenever two strands meet, one is above and one below, in turn', () => {
    const over: string[] = [];
    for (let t = 0; t < 2 * Math.PI; t += 0.001)
      for (const [a, b] of [[0, 1], [1, 2], [0, 2]] as const) {
        const gap = (x: number) => swing(x + PHASES[a]).side - swing(x + PHASES[b]).side;
        if (gap(t) * gap(t + 0.001) > 0) continue;
        const [ha, hb] = [swing(t + PHASES[a]).height, swing(t + PHASES[b]).height];
        expect(ha * hb).toBeLessThan(-0.5);
        over.push(ha > hb ? `${a}${b}` : `${b}${a}`);
      }
    expect(over).toHaveLength(6);
    // The hair braid's signature (its closure is the Borromean rings): 0 over 1, 1 over 2, 2 over 0.
    expect([...new Set(over)].sort()).toEqual(['01', '12', '20']);
  });
  it('passes through every measured point without overshooting', () => {
    const pts = [{ x: 0, y: 10 }, { x: 50, y: 10 }, { x: 100, y: 90 }, { x: 150, y: 60 }];
    const s = smooth(pts);
    for (const p of pts) expect(s.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-9)).toBe(true);
    expect(Math.max(...s.map((q) => q.y))).toBeLessThanOrEqual(90);
    expect(Math.min(...s.map((q) => q.y))).toBeGreaterThanOrEqual(10);
    const f = frames(s);
    expect(Math.hypot(f[5]!.nx, f[5]!.ny)).toBeCloseTo(1);
  });
});
