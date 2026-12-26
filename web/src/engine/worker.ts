/** Runs searches off the main thread. A new request replaces the one in progress. */
import type { Example } from './judge';
import { Policy, type Manifest } from './policy';
import { search, type Opened } from './search';

/** Without a model the search is blind. */
/** With `keep` it goes on after the first program that fits. */
export type Request = { id: number; model: { url: string; manifest: Manifest } | null; examples: Example[]; limit: number; keep?: boolean };
export type Reply = { id: number } & (
  | { type: 'ready' }
  | { type: 'opened'; opened: Opened[] }
  | { type: 'done' }
  | { type: 'error'; message: string }
);

const files = new Map<string, Promise<ArrayBuffer>>();
let current: { url: string; policy: Policy } | null = null;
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
const SLICE = 30; // ms of work between two messages

self.onmessage = async ({ data: q }: MessageEvent<Request | { warm: string[] }>) => {
  if ('warm' in q) {
    for (const url of q.warm) await weights(url).catch(() => undefined);
    return;
  }
  latest = q.id;
  try {
    if (q.model && current?.url !== q.model.url) {
      const { url, manifest } = q.model;
      const blob = await weights(url);
      if (latest !== q.id) return;
      current = { url, policy: new Policy(manifest, blob) };
    }
    send({ id: q.id, type: 'ready' });
    let batch: Opened[] = [];
    let since = performance.now();
    for (const o of search(q.model && current!.policy, q.examples, q.limit, q.keep)) {
      batch.push(o);
      if (performance.now() - since < SLICE) continue;
      send({ id: q.id, type: 'opened', opened: batch });
      batch = [];
      await breathe();
      if (latest !== q.id) return;
      since = performance.now();
    }
    if (batch.length) send({ id: q.id, type: 'opened', opened: batch });
    send({ id: q.id, type: 'done' });
  } catch (e) {
    send({ id: q.id, type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
