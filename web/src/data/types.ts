/** Shape of public/data/run.json, written by scripts/export_climb.py. */
import type { Example } from '../engine/judge';
import type { Manifest } from '../engine/policy';

/** right on the hidden examples, fits the shown ones, states opened, program */
export type TaskResult = [right: 0 | 1, fits: 0 | 1, opened: number, prog: string | null];
export type Age = { file: string; bytes: number; spent: number; known: number; solved: number; tasks: TaskResult[] };
export type LogPoint = {
  spent: number; round: number; known: number; shortened: number; mean_len: number;
  fresh: number; detours: number; shorter: number; rate: number; loss: number;
};
/** Solved share of the last checkpoint for a number of opened states. Empty until measured. */
export type Budgets = Record<string, { solved: number }>;
export type ArmRun = {
  seed: number; curve: [spent: number, solved: number][]; budgets: Budgets;
  /** the same with eight shown examples; the network still sees four */
  eight?: Budgets;
};
/** Share solved after 0, 1, 2 … questions; the question chosen by the search or drawn at random. */
export type Asked = { chosen: number[]; random: number[] };
export type Shortcut = { spent: number; before: string; after: string };
export type Task = { name: string; examples: Example[] };
export type Run = {
  note: string; params: number; minutes: number;
  /** states the evaluation opens per task */
  opened: number;
  /** states the evaluation opens at a time; the page always opens one. Older exports lack it and used 8. */
  width?: number;
  words: number; manifest: Manifest; ages: Age[]; arms: Record<string, ArmRun[]>; log: LogPoint[];
  shortcuts: Shortcut[]; tasks: Task[]; blind: Record<string, { solved: number; tasks: (0 | 1)[] }>;
  blind_eight?: Budgets;
  /** asking back: scores per run, and tasks where the shown run is wrong at first and right after a question */
  ask?: { opened: number; arms: Record<string, Asked[]>; blind: Asked; helps: number[] };
};
