import { OWN } from '../data/derive';
import { ageText, usePage } from './context';

export const CODE_URL = 'https://github.com/sutheimernico/braid';
const PAPERS = [
  ['Mastering Chess and Shogi by Self-Play with a General Reinforcement Learning Algorithm', '1712.01815'],
  ['Thinking Fast and Slow with Deep Learning and Tree Search', '1705.08439'],
  ['Single-Agent Policy Tree Search With Guarantees', '1811.10928'],
  ['Hindsight Experience Replay', '1707.01495'],
  ['Write, Execute, Assess: Program Synthesis with a REPL', '1906.04604'],
] as const;

export function Notes() {
  const { t, run } = usePage();
  const mine = run.arms[OWN] ?? [];
  const items = t.notes.items({
    params: t.n(run.params), layers: run.manifest.config?.layers ?? 0, dim: run.manifest.config?.dim ?? 0,
    minutes: ageText(t, run.minutes * 60, 1), runs: mine.length, opened: run.opened,
  });
  return (
    <footer className="notes">
      <div className="wide">
        <h2>{t.notes.title}</h2>
        <dl>{items.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        <div className="pair">
          <div><h3>{t.notes.limitsTitle}</h3><ul>{t.notes.limits.map((l) => <li key={l}>{l}</li>)}</ul></div>
          <div>
            <h3>{t.notes.papersTitle}</h3>
            <ul>{PAPERS.map(([name, id]) => <li key={id}><a href={`https://arxiv.org/abs/${id}`}>{name}</a></li>)}</ul>
          </div>
        </div>
        <p className="name">{t.notes.name}</p>
      </div>
    </footer>
  );
}
