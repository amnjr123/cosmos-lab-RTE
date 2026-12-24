import type { GrainTable, PointResult, Setup } from '../physics';
import type { Parameters } from '../setup/parameters';

/** Pass the snapshot used by the worker so formulas and results describe the same experiment. */
export interface EducationContext {
  S: Parameters;
  c: Setup;
  m: PointResult;
  grains: GrainTable | null;
  /** Source power in watts */
  P: number;
  sig(value: number, precision?: number): string;
  watts(value: number): string;
}
