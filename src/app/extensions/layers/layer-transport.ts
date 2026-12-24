/** A homogeneous, nonrefracting layer. The order is from the source to the exit. */
export interface Layer {
  tau: number; // β times physical thickness
  omega: number; // probability of scattering at an interaction
  g: number; // mean cosine of the scattering angle
}

export const MAX_LAYERS = 8;
export const MAX_COLLISIONS = 2048;
export const MAX_HISTORIES = 50000;
export const MAX_LAYER_DEPTH = 1000;
export const MAX_ASYMMETRY = 0.999;

export interface LayerRequest {
  layers: Layer[];
  histories: number;
  seed: number;
}

export interface Fraction {
  value: number;
  low: number;
  high: number;
  count: number;
}

export interface LayerResult {
  histories: number;
  transmitted: Fraction;
  reflected: Fraction;
  absorbed: Fraction;
  absorbedByLayer: number[];
  unresolved: number;
  direct: number;
  multiple: number;
  directExpected: number;
}

export type LayerReply = LayerResult | { error: string };

function validate({ layers, histories, seed }: LayerRequest) {
  if (layers.length < 1 || layers.length > MAX_LAYERS)
    throw new Error('Choose between 1 and 8 layers.');
  if (!Number.isInteger(histories) || histories < 1 || histories > MAX_HISTORIES)
    throw new Error('Choose between 1 and 50,000 photons.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error('The seed must be an unsigned 32-bit integer.');
  for (const { tau, omega, g } of layers) {
    if (!Number.isFinite(tau) || tau < 0 || tau > MAX_LAYER_DEPTH)
      throw new Error('Check each optical depth.');
    if (!Number.isFinite(omega) || omega < 0 || omega > 1)
      throw new Error('Check each scattering albedo.');
    if (!Number.isFinite(g) || Math.abs(g) > MAX_ASYMMETRY)
      throw new Error('Check each asymmetry factor.');
  }
}

// Deterministic Mulberry32 stream. Half-bin offsets keep both logarithm endpoints open.
function uniformGenerator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let v = state;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return (((v ^ (v >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
}

const clipCosine = (mu: number) => Math.max(-1, Math.min(1, mu));

/** Henyey–Greenstein inverse CDF. Expanding the numerator removes division by g at g=0. */
export function sampleHgCosine(g: number, u: number) {
  const t = 2 * u - 1;
  const g2 = g * g;
  return clipCosine((t * (1 + g2) + 0.5 * g * (3 - g2 + t * t * (1 + g2))) / (1 + g * t) ** 2);
}

/** Rotate about the incoming direction. Axial symmetry lets us retain only its z projection. */
function scatter(mu: number, g: number, random: () => number) {
  const c = sampleHgCosine(g, random());
  const sinProduct = Math.sqrt((1 - mu * mu) * (1 - c * c));
  return clipCosine(mu * c + sinProduct * Math.cos(2 * Math.PI * random()));
}

/** Marginal Wilson 95% score interval for one category of an analog photon history. */
function interval(count: number, total: number) {
  const z = 1.959963984540054;
  const p = count / total;
  const denominator = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denominator;
  const halfWidth = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / denominator;
  return {
    low: count === 0 ? 0 : center - halfWidth,
    high: count === total ? 1 : center + halfWidth,
  };
}

/**
 * Trace unit-weight photons in normal optical depth t(z) = ∫ β(z) dz.
 * Along a straight flight, Δt = μ s where s is an exponential optical free path.
 * This remains exact across interfaces because the direction stays unchanged there.
 * Transparent gaps add no optical distance. There are no lateral boundaries.
 */
export function simulateLayers(request: LayerRequest): LayerResult {
  validate(request);
  const { layers, histories, seed } = request;
  const random = uniformGenerator(seed);
  let totalDepth = 0;
  const edges = layers.map((layer) => (totalDepth += layer.tau));
  const absorbedByLayer = layers.map(() => 0);
  let transmitted = 0,
    reflected = 0,
    direct = 0,
    multiple = 0,
    unresolved = 0;

  photon: for (let i = 0; i < histories; i++) {
    let position = 0;
    let mu = 1;
    for (let collisions = 0; ; collisions++) {
      position -= mu * Math.log(random());
      if (position >= totalDepth) {
        transmitted++;
        if (collisions === 0) direct++;
        if (collisions >= 2) multiple++;
        continue photon;
      }
      if (position < 0) {
        reflected++;
        continue photon;
      }
      if (collisions === MAX_COLLISIONS) {
        unresolved++;
        continue photon;
      }
      let index = 0;
      while (position >= edges[index]) index++;
      const layer = layers[index];
      if (random() >= layer.omega) {
        absorbedByLayer[index]++;
        continue photon;
      }
      mu = scatter(mu, layer.g, random);
    }
  }

  const absorbed = absorbedByLayer.reduce((total, x) => total + x, 0);
  if (transmitted + reflected + absorbed + unresolved !== histories)
    throw new Error('Energy check failed. The photon counts do not balance.');

  // Include all unresolved paths in each upper bound. Never relabel them as absorbed.
  function fraction(count: number): Fraction {
    return {
      value: count / histories,
      count,
      low: interval(count, histories).low,
      high: interval(count + unresolved, histories).high,
    };
  }
  return {
    histories,
    transmitted: fraction(transmitted),
    reflected: fraction(reflected),
    absorbed: fraction(absorbed),
    absorbedByLayer,
    unresolved,
    direct,
    multiple,
    directExpected: Math.exp(-totalDepth),
  };
}
