import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { testRun } from '../data/testRun';
import { WORDS, parse } from '../engine/lang';
import { search, type Opened } from '../engine/search';
import type { Request } from '../engine/worker';
import { PHASES, frames, smooth, swing } from './braid';
import { WORDS_DE, WORDS_EN } from './wordHelp';
import { placesAt } from './useRace';

/** Stands in for the worker. Blind search is the real one; the "model" opens the states of a script. */
let script: Record<string, string[]>;
let broken = false;
let asked: Request[];
const scripted = (progs: string[], q: Request): Opened[] => {
  const last = parse(progs[progs.length - 1]!);
  const solved = progs[progs.length - 1] !== '';
  const at = (prog: number[], hit: number | null): Opened => {
    const probs = WORDS.map((_, i) => (i === (hit ?? 0) ? 0.6 : 0.01));
    return { prog, stacks: q.examples.map(([x]) => [x]), probs, fresh: [28, 30, 33], hit };
  };
  const wrong = progs.slice(0, -1).map((p) => at(parse(p), null));
  const path = solved ? last.map((w, i) => at(last.slice(0, i), i === last.length - 1 ? w : null)) : [];
  return [...path.slice(0, 1), ...wrong, ...path.slice(1)];
};
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  postMessage(q: Request | { warm: string[] }) {
    if ('warm' in q) return;
    asked.push(q);
    const send = (m: object) => this.onmessage?.({ data: { id: q.id, ...m } });
    queueMicrotask(() => {
      if (q.model && broken) return send({ type: 'error', message: 'HTTP 404' });
      send({ type: 'ready' });
      const opened = q.keep ? [...search(null, q.examples, 300, true)] : q.model ? scripted(script[q.model.url.match(/age\d+/)![0]]!, q) : [...search(null, q.examples, 300)];
      send({ type: 'opened', opened });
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
  asked = [];
  run = testRun();
  script = { age00: ['', '1', '2', ''], age01: ['max', 'min', 'sort rev'], age02: ['sort rev'] };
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
const text = (id: string) => screen.getByTestId(id).textContent!;
const count = (who: 'model' | 'blind') => Number(text(`count-${who}`).replace(/\D/g, ''));
const slider = () => screen.getAllByRole('slider')[0] as HTMLInputElement;
const setAge = (v: number) => fireEvent.change(slider(), { target: { value: String(v) } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('race', () => {
  it('shows who needed less work, and the answer changes with age', async () => {
    await open();
    expect(text('end-model')).toContain('sortrev');
    expect(text('end-model')).toContain('auch bei 16 Beispielen');
    const [m, b] = [count('model'), count('blind')];
    expect(m).toBe(2);
    expect(b).toBeGreaterThan(5);
    expect(text('verdict')).toContain(`Das Modell kommt mit 2 Stellen aus. Stures Durchprobieren braucht ${b}`);
    setAge(1);
    await pass(400);
    expect(count('model')).toBe(4);
    expect(count('blind')).toBe(b);
    setAge(0);
    await pass(400);
    expect(text('end-model')).toContain('nichts gefunden');
    expect(text('verdict')).toContain('Stures Durchprobieren findet sie');
  });

  it('runs both sides on one clock, place by place, until each is done', async () => {
    reduced = false;
    await open();
    await pass(1200);
    fireEvent.click(screen.getByText('Anhalten'));
    setAge(2);
    await pass(300);
    expect(count('model')).toBe(count('blind'));
    expect(text('verdict')).toBe('');
    await pass(1200);
    expect(count('model')).toBe(2);
    const mid = count('blind');
    expect(mid).toBeGreaterThan(2);
    expect(text('end-blind')).toContain('sucht');
    await pass(5000);
    expect(count('blind')).toBeGreaterThan(mid);
    expect(text('verdict')).toContain('Das Modell kommt mit 2');
    click('Rennen wiederholen');
    await pass(60);
    expect(count('blind')).toBeLessThan(3);
  }, 30_000);

  it('grows up by itself until somebody takes over', async () => {
    reduced = false;
    await open();
    expect(slider().value).toBe('0');
    await pass(9000, 50);
    expect(slider().value).toBe('2');
    click('Von Geburt an abspielen');
    await pass(200);
    expect(slider().value).toBe('0');
    click('Anhalten');
    await pass(5000, 50);
    expect(slider().value).toBe('0');
  }, 30_000);

  it('does not celebrate a lucky fit', async () => {
    script.age02 = ['sort rev'];
    run.tasks[1]!.examples = run.tasks[1]!.examples.map(([x, y], i) => [x, i < 4 ? y : 0]);
    await open();
    expect(text('end-model')).toContain('Zufallstreffer');
    expect(text('verdict')).toContain('Beide finden keine richtige Lösung');
  });

  it('lets the finished model search longer when it found nothing', async () => {
    script.age02 = ['', '1', ''];
    await open();
    expect(asked.filter((q) => q.model).pop()!.limit).toBe(50);
    script.age02 = ['1', 'sort rev'];
    click('Modell bis 500 Stellen suchen lassen');
    await pass(400);
    expect(asked.filter((q) => q.model).pop()!.limit).toBe(500);
    expect(text('end-model')).toContain('sortrev');
  });

  it('speeds up without skipping the start', () => {
    expect(placesAt(0)).toBe(1);
    expect(placesAt(1)).toBeLessThan(6);
    expect(placesAt(7)).toBeGreaterThan(5000);
  });
});

describe('what the model sees', () => {
  it('steps through the solution on the stacks of all examples', async () => {
    await open();
    expect(text('stacks')).toMatch(/^\[0 3 1\]\[3 1 0\]/);
    click('Weiter');
    expect(text('stacks')).toMatch(/^\[0 1 3\]\[3 1 0\]/);
    expect(text('where')).toBe('Schritt 1 von 2');
    fireEvent.keyDown(screen.getByTestId('stacks'), { key: 'ArrowRight' });
    expect(text('stacks')).toMatch(/^\[3 1 0\]\[3 1 0\]/);
    expect(screen.getByText(/genau das gewünschte Ergebnis/)).toBeTruthy();
    click('Zurück');
    expect(text('stacks')).toMatch(/^\[0 1 3\]/);
    click('Alle Stellen');
    expect(text('where')).toBe('Stelle 1 von 2');
  });
});

describe('tasks', () => {
  it('refuses invalid examples and searches for valid ones', async () => {
    script.age02 = ['sum'];
    await open();
    click('Eigene Beispiele');
    const first = screen.getByLabelText('Beispiel 1, Eingabe');
    fireEvent.change(first, { target: { value: '1 zwei' } });
    click('Suchen lassen');
    expect(screen.getByText(/nur ganze Zahlen/)).toBeTruthy();
    expect(text('taskname')).toBe('absteigend sortieren');
    ['1 2', '3 4', '1 4', '2 4'].forEach((v, i) => fireEvent.change(screen.getByLabelText(`Beispiel ${i + 1}, Eingabe`), { target: { value: v } }));
    ['3', '7', '5', '6'].forEach((v, i) => fireEvent.change(screen.getByLabelText(`Beispiel ${i + 1}, Ergebnis`), { target: { value: v } }));
    click('Suchen lassen');
    await pass(400);
    expect(text('taskname')).toBe('Deine Beispiele');
    expect(asked.pop()!.examples[0]).toEqual([[1, 2], 3]);
    expect(text('end-model')).toBe('sumPasst auf alle vier Beispiele.'); // nothing hidden to check against
  });

  it('shows the trained model when a task is picked while the page plays by itself', async () => {
    reduced = false;
    await open();
    expect(slider().value).toBe('0');
    click('Andere Aufgabe');
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Summe der Liste'));
    await pass(200);
    expect(slider().value).toBe('2');
    expect(text('taskname')).toBe('Summe der Liste');
  });

  it('fills the grid with age and sends a tapped task to the race', async () => {
    await open();
    const solved = () => screen.getByTestId('taskgrid').querySelectorAll('[data-solved]').length;
    expect(solved()).toBe(2);
    setAge(0);
    expect(solved()).toBe(0);
    fireEvent.click(screen.getByLabelText(/^Summe der Liste/));
    await pass(400);
    expect(text('taskname')).toBe('Summe der Liste');
    expect(text('end-blind')).toContain('sum');
  });
});

describe('asking back', () => {
  const scores = (...chosen: number[]) => ({ chosen, random: chosen.map((v, i) => (i ? v - 0.05 : v)) });
  beforeEach(() => {
    run.ask = { opened: 500, arms: { braid: [scores(0.6, 0.7), scores(0.61, 0.69)] }, blind: scores(0.5, 0.5), helps: [0] };
    run.arms.braid = run.arms.braid!.map((r) => ({ ...r, eight: { '500': { solved: 0.72 } } }));
  });
  const card = () => within(screen.getByTestId('askcard'));
  const asks = () => card().queryByRole('heading')?.querySelector('code')?.textContent?.match(/-?\d+/g)?.map(Number) ?? null;

  it('narrows the candidates down with every answer and checks the rest on hidden examples', async () => {
    await open();
    expect(text('asktask')).toBe('Summe der Liste');
    let asked = 0;
    for (let q = asks(); q; q = asks()) {
      const sum = String(q.reduce((a, b) => a + b, 0));
      const all = card().getAllByRole('listitem');
      expect(all.length).toBeGreaterThan(0);
      fireEvent.click(within(all.find((l) => l.querySelector('b')!.textContent === sum)!).getByRole('button'));
      expect(++asked).toBeLessThan(6);
    }
    expect(asked).toBeGreaterThan(0);
    expect(screen.getAllByText('deine Antwort')).toHaveLength(asked);
    expect(text('askcard')).toContain('Stimmt auch bei 16 Beispielen');
    click('Antworten löschen');
    expect(asks()).not.toBeNull();
    expect(screen.queryByText('deine Antwort')).toBeNull();
  });

  it('takes a typed answer that no candidate gives, and records it', async () => {
    await open();
    click('Etwas anderes');
    const field = () => screen.getByLabelText(/^Dann sag es ihm/);
    fireEvent.change(field(), { target: { value: 'x' } });
    click('Antworten');
    expect(text('askcard')).toContain('nur ganze Zahlen');
    fireEvent.change(field(), { target: { value: '99' } });
    click('Antworten');
    expect(text('askcard')).toContain('Keiner der Kandidaten kommt auf diese Antwort');
    expect(screen.getAllByText('deine Antwort')).toHaveLength(1);
    click('Antworten löschen');
    expect(document.activeElement).toBe(screen.getByTestId('askcard'));
    expect(asks()).not.toBeNull();
  });

  it('follows a task picked above and starts over with it', async () => {
    await open();
    fireEvent.click(screen.getByLabelText(/^absteigend sortieren/));
    await pass(400);
    expect(text('asktask')).toBe('absteigend sortieren');
  });

  it('reports the registered goals from the data', async () => {
    await open();
    expect(text('askreading')).toContain('von 60–61 auf 69–70 von 100');
    expect(text('askreading')).toMatch(/ausgeloste Frage \(erreicht\).*Frage \(erreicht\).*mehr als 72 \(verfehlt\)/);
  });
});

describe('failures', () => {
  it('recovers from weights that do not load; the blind side runs on', async () => {
    broken = true;
    await open();
    expect(screen.getByRole('alert').textContent).toContain('Gewichte für dieses Alter');
    expect(count('blind')).toBeGreaterThan(5);
    broken = false;
    click('Noch mal versuchen');
    await pass(400);
    expect(text('end-model')).toContain('sortrev');
  });

  it('recovers from data that does not load', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 }));
    await open();
    expect(screen.getByRole('alert').textContent).toContain('ließen sich nicht laden');
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => run }));
    click('Noch mal versuchen');
    await pass(400);
    expect(text('end-model')).toContain('sortrev');
  });
});

describe('learning', () => {
  it('shrinks a real program and shows the next find', async () => {
    reduced = false;
    await open();
    const rope = () => screen.getByTestId('rope').getAttribute('aria-label');
    expect(rope()).toBe('rev rev sum');
    expect(text('length')).toBe('3 Wörter');
    await pass(1500);
    expect(rope()).toBe('sum');
    expect(text('length')).toBe('1 Wort');
    click('Langen Weg zeigen');
    expect(rope()).toBe('rev rev sum');
    click('Nächster Fund');
    expect(rope()).toBe('sort head');
  });

  it('turns the detours of the current search into other questions', async () => {
    await open();
    const rows = within(screen.getByTestId('detours')).getAllByRole('listitem').map((l) => l.textContent);
    expect(rows).toContain('sumist die Antwort auf[0 3 1] → 4');
    expect(rows).toContain('headist die Antwort auf[0 3 1] → 0');
    expect(rows.join()).not.toContain('max'); // gives 3 on every example: no question worth asking
  });

  it('counts what was collected at each age', async () => {
    await open();
    expect(text('learnstats')).toContain('200');
    setAge(0);
    expect(text('learnstats')).not.toContain('200');
  });
});

describe('results', () => {
  const at = (s: number, seed: number) => ({ seed, curve: [[0, 0], [9, s]] as [number, number][], budgets: {} });
  const headline = () => screen.getByRole('heading', { level: 1 }).textContent;

  it('claims self-teaching only when the data backs it', async () => {
    await open();
    expect(headline()).toContain('versucht');
    cleanup();
    run.arms = { braid: [at(0.5, 0), at(0.6, 1)], nosearch: [at(0.2, 0), at(0.3, 1)] };
    await open();
    expect(headline()).toBe('Ein Modell lernt programmieren. Ganz von null.');
    expect(screen.getByText(/Beide Läufe liegen darüber/)).toBeTruthy();
  });

  it('says so when goals are missed and the control is level', async () => {
    run.arms = { braid: [at(0.38, 0), at(0.42, 1)], nosearch: [at(0.39, 0), at(0.42, 1)] };
    await open();
    expect(headline()).toContain('lernt programmieren');
    expect(screen.getByText(/Alle drei vorher gesetzten Ziele hat es verfehlt, eines davon knapp\./)).toBeTruthy();
    expect(screen.getByText(/Nicht jeder Lauf liegt darüber, das vorher gesetzte Ziel ist verfehlt/)).toBeTruthy();
    expect(screen.getByText(/Kein Lauf liegt darüber, das vorher gesetzte Ziel ist verfehlt/)).toBeTruthy();
    expect(screen.getByText(/Ein Unterschied ist nicht messbar/)).toBeTruthy();
    expect(screen.getByText(/hat nicht messbar geholfen/)).toBeTruthy();
    expect(screen.queryByText(/Vergleichslauf ohne Suche fehlt/)).toBeNull();
  });

  it('shows one table row per checkpoint although the runs saved a second apart', async () => {
    const curve = (d: number) => [[0, 0.1], [129 + d, 0.2], [289 - d, 0.3]] as [number, number][];
    run.arms = { braid: [{ seed: 0, curve: curve(0), budgets: {} }, { seed: 1, curve: curve(1), budgets: {} }] };
    await open();
    const chart = within(screen.getByTestId('overtime'));
    fireEvent.click(chart.getByText('Als Tabelle'));
    const rows = chart.getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(rows.slice(0, 3)).toEqual(['01010', '2 Min.2020', '5 Min.3030']);
    expect(rows.join()).not.toContain('–');
  });

  it('describes all 41 words with a verb phrase in both languages', () => {
    for (const w of WORDS) {
      expect(WORDS_DE[w]).toMatch(/^\p{Ll}+t,? /u);
      expect(WORDS_EN[w]).toMatch(/^[a-z]+s /);
    }
  });

  it('links to the published code', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Code' }).getAttribute('href')).toBe('https://github.com/sutheimernico/braid');
  });

  it('switches the work chart between four and eight examples and discloses the second', async () => {
    const b = (x: number, y: number, z: number) => ({ '50': { solved: x }, '500': { solved: y }, '5000': { solved: z } });
    run.arms.braid![0] = { ...run.arms.braid![0]!, budgets: b(0.5, 0.6, 0.65), eight: b(0.55, 0.66, 0.83) };
    run.blind_eight = b(0.1, 0.4, 0.7);
    await open();
    const chart = within(screen.getByTestId('overwork'));
    fireEvent.click(chart.getByText('Als Tabelle'));
    expect(text('reading')).toContain('Stures Durchprobieren liegt vorn bei 5.000 Stellen (65 gegen 70)');
    expect(text('reading')).toContain('vorher festgelegte Messung');
    expect(chart.queryByText('83')).toBeNull();
    fireEvent.click(chart.getByText('8 Beispiele'));
    expect(chart.getByText('83')).toBeTruthy();
    expect(text('reading')).not.toContain('Durchprobieren liegt vorn');
    expect(text('reading')).toContain('erst dazu, als die Ergebnisse mit vier Beispielen bekannt waren');
    fireEvent.click(chart.getByText('4 Beispiele'));
    expect(chart.getByText('65')).toBeTruthy();
  });

  it('draws the work chart from budgets once they exist', async () => {
    await open();
    expect(screen.getByText(/nur die Messung mit 50 Stellen/)).toBeTruthy();
    cleanup();
    run.arms.braid![0]!.budgets = { '50': { solved: 0.5 }, '500': { solved: 0.81 } };
    await open();
    expect(screen.queryByText(/nur die Messung mit 50 Stellen/)).toBeNull();
    fireEvent.click(within(screen.getByTestId('overwork')).getByText('Als Tabelle'));
    expect(within(screen.getByTestId('overwork')).getByText('81')).toBeTruthy();
  });

  it('switches every text to English and remembers it', async () => {
    await open();
    click('EN');
    expect(text('verdict')).toContain('The model gets by with 2 places');
    expect(text('taskname')).toBe('sort descending');
    expect(document.body.textContent).not.toMatch(/Durchprobieren|Stellen|Läufe/);
    expect(localStorage.getItem('braid-lang')).toBe('en');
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
