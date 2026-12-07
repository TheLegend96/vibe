import { describe, expect, it } from 'vitest';
import { buildEqualPowerCurve } from './crossfadeMath';

describe('buildEqualPowerCurve', () => {
  it('computes equal-power fade-out and fade-in bounds cleanly', () => {
    const outCurve = buildEqualPowerCurve('out', 16);
    const inCurve = buildEqualPowerCurve('in', 16);

    expect(outCurve[0]).toBeCloseTo(1, 4);
    expect(outCurve[outCurve.length - 1]).toBeCloseTo(0, 4);
    expect(inCurve[0]).toBeCloseTo(0, 4);
    expect(inCurve[inCurve.length - 1]).toBeCloseTo(1, 4);

    const mid = 7;
    const sumSq = outCurve[mid] ** 2 + inCurve[mid] ** 2;
    expect(sumSq).toBeCloseTo(1, 4);
  });
});
