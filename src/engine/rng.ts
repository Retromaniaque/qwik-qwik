/**
 * Seeded pseudo-random generator (mulberry32), written as pure functions:
 * the whole generator state is one 32-bit integer stored in the game state.
 * Same seed + same calls = same results, which makes games replayable.
 */

export interface Rolled<T> {
  readonly value: T;
  readonly rngState: number;
}

/** Turns any integer seed into an initial generator state. */
export function initialRngState(seed: number): number {
  return seed | 0;
}

/** Returns a float in [0, 1) and the next generator state. */
export function nextFloat(rngState: number): Rolled<number> {
  const state = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, rngState: state };
}

/** Returns an integer in [0, maxExclusive) and the next generator state. */
export function nextInt(rngState: number, maxExclusive: number): Rolled<number> {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1) {
    throw new RangeError('maxExclusive must be a positive integer');
  }
  const { value, rngState: next } = nextFloat(rngState);
  return { value: Math.floor(value * maxExclusive), rngState: next };
}

/** Fisher-Yates shuffle. Returns a new array; the input is left untouched. */
export function shuffle<T>(items: readonly T[], rngState: number): Rolled<T[]> {
  const result = [...items];
  let state = rngState;
  for (let i = result.length - 1; i > 0; i--) {
    const roll = nextInt(state, i + 1);
    state = roll.rngState;
    const a = result[i] as T;
    result[i] = result[roll.value] as T;
    result[roll.value] = a;
  }
  return { value: result, rngState: state };
}
