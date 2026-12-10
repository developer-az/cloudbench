/** Square QAM orders the exhibit draws. QPSK is 4-QAM. */
export const QAM_ORDERS = [4, 16, 64] as const;
export type QamOrder = (typeof QAM_ORDERS)[number];

export interface QamPoint {
  /** In-phase level, an odd integer: neighbours sit 2 apart. */
  i: number;
  /** Quadrature level, an odd integer. */
  q: number;
  /** Gray-coded label: in-phase bits, then quadrature bits. */
  bits: string;
}

function assertSquareOrder(order: number): number {
  if (!Number.isInteger(order) || order < 4) {
    throw new RangeError(`QAM order must be an integer of at least 4, got ${order}`);
  }
  const side = Math.round(Math.sqrt(order));
  const bitsPerAxis = Math.log2(side);
  if (side * side !== order || !Number.isInteger(bitsPerAxis)) {
    throw new RangeError(`Square QAM needs an order that is a power of 4, got ${order}`);
  }
  return side;
}

/** log2 M: the bits one symbol carries. */
export function bitsPerSymbol(order: number): number {
  assertSquareOrder(order);
  return Math.log2(order);
}

/** Mean of i² + q² over the grid with neighbour spacing 2: 2(M − 1) / 3. */
export function averageEnergy(order: number): number {
  assertSquareOrder(order);
  return (2 * (order - 1)) / 3;
}

/**
 * Extra SNR square M-QAM needs over QPSK to keep the same spacing between neighbouring points with the
 * same noise: average power grows by (M − 1) / 3, so 10·log10((M − 1) / 3) dB.
 */
export function relativeSnrDb(order: number): number {
  assertSquareOrder(order);
  return 10 * Math.log10((order - 1) / 3);
}

const gray = (index: number, width: number): string =>
  (index ^ (index >> 1)).toString(2).padStart(width, '0');

/** The full square grid, Gray-coded per axis so horizontal or vertical neighbours differ by one bit. */
export function constellation(order: number): QamPoint[] {
  const side = assertSquareOrder(order);
  const bitsPerAxis = Math.log2(side);
  const points: QamPoint[] = [];
  for (let row = 0; row < side; row += 1) {
    for (let col = 0; col < side; col += 1) {
      points.push({
        i: 2 * col - (side - 1),
        q: side - 1 - 2 * row,
        bits: `${gray(col, bitsPerAxis)}${gray(side - 1 - row, bitsPerAxis)}`,
      });
    }
  }
  return points;
}

/**
 * Maxwell-Boltzmann weights, P ∝ exp(−λ·|x|²): the textbook shape for probabilistic constellation
 * shaping. λ = 0 is uniform. Returns probabilities in the order of `points`.
 */
export function shapingWeights(points: readonly QamPoint[], lambda: number): number[] {
  if (points.length === 0) return [];
  if (!Number.isFinite(lambda) || lambda < 0) {
    throw new RangeError(`Shaping λ must be a finite number of at least 0, got ${lambda}`);
  }
  const raw = points.map((point) => Math.exp(-lambda * (point.i * point.i + point.q * point.q)));
  const total = raw.reduce((sum, value) => sum + value, 0);
  return raw.map((value) => value / total);
}

/** Shannon entropy in bits: the information an average symbol carries under these probabilities. */
export function entropyBits(probabilities: readonly number[]): number {
  return probabilities.reduce((sum, p) => (p > 0 ? sum - p * Math.log2(p) : sum), 0);
}

/** Mean of i² + q² under the given probabilities. */
export function weightedEnergy(points: readonly QamPoint[], probabilities: readonly number[]): number {
  if (points.length !== probabilities.length) {
    throw new RangeError('Each point needs exactly one probability');
  }
  return points.reduce(
    (sum, point, index) => sum + (probabilities[index] ?? 0) * (point.i * point.i + point.q * point.q),
    0,
  );
}
