import { useEffect, useState } from 'react';
import type { Solve } from '../engine/useSolver';

export type Playback = {
  /** attempt on screen and how many of its words are written */
  at: number; words: number;
  finished: boolean; solved: boolean;
};

/** The model is faster than anyone can read; this shows its attempts at a readable pace, faster and faster. */
export function usePlayback(solve: Solve, instant: boolean): Playback {
  const [cursor, set] = useState({ run: 0, at: 0, words: 0 });
  const here = cursor.run === solve.run ? cursor : { run: solve.run, at: 0, words: 0 };
  const cur = solve.attempts[here.at];
  const written = !!cur && here.words >= cur.prog.length;
  const isLast = here.at === solve.attempts.length - 1;
  const finished = written && isLast && solve.state === 'done';

  const { run, at, words } = here;
  useEffect(() => {
    if (instant) {
      const last = solve.attempts[solve.attempts.length - 1];
      if (last) set({ run, at: solve.attempts.length - 1, words: last.prog.length });
      return;
    }
    if (!cur || finished || (written && isLast)) return;
    const word = at === 0 ? 130 : at < 3 ? 60 : at < 10 ? 28 : 14;
    const rest = at === 0 ? 420 : at < 3 ? 220 : at < 10 ? 80 : 36;
    const id = setTimeout(
      () => set(written ? { run, at: at + 1, words: 0 } : { run, at, words: words + 1 }),
      written ? rest : word,
    );
    return () => clearTimeout(id);
  }, [cur, finished, written, isLast, instant, run, at, words, solve.attempts]);

  return { at, words, finished, solved: finished && !!cur?.fits };
}
