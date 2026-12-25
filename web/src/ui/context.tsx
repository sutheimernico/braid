import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Run } from '../data/types';
import { STRINGS, type Lang, type Strings } from './strings';

export type Ctx = { run: Run; lang: Lang; t: Strings; age: number; setAge: (i: number) => void };
export const PageContext = createContext<Ctx | null>(null);
export function usePage(): Ctx {
  const c = useContext(PageContext);
  if (!c) throw new Error('PageContext missing');
  return c;
}
export { STRINGS };

export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, set] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    const on = () => set(m.matches);
    m?.addEventListener('change', on);
    return () => m?.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => setWidth(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, width] as const;
}

/** The small ⓘ next to a number: one plain sentence, on tap, hover or focus. */
export function Info({ what, children }: { what: string; children: ReactNode }) {
  const { t } = usePage();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const b = button.current;
    const s = bubble.current;
    if (!open || !b || !s) return;
    const r = b.getBoundingClientRect();
    const w = s.offsetWidth;
    s.style.left = `${Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2))}px`;
    const above = r.top - s.offsetHeight - 6;
    s.style.top = `${above > 8 ? above : r.bottom + 6}px`;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, { passive: true });
    return () => window.removeEventListener('scroll', close);
  }, [open]);

  return (
    <span className="info" onMouseLeave={() => setOpen(false)}>
      <button
        ref={button} type="button" aria-label={t.infoLabel(what)} aria-expanded={open} aria-describedby={open ? id : undefined}
        onClick={() => setOpen(true)} onMouseEnter={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        i
      </button>
      {/* On the body: a transformed parent would otherwise capture the fixed position. */}
      {open && createPortal(<span ref={bubble} id={id} role="tooltip" className="bubble">{children}</span>, document.body)}
    </span>
  );
}

export function ageText(t: Strings, seconds: number, index: number): string {
  if (index === 0) return t.hero.birth;
  const m = seconds < 60 ? 0 : Math.round(seconds / 60);
  return m < 60 ? t.hero.minutes(m) : t.hero.hours(Math.floor(m / 60), m % 60);
}

/** The same age as the big braid, as a plain slider for the sections further down. */
export function AgeSlider() {
  const { run, t, age, setAge } = usePage();
  const label = ageText(t, run.ages[age]!.spent, age);
  return (
    <label className="ageslider">
      <span>{t.hero.slider}: <b>{label}</b></span>
      <input
        type="range" min={0} max={run.ages.length - 1} value={age} aria-valuetext={label}
        style={{ '--p': age / Math.max(1, run.ages.length - 1) } as React.CSSProperties}
        onChange={(e) => setAge(Number(e.target.value))}
      />
    </label>
  );
}
