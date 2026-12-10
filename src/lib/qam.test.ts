import { describe, expect, it } from 'vitest';
import {
  averageEnergy,
  bitsPerSymbol,
  constellation,
  entropyBits,
  QAM_ORDERS,
  relativeSnrDb,
  shapingWeights,
  weightedEnergy,
} from './qam';

const bitDistance = (a: string, b: string) =>
  [...a].reduce((count, bit, index) => count + (bit === b[index] ? 0 : 1), 0);

describe('bitsPerSymbol', () => {
  it('is log2 M', () => {
    expect(QAM_ORDERS.map(bitsPerSymbol)).toEqual([2, 4, 6]);
  });

  it('rejects orders that are not square powers of 4', () => {
    expect(() => bitsPerSymbol(8)).toThrow(RangeError);
    expect(() => bitsPerSymbol(32)).toThrow(RangeError);
    expect(() => bitsPerSymbol(2)).toThrow(RangeError);
    expect(() => bitsPerSymbol(16.5)).toThrow(RangeError);
  });
});

describe('relativeSnrDb', () => {
  it('is 0 dB for QPSK, about +7.0 dB for 16-QAM and +13.2 dB for 64-QAM', () => {
    expect(relativeSnrDb(4)).toBe(0);
    expect(relativeSnrDb(16)).toBeCloseTo(6.99, 2);
    expect(relativeSnrDb(64)).toBeCloseTo(13.22, 2);
  });

  it('matches the average-energy ratio of the drawn grids', () => {
    for (const order of QAM_ORDERS) {
      expect(10 * Math.log10(averageEnergy(order) / averageEnergy(4))).toBeCloseTo(relativeSnrDb(order), 10);
    }
  });
});

describe('constellation', () => {
  it.each(QAM_ORDERS)('draws %i points, centred, with the textbook average energy', (order) => {
    const points = constellation(order);
    expect(points).toHaveLength(order);
    expect(points.reduce((sum, p) => sum + p.i, 0)).toBe(0);
    expect(points.reduce((sum, p) => sum + p.q, 0)).toBe(0);
    const energy = points.reduce((sum, p) => sum + p.i * p.i + p.q * p.q, 0) / order;
    expect(energy).toBeCloseTo(averageEnergy(order), 10);
  });

  it.each(QAM_ORDERS)('Gray-codes %i-QAM: unique labels, one bit between neighbours', (order) => {
    const points = constellation(order);
    expect(new Set(points.map((p) => p.bits)).size).toBe(order);
    for (const p of points) {
      expect(p.bits).toHaveLength(bitsPerSymbol(order));
      for (const n of points) {
        const adjacent = Math.abs(p.i - n.i) + Math.abs(p.q - n.q) === 2;
        if (adjacent) expect(bitDistance(p.bits, n.bits)).toBe(1);
      }
    }
  });
});

describe('shaping', () => {
  const points = constellation(64);

  it('is uniform at λ = 0, so the entropy is log2 M', () => {
    const weights = shapingWeights(points, 0);
    expect(weights.every((w) => Math.abs(w - 1 / 64) < 1e-12)).toBe(true);
    expect(entropyBits(weights)).toBeCloseTo(6, 10);
  });

  it('sends inner points more often, trading entropy for average power', () => {
    const weights = shapingWeights(points, 0.03);
    expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 12);
    const inner = points.findIndex((p) => p.i === 1 && p.q === 1);
    const corner = points.findIndex((p) => p.i === 7 && p.q === 7);
    expect(weights[inner]!).toBeGreaterThan(weights[corner]!);
    expect(entropyBits(weights)).toBeLessThan(6);
    expect(weightedEnergy(points, weights)).toBeLessThan(averageEnergy(64));
  });

  it('rejects a negative λ and mismatched probabilities', () => {
    expect(() => shapingWeights(points, -1)).toThrow(RangeError);
    expect(() => weightedEnergy(points, [1])).toThrow(RangeError);
  });
});
