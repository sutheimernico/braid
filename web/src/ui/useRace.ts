import { useEffect, useRef, useState } from 'react';
import type { Search } from '../engine/useSearch';

/** Places searched after `s` seconds of the race: slow enough to follow at first, then ever faster. */
export const placesAt = (s: number): number => Math.max(1, Math.floor(2 * s + Math.exp(1.25 * s) - 1));

export type Lane = { shown: number; done: boolean };

const settled = (s: Search) => s.state === 'done' || s.state === 'error';

/**
 * Both searches finish long before anyone could watch them. This plays them back on one shared
 * clock, one place each per tick, so a lane is ahead only because it needs fewer places.
 */
export function useRace(model: Search, blind: Search, replay: number, instant: boolean): { model: Lane; blind: Lane } {
  const key = `${model.run}/${blind.run}/${replay}`;
  const [clock, set] = useState({ key, places: 0 });
  const live = useRef({ model, blind });
  useEffect(() => {
    live.current = { model, blind };
  });
  const places = instant ? Infinity : clock.key === key ? clock.places : 0;

  useEffect(() => {
    if (instant) return;
    let time = 0;
    let last = performance.now();
    let id = requestAnimationFrame(function frame(now) {
      const { model: m, blind: b } = live.current;
      const next = placesAt(time);
      // Neither lane may run ahead of the other because one of them is still computing or loading.
      const short = [m, b].some((s) => !settled(s) && s.opened.length < next);
      if (!short) {
        set((c) => (c.key === key && c.places === next ? c : { key, places: next }));
        time += Math.min(50, Math.max(0, now - last)) / 1000;
      }
      last = now;
      if (short || next < Math.max(m.opened.length, b.opened.length) || !settled(m) || !settled(b)) id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, [key, instant]);

  const lane = (s: Search): Lane => ({
    shown: Math.min(places, s.opened.length),
    done: s.state === 'done' && places >= s.opened.length,
  });
  return { model: lane(model), blind: lane(blind) };
}
