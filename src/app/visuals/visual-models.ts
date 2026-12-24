import type { Setup, PointResult, GrainTable } from '../physics';

export interface VisualContext {
  c: Setup;
  m: PointResult;
  P: number; // watts
  grains?: GrainTable | null;
}

// Keep the column keys compatible with the original cosmos-wb3 saved preferences.
export interface PlotSettings {
  v: string;
  x: string;
  y: string;
  log: boolean;
  tab: boolean;
}

export interface ChartLine {
  n: string; // label
  c: string; // color
  p: number[][]; // [x, y, optional confidence interval half-width]
  pointsOnly?: boolean;
  /** Smooth model trace between samples. Hover and export always use p. */
  pathSamples?: number[][];
}

export interface ChartView {
  x: string;
  y: string;
  lines: ChartLine[];
  zero?: boolean | number;
  cap?: string;
  logx?: boolean;
  logy?: boolean;
  polar?: boolean;
  mark?: number;
  held?: ChartLine[];
}

export const radians = Math.PI / 180;
export { sig as significant } from '../format';
