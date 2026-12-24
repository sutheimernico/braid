/** Shape of public/data/run.json, written by scripts/export_web.py. */
import type { Manifest } from '../engine/model';
import type { Example } from '../engine/solve';

export type Age = {
  file: string; bytes: number; it: number; compute: number; seconds: number;
  pass1: number; solved: number;
  /** per task: number of the attempt that solved it, 0 when unsolved */
  tries: number[];
  answers: (string | null)[];
  inventions: string[];
};
export type CurvePoint = { it: number; compute: number; seconds: number; pass1: number; solved: number };
export type LogPoint = {
  it: number; compute: number; known: number; known_len: number; programs_run: number;
  invalid: number | null; trivial: number | null; new_invented: number | null; new_hindsight: number | null;
  rate: number | null; any: number | null; loss: number | null;
};
export type ArmRun = { seed: number; curve: CurvePoint[]; log: LogPoint[] };
export type Task = { name: string; examples: Example[] };
export type DreamRound = { best: number; prog: string; runs: number };
export type DreamRow = {
  task: string; seed: number; learn: boolean; right: boolean; samples: number;
  prog: string | null; rounds: DreamRound[];
};
export type Dreams = { ckpt: string; failed: number; rows: DreamRow[] };
export type Run = {
  note: string; params: number; k: number; seed: number; manifest: Manifest;
  ages: Age[]; arms: Record<string, ArmRun[]>; log: LogPoint[]; tasks: Task[];
  baselines: {
    budget: number;
    brute: { task: string; prog: number[] | null; tried: number; right: boolean }[];
    blind: Record<string, number>;
  };
  dreams: Dreams | null;
};
