import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { initialRngState, nextFloat, nextInt, shuffle } from './rng';

describe('nextFloat', () => {
  it('is deterministic for a given state', () => {
    expect(nextFloat(42)).toEqual(nextFloat(42));
  });

  it('produces different sequences for different seeds', () => {
    const a = nextFloat(initialRngState(1)).value;
    const b = nextFloat(initialRngState(2)).value;
    expect(a).not.toBe(b);
  });

  it('always returns a value in [0, 1)', () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const { value } = nextFloat(seed);
        return value >= 0 && value < 1;
      }),
    );
  });

  it('is roughly uniform', () => {
    let state = initialRngState(123);
    const buckets = new Array<number>(10).fill(0);
    for (let i = 0; i < 10000; i++) {
      const roll = nextFloat(state);
      state = roll.rngState;
      const index = Math.floor(roll.value * 10);
      buckets[index] = (buckets[index] ?? 0) + 1;
    }
    for (const count of buckets) {
      expect(count).toBeGreaterThan(800);
      expect(count).toBeLessThan(1200);
    }
  });
});

describe('nextInt', () => {
  it('stays within [0, max)', () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 1, max: 1000 }), (seed, max) => {
        const { value } = nextInt(seed, max);
        return Number.isInteger(value) && value >= 0 && value < max;
      }),
    );
  });

  it('rejects an invalid bound', () => {
    expect(() => nextInt(1, 0)).toThrow(RangeError);
    expect(() => nextInt(1, 1.5)).toThrow(RangeError);
  });
});

describe('shuffle', () => {
  it('keeps exactly the same elements', () => {
    fc.assert(
      fc.property(fc.array(fc.integer()), fc.integer(), (items, seed) => {
        const { value } = shuffle(items, seed);
        return JSON.stringify([...value].sort()) === JSON.stringify([...items].sort());
      }),
    );
  });

  it('is deterministic for a given seed', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    expect(shuffle(items, 7)).toEqual(shuffle(items, 7));
  });

  it('does not mutate its input', () => {
    const items = [1, 2, 3, 4, 5];
    shuffle(items, 99);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });

  it('actually reorders a long list', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    expect(shuffle(items, 5).value).not.toEqual(items);
  });
});
