import { usePage } from './context';

export const CODE_URL = 'https://github.com/sutheimernico/braid';
const PAPERS = [
  ['Self-Play Pretraining with Zero Data', '2609.30063'],
  ['Absolute Zero', '2505.03335'],
  ['Survive or Collapse', '2605.22217'],
  ['Vocabulary Dropout', '2604.03472'],
  ['CodeIt', '2402.04858'],
] as const;

export function Notes() {
  const { t, run } = usePage();
  const shown = Object.values(run.arms)[0]!.find((r) => r.seed === run.seed);
  const items = t.notes.items({
    near: shown?.near.length ?? 0, clean: shown?.solved_clean ?? 0,
    params: run.params.toLocaleString(t.locale), k: run.k, hero: run.seed, seeds: Object.values(run.arms)[0]!.length,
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
