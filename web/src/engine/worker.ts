/** Runs checkpoints off the main thread. A new request replaces the one in progress. */
import { Model, type Manifest } from './model';
import { rng } from './rng';
import { attempts, type Attempt, type Example } from './solve';

export type Request = { id: number; url: string; manifest: Manifest; examples: Example[]; k: number; seed: number };
export type Reply = { id: number } & (
  | { type: 'ready' }
  | { type: 'attempt'; attempt: Attempt }
  | { type: 'done' }
  | { type: 'error'; message: string }
);

const files = new Map<string, Promise<ArrayBuffer>>();
let current: { url: string; model: Model } | null = null;
let latest = 0;

function weights(url: string): Promise<ArrayBuffer> {
  let f = files.get(url);
  if (!f) {
    f = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    });
    f.catch(() => files.delete(url)); // a failed download may be retried
    files.set(url, f);
  }
  return f;
}

const send = (m: Reply) => postMessage(m);
const breathe = () => new Promise((r) => setTimeout(r, 0)); // lets a newer request in

self.onmessage = async ({ data: q }: MessageEvent<Request | { warm: string[] }>) => {
  if ('warm' in q) {
    for (const url of q.warm) await weights(url).catch(() => undefined);
    return;
  }
  latest = q.id;
  try {
    if (current?.url !== q.url) {
      const blob = await weights(q.url);
      if (latest !== q.id) return;
      current = { url: q.url, model: new Model(q.manifest, blob) };
    }
    send({ id: q.id, type: 'ready' });
    const { model } = current;
    for (const attempt of attempts(model, q.examples, q.k, rng(q.seed))) {
      send({ id: q.id, type: 'attempt', attempt });
      await breathe();
      if (latest !== q.id) return;
    }
    send({ id: q.id, type: 'done' });
  } catch (e) {
    send({ id: q.id, type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
