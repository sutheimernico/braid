import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { openingTask, worked } from './data/derive';
import type { Run } from './data/types';
import { PageContext, STRINGS, usePage, useReducedMotion, type Ctx } from './ui/context';
import { Ask } from './ui/Ask';
import { Hero, type Finished } from './ui/Hero';
import { Loop } from './ui/Loop';
import { CODE_URL, Notes } from './ui/Notes';
import { Before, Results } from './ui/Results';
import type { Lang } from './ui/strings';
import type { Choice } from './ui/TaskPanel';

const savedLang = (): Lang => {
  try {
    return localStorage.getItem('braid-lang') === 'en' ? 'en' : 'de';
  } catch {
    return 'de'; // storage can be blocked; the page works without it
  }
};

export function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [run, setRun] = useState<Run | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const t = STRINGS[lang];
  const title = run && worked(run) ? t.title : t.titleTry; // no claim before the data backs it

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `Braid: ${title}`;
    try {
      localStorage.setItem('braid-lang', lang);
    } catch { /* see savedLang */ }
  }, [lang, title]);

  useEffect(() => {
    let live = true;
    fetch('data/run.json')
      .then((r) => (r.ok ? (r.json() as Promise<Run>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((r) => live && setRun(r))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [round]);

  return (
    <>
      {run?.note && <p className="note" role="note">{run.note}</p>}
      <nav className="top wide">
        <span className="mark">braid</span>
        {CODE_URL && <a href={CODE_URL}>{t.code}</a>}
        <div className="switch" role="group" aria-label={t.langLabel}>
          {(['de', 'en'] as const).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
        </div>
      </nav>
      {run ? <Page run={run} lang={lang} /> : (
        <main className="wide wait" role={failed ? 'alert' : 'status'}>
          <h1>{title}</h1>
          <p>{failed ? t.loadError : t.loading}</p>
          {failed && <button className="act" onClick={() => { setFailed(false); setRound((r) => r + 1); }}>{t.retry}</button>}
        </main>
      )}
    </>
  );
}

// The hero redraws on every tick of the race; the sections below must not follow.
const Below = memo(function Below({ finished, choice, picked, onTask }: { finished: Finished | null; choice: Choice; picked: Choice | null; onTask: (i: number) => void }) {
  const { run } = usePage();
  return (
    <>
      {run.ask && <Ask choice={picked} />}
      <Loop finished={finished} choice={choice} />
      <Results onTask={onTask} />
      <Before />
    </>
  );
});

function Page({ run, lang }: { run: Run; lang: Lang }) {
  const reduced = useReducedMotion();
  // Without motion nothing grows by itself, so the page opens on the finished model.
  const [age, setAge] = useState(reduced ? run.ages.length - 1 : 0);
  const [choice, setChoice] = useState<Choice>(() => ({ kind: 'bench', index: openingTask(run) }));
  const [picked, setPicked] = useState<Choice | null>(null); // the opening task was nobody's choice
  const choose = useCallback((c: Choice) => {
    setChoice(c);
    setPicked(c);
  }, []);
  const [finished, setFinished] = useState<Finished | null>(null);
  const ctx = useMemo<Ctx>(() => ({ run, lang, t: STRINGS[lang], age, setAge }), [run, lang, age]);
  const tryTask = useCallback((index: number) => {
    choose({ kind: 'bench', index });
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }, [reduced, choose]);
  return (
    <PageContext.Provider value={ctx}>
      <main>
        <Hero choice={choice} onChoose={choose} onFinished={setFinished} />
        <Below finished={finished} choice={choice} picked={picked} onTask={tryTask} />
      </main>
      <Notes />
    </PageContext.Provider>
  );
}
