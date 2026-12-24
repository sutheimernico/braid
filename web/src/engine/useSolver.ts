import { useCallback, useEffect, useRef, useState } from 'react';
import type { Reply, Request } from './worker';
import type { Attempt } from './solve';

export type Job = Omit<Request, 'id'>;
export type Solve = { state: 'idle' | 'loading' | 'running' | 'done' | 'error'; attempts: Attempt[]; run: number };

const IDLE: Solve = { state: 'idle', attempts: [], run: 0 };

/** One worker per caller. `start` cancels whatever that worker was doing. */
export function useSolver() {
  const worker = useRef<Worker | null>(null);
  const id = useRef(0);
  const [solve, setSolve] = useState<Solve>(IDLE);

  useEffect(() => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== id.current) return;
      setSolve((s) => {
        switch (data.type) {
          case 'ready':
            return { ...s, state: 'running' };
          case 'attempt':
            return { ...s, attempts: [...s.attempts, data.attempt] };
          default:
            return { ...s, state: data.type };
        }
      });
    };
    w.onerror = () => setSolve((s) => ({ ...s, state: 'error' }));
    return () => w.terminate();
  }, []);

  const start = useCallback((job: Job) => {
    id.current++;
    setSolve({ state: 'loading', attempts: [], run: id.current });
    worker.current?.postMessage({ ...job, id: id.current } satisfies Request);
  }, []);
  const warm = useCallback((urls: string[]) => worker.current?.postMessage({ warm: urls }), []);
  return { solve, start, warm };
}
