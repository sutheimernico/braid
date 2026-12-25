import { useCallback, useEffect, useRef, useState } from 'react';
import type { Opened } from './search';
import type { Reply, Request } from './worker';

export type Job = Omit<Request, 'id'>;
export type Search = { state: 'idle' | 'loading' | 'running' | 'done' | 'error'; opened: Opened[]; run: number };

const IDLE: Search = { state: 'idle', opened: [], run: 0 };

/** One worker per caller. `start` cancels whatever that worker was doing. */
export function useSearch() {
  const worker = useRef<Worker | null>(null);
  const id = useRef(0);
  const [search, set] = useState<Search>(IDLE);

  useEffect(() => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== id.current) return;
      set((s) => {
        switch (data.type) {
          case 'ready':
            return { ...s, state: 'running' };
          case 'opened':
            return { ...s, opened: [...s.opened, ...data.opened] };
          default:
            return { ...s, state: data.type };
        }
      });
    };
    w.onerror = () => set((s) => ({ ...s, state: 'error' }));
    return () => w.terminate();
  }, []);

  const start = useCallback((job: Job) => {
    id.current++;
    set({ state: 'loading', opened: [], run: id.current });
    worker.current?.postMessage({ ...job, id: id.current } satisfies Request);
  }, []);
  const warm = useCallback((urls: string[]) => worker.current?.postMessage({ warm: urls }), []);
  return { search, start, warm };
}
