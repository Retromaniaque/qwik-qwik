import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, getTile, isInBounds, lineThrough, tileCount, withTiles } from './board';
import type { PlacedTile, Tile } from './types';

const t = (color: number, shape: number): Tile => ({ color, shape });
const at = (x: number, y: number, tile: Tile): PlacedTile => ({ coord: { x, y }, tile });

describe('withTiles / getTile', () => {
  it('adds tiles without mutating the original board', () => {
    const board = withTiles(EMPTY_BOARD, [at(3, 4, t(1, 2))]);
    expect(getTile(board, { x: 3, y: 4 })).toEqual(t(1, 2));
    expect(getTile(board, { x: 4, y: 3 })).toBeUndefined();
    expect(tileCount(EMPTY_BOARD)).toBe(0);
    expect(tileCount(board)).toBe(1);
  });

  it('keeps the board JSON-serializable', () => {
    const board = withTiles(EMPTY_BOARD, [at(1, 1, t(0, 0)), at(2, 1, t(0, 1))]);
    expect(JSON.parse(JSON.stringify(board))).toEqual(board);
  });
});

describe('isInBounds', () => {
  it('accepts the whole map and nothing around it', () => {
    expect(isInBounds(60, { x: 0, y: 0 })).toBe(true);
    expect(isInBounds(60, { x: 59, y: 59 })).toBe(true);
    expect(isInBounds(60, { x: 60, y: 0 })).toBe(false);
    expect(isInBounds(60, { x: 0, y: 60 })).toBe(false);
    expect(isInBounds(60, { x: -1, y: 10 })).toBe(false);
    expect(isInBounds(60, { x: 10, y: -1 })).toBe(false);
  });

  it('rejects non-integer coordinates', () => {
    expect(isInBounds(60, { x: 1.5, y: 2 })).toBe(false);
  });
});

describe('lineThrough', () => {
  const board = withTiles(EMPTY_BOARD, [
    at(5, 5, t(0, 0)),
    at(6, 5, t(0, 1)),
    at(7, 5, t(0, 2)),
    at(9, 5, t(0, 4)), // gap at x = 8
    at(6, 6, t(1, 1)),
  ]);

  it('returns the contiguous run in increasing order from any of its tiles', () => {
    const expected = [at(5, 5, t(0, 0)), at(6, 5, t(0, 1)), at(7, 5, t(0, 2))];
    expect(lineThrough(board, { x: 5, y: 5 }, 'horizontal')).toEqual(expected);
    expect(lineThrough(board, { x: 6, y: 5 }, 'horizontal')).toEqual(expected);
    expect(lineThrough(board, { x: 7, y: 5 }, 'horizontal')).toEqual(expected);
  });

  it('stops at gaps', () => {
    expect(lineThrough(board, { x: 9, y: 5 }, 'horizontal')).toEqual([at(9, 5, t(0, 4))]);
  });

  it('follows the requested direction only', () => {
    expect(lineThrough(board, { x: 6, y: 5 }, 'vertical')).toEqual([
      at(6, 5, t(0, 1)),
      at(6, 6, t(1, 1)),
    ]);
  });

  it('includes a hypothetical tile on an empty cell, joining both neighbors', () => {
    const line = lineThrough(board, { x: 8, y: 5 }, 'horizontal', t(0, 3));
    expect(line.map((p) => p.tile.shape)).toEqual([0, 1, 2, 3, 4]);
  });

  it('is empty on an empty cell without a hypothetical tile and no neighbor', () => {
    expect(lineThrough(board, { x: 20, y: 20 }, 'horizontal')).toEqual([]);
  });

  it('works at the edge of the map without wrapping around', () => {
    const edge = withTiles(EMPTY_BOARD, [at(0, 0, t(0, 0)), at(59, 0, t(0, 1))]);
    expect(lineThrough(edge, { x: 0, y: 0 }, 'horizontal')).toEqual([at(0, 0, t(0, 0))]);
    expect(lineThrough(edge, { x: 59, y: 0 }, 'horizontal')).toEqual([at(59, 0, t(0, 1))]);
  });
});
