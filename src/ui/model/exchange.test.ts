import { describe, expect, it } from 'vitest';
import type { Tile } from '../../engine/types';
import { evaluateExchange, toggleIndex } from './exchange';

const t = (color: number, shape: number): Tile => ({ color, shape });

describe('evaluateExchange', () => {
  const hand = [t(0, 0), t(1, 1), t(2, 2)];

  it('has nothing to say about an empty selection', () => {
    expect(evaluateExchange(hand, 1, [])).toEqual({ status: 'empty' });
  });

  it('accepts an exchange the bag can cover', () => {
    expect(evaluateExchange(hand, 2, [t(0, 0), t(1, 1)])).toEqual({ status: 'valid' });
  });

  it('reports a bag that is too small', () => {
    expect(evaluateExchange(hand, 1, [t(0, 0), t(1, 1)])).toEqual({
      status: 'invalid',
      code: 'NOT_ENOUGH_IN_BAG',
    });
  });

  it('reports a tile that is not in the hand', () => {
    expect(evaluateExchange(hand, 1, [t(5, 5)])).toEqual({
      status: 'invalid',
      code: 'TILE_NOT_IN_HAND',
    });
  });

  it('does not change the hand it is given', () => {
    const before = JSON.stringify(hand);
    evaluateExchange(hand, 2, [t(0, 0)]);
    expect(JSON.stringify(hand)).toBe(before);
  });
});

describe('toggleIndex', () => {
  it('adds and removes an index, keeping the list sorted', () => {
    expect(toggleIndex([], 2)).toEqual([2]);
    expect(toggleIndex([2], 0)).toEqual([0, 2]);
    expect(toggleIndex([0, 2], 2)).toEqual([0]);
  });
});
