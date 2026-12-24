import { type ChartView, type ChartLine, significant, radians } from './visual-models';

// Linear ticks use the familiar 1, 2, 5 series. Logarithmic ticks represent
// powers of ten, adding 2 and 5 when the plot covers less than one decade.
export function ticks(min: number, max: number, count: number, log = false) {
  const values: number[] = [];
  if (!(max > min) || !Number.isFinite(max - min)) return values;
  if (log) {
    if (!(min > 0)) return values;
    const lo = Math.ceil(Math.log10(min) - 1e-9),
      hi = Math.floor(Math.log10(max) + 1e-9);
    if (hi - lo < 1) {
      for (let exponent = lo - 1; exponent <= hi + 1; exponent++)
        for (const multiple of [1, 2, 5]) {
          const value = multiple * 10 ** exponent;
          if (value >= min && value <= max) values.push(value);
        }
    } else {
      const step = Math.ceil((hi - lo + 1) / count);
      for (let exponent = lo; exponent <= hi; exponent += step) values.push(10 ** exponent);
    }
    return values;
  }
  const target = (max - min) / count,
    unit = 10 ** Math.floor(Math.log10(target));
  const step = unit * ([1, 2, 5, 10].find((multiplier) => multiplier * unit >= target) ?? 10);
  const start = Math.ceil(min / step - 1e-9);
  // Bound the loop in case a very small step rounds back to the last value.
  for (let i = 0; i <= count + 1; i++) {
    const value = (start + i) * step;
    if (value > max + step * 1e-6) break;
    values.push(Math.abs(value) < step * 1e-6 ? 0 : value);
  }
  return values;
}

function tickText(value: number) {
  if (value !== 0 && (Math.abs(value) >= 1e4 || Math.abs(value) < 1e-3))
    return significant(value, 2).replace(/^1\.0 × /, '');
  return String(+value.toPrecision(4));
}

function extent(lines: ChartLine[], column: number, log = false) {
  // A time series can be larger than the engine's function argument limit.
  let min = Infinity,
    max = -Infinity;
  for (const { p } of lines)
    for (const point of p) {
      const value = point[column];
      if (!Number.isFinite(value) || (log && value <= 0)) continue;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  return [min, max];
}

const height = 330;
export function cartesianGeometry(view: ChartView, width: number) {
  const left = 74,
    right = width - 24,
    top = 34,
    bottom = height - 46;
  const lines = [...view.lines, ...(view.held ?? [])];
  let [y0, y1] = extent(lines, 1, view.logy);
  const [x0, xMax] = extent(lines, 0, view.logx);
  if (!Number.isFinite(x0) || !Number.isFinite(y0)) return null;
  const x1 = xMax === x0 ? x0 + 1 : xMax;
  if (view.logy) {
    y0 = Math.max(y0, y1 * 1e-10) * 0.8;
    y1 *= 1.4;
    if (y1 / y0 < 12) y0 = y1 / 12;
  } else {
    if (y0 >= 0 || view.zero) y0 = Math.min(y0, 0);
    y1 += (y1 - y0) * 0.06 || 1;
  }
  const sx = (x: number) =>
    left +
    (right - left) * (view.logx ? Math.log(x / x0) / Math.log(x1 / x0) : (x - x0) / (x1 - x0));
  const sy = (y: number) =>
    bottom -
    (bottom - top) *
      (view.logy ? Math.log(Math.max(y, 1e-300) / y0) / Math.log(y1 / y0) : (y - y0) / (y1 - y0));
  const valid = (x: number, y: number) =>
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    (!view.logx || x > 0) &&
    (!view.logy || y > 0) &&
    sy(y) <= bottom + 1;
  const position = (x: number, y: number) =>
    sx(x).toFixed(1) + ' ' + Math.min(bottom, Math.max(top, sy(y))).toFixed(1);

  function path(line: ChartLine) {
    let drawing = false,
      d = '';
    for (const [x, y] of line.pathSamples ?? line.p) {
      if (!valid(x, y)) {
        drawing = false;
        continue;
      }
      if (line.pointsOnly) {
        // Draw all measured markers as a single path, even for large files.
        d += 'M' + position(x, y) + 'm-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0';
        continue;
      }
      d += (drawing ? 'L' : 'M') + position(x, y);
      drawing = true;
    }
    return d;
  }
  function band(line: ChartLine) {
    const points = line.p.filter(
      ([x, y, error]) => error > 0 && valid(x, y) && (!view.logy || y > error),
    );
    if (points.length < 3) return '';
    const upper = points.map(([x, y, error]) => position(x, y + error));
    const lower = points.reverse().map(([x, y, error]) => position(x, y - error));
    return 'M' + upper.join('L') + 'L' + lower.join('L') + 'Z';
  }
  const marker =
    view.mark !== undefined && view.mark >= x0 && view.mark <= x1 ? sx(view.mark) : null;
  const xTicks = ticks(x0, x1, width < 420 ? 4 : 7, view.logx).map((value) => ({
    x: sx(value),
    label: tickText(value),
  }));
  const yTicks = ticks(y0, y1, 6, view.logy).map((value) => ({
    y: sy(value),
    label: tickText(value),
  }));

  function hover(pixel: number) {
    const points = view.lines[0].p;
    if (!points.length) return null;
    let index = 0,
      distance = Infinity;
    points.forEach(([x], i) => {
      const delta = Math.abs(sx(x) - pixel);
      if (delta < distance) {
        index = i;
        distance = delta;
      }
    });
    const x = points[index][0];
    const values = view.lines.map((line) => {
      const value = line.p[index]?.[1];
      return {
        label: line.n,
        color: line.c,
        value: significant(value, 4),
        y: valid(x, value) ? sy(value) : null,
      };
    });
    return { x: sx(x), label: view.x + ' · ' + significant(x, 4), values };
  }
  return {
    left,
    right,
    top,
    bottom,
    marker,
    xTicks,
    yTicks,
    hover,
    held: view.held?.map(path) ?? [],
    curves: view.lines.map((line) => ({ d: path(line), band: band(line), color: line.c })),
  };
}

export function polarGeometry(view: ChartView, width: number) {
  const lines = [...view.lines, ...(view.held ?? [])];
  const cx = width / 2,
    cy = height / 2,
    radius = Math.min(cy - 24, cx - 31);
  const [min, max] = extent(lines, 1, true);
  if (!Number.isFinite(min)) return null;
  const inner = Math.floor(Math.log10(Math.max(min, max * 1e-7)) - 0.2),
    outer = Math.ceil(Math.log10(max));
  const scale = (value: number) =>
    radius * Math.max(0, (Math.log10(Math.max(value, 1e-300)) - inner) / (outer - inner));
  const rings = Array.from({ length: outer - inner }, (_, index) => {
    const power = inner + 1 + index;
    return {
      r: scale(10 ** power),
      label: (outer - power) % Math.ceil((outer - inner) / 5) === 0 ? tickText(10 ** power) : '',
    };
  });
  const spokes = Array.from({ length: 12 }, (_, i) => {
    const angle = i * 30 * radians,
      dx = Math.cos(angle),
      dy = -Math.sin(angle);
    return {
      x: cx + radius * dx,
      y: cy + radius * dy,
      tx: cx + (radius + 16) * dx,
      ty: cy + (radius + 12) * dy + 4,
      label: i <= 6 && i % 2 === 0 ? i * 30 + '°' : '',
    };
  });
  function path(line: ChartLine) {
    const side = (sign: number) =>
      line.p.map(([angle, value]) => {
        const theta = angle * radians,
          r = scale(value);
        return (
          (cx + r * Math.cos(theta)).toFixed(1) + ' ' + (cy - sign * r * Math.sin(theta)).toFixed(1)
        );
      });
    return 'M' + side(1).join('L') + 'L' + side(-1).reverse().join('L') + 'Z';
  }
  return { cx, cy, rings, spokes, held: view.held?.map(path) ?? [], d: path(view.lines[0]) };
}
