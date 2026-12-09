import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, withTiles } from '../../engine/board';
import { DEFAULT_CONFIG } from '../../engine/config';
import type { PlacedTile, Tile } from '../../engine/types';
import {
  evaluatePending,
  firstMoveHint,
  remainingHand,
  withPendingTile,
  withoutPendingAt,
} from './pendingMove';

const t = (color: number, shape: number): Tile => ({ color, shape });
const at = (x: number, y: number, tile: Tile): PlacedTile => ({ coord: { x, y }, tile });
const cfg = DEFAULT_CONFIG;

// A horizontal red line at y = 10: shapes 0, 1, 2 at x = 10, 11, 12.
const redLine = withTiles(EMPTY_BOARD, [
  at(10, 10, t(0, 0)),
  at(11, 10, t(0, 1)),
  at(12, 10, t(0, 2)),
]);

describe('pending tiles', () => {
  it('adds a tile and refuses a second one on the same cell', () => {
    const one = withPendingTile([], t(0, 0), { x: 3, y: 4 });
    expect(one).toEqual([at(3, 4, t(0, 0))]);
    expect(withPendingTile(one, t(1, 1), { x: 3, y: 4 })).toBe(one);
  });

  it('takes a tile back from its cell', () => {
    const pending = [at(3, 4, t(0, 0)), at(4, 4, t(0, 1))];
    expect(withoutPendingAt(pending, { x: 3, y: 4 })).toEqual([at(4, 4, t(0, 1))]);
    expect(withoutPendingAt(pending, { x: 9, y: 9 })).toEqual(pending);
  });

  it('computes the hand left once tiles are laid down, copy by copy', () => {
    const hand = [t(0, 0), t(0, 0), t(1, 1)];
    expect(remainingHand(hand, [at(1, 1, t(0, 0))])).toEqual([t(0, 0), t(1, 1)]);
    expect(remainingHand(hand, [])).toEqual(hand);
  });
});

describe('evaluatePending', () => {
  it('has nothing to say about an empty move', () => {
    expect(evaluatePending(EMPTY_BOARD, cfg, [t(0, 0)], [])).toEqual({ status: 'empty' });
  });

  it('gives the points of a valid first move', () => {
    const result = evaluatePending(EMPTY_BOARD, cfg, [t(0, 0)], [at(30, 30, t(0, 0))]);
    expect(result).toMatchObject({ status: 'valid', points: 1 });
  });

  it('scores a valid extension', () => {
    const result = evaluatePending(redLine, cfg, [t(0, 3)], [at(13, 10, t(0, 3))]);
    expect(result).toMatchObject({ status: 'valid', points: 4 });
  });

  it('reports the engine error code for an invalid move', () => {
    expect(evaluatePending(redLine, cfg, [t(1, 3)], [at(13, 10, t(1, 3))])).toEqual({
      status: 'invalid',
      code: 'INVALID_LINE',
    });
    expect(evaluatePending(redLine, cfg, [t(0, 3)], [at(20, 20, t(0, 3))])).toEqual({
      status: 'invalid',
      code: 'NOT_CONTIGUOUS',
    });
  });

  it('is invalid while a gap is still open, valid once it is filled', () => {
    const hand = [t(0, 3), t(0, 5), t(0, 4)];
    const gap = [at(13, 10, t(0, 3)), at(15, 10, t(0, 5))];
    expect(evaluatePending(redLine, cfg, hand, gap)).toMatchObject({ status: 'invalid' });
    expect(evaluatePending(redLine, cfg, hand, [...gap, at(14, 10, t(0, 4))])).toMatchObject({
      status: 'valid',
      points: 12, // a line of 6 (a Qwirkle): 6 tiles + 6 bonus
    });
  });
});

describe('firstMoveHint', () => {
  it('points at the middle of the map', () => {
    expect(firstMoveHint(cfg)).toEqual({ x: 30, y: 30 });
    expect(firstMoveHint({ ...cfg, mapSize: 16 })).toEqual({ x: 8, y: 8 });
  });
});
