import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, withTiles } from './board';
import { DEFAULT_CONFIG, type GameConfig } from './config';
import { checkPlacement, isFirstMove, playableCells } from './placement';
import type { Board, PlacedTile, Tile } from './types';

const t = (color: number, shape: number): Tile => ({ color, shape });
const at = (x: number, y: number, tile: Tile): PlacedTile => ({ coord: { x, y }, tile });
const cfg: GameConfig = DEFAULT_CONFIG;

function check(board: Board, hand: Tile[], placed: PlacedTile[], config: GameConfig = cfg) {
  const result = checkPlacement(board, config, hand, placed);
  return result.ok ? 'ok' : result.error.code;
}

// A horizontal red line at y = 10: shapes 0, 1, 2 at x = 10, 11, 12.
const redLine = withTiles(EMPTY_BOARD, [
  at(10, 10, t(0, 0)),
  at(11, 10, t(0, 1)),
  at(12, 10, t(0, 2)),
]);

describe('first move', () => {
  it('can be placed anywhere, not only at the center', () => {
    expect(check(EMPTY_BOARD, [t(0, 0)], [at(3, 40, t(0, 0))])).toBe('ok');
    expect(check(EMPTY_BOARD, [t(0, 0)], [at(30, 30, t(0, 0))])).toBe('ok');
  });

  it('accepts several aligned tiles forming a valid line', () => {
    const hand = [t(0, 0), t(0, 1), t(0, 2)];
    expect(
      check(EMPTY_BOARD, hand, [at(5, 5, hand[0]!), at(6, 5, hand[1]!), at(7, 5, hand[2]!)]),
    ).toBe('ok');
  });

  it('still rejects an invalid line', () => {
    const hand = [t(0, 0), t(1, 1)];
    expect(check(EMPTY_BOARD, hand, [at(5, 5, hand[0]!), at(6, 5, hand[1]!)])).toBe('INVALID_LINE');
  });

  it('is detected by isFirstMove', () => {
    expect(isFirstMove(EMPTY_BOARD)).toBe(true);
    expect(isFirstMove(redLine)).toBe(false);
  });
});

describe('basic checks', () => {
  it('rejects an empty move', () => {
    expect(check(redLine, [t(0, 3)], [])).toBe('EMPTY_ACTION');
  });

  it('rejects tiles that are not in the hand', () => {
    expect(check(redLine, [t(0, 4)], [at(13, 10, t(0, 3))])).toBe('TILE_NOT_IN_HAND');
  });

  it('needs as many copies in hand as tiles used', () => {
    const placed = [at(13, 10, t(0, 3)), at(13, 11, t(0, 3))];
    expect(check(redLine, [t(0, 3)], placed)).toBe('TILE_NOT_IN_HAND');
  });

  it('rejects cells outside the map', () => {
    const board = withTiles(EMPTY_BOARD, [at(59, 59, t(0, 0))]);
    expect(check(board, [t(0, 1)], [at(60, 59, t(0, 1))])).toBe('OUT_OF_BOUNDS');
    expect(check(board, [t(0, 1)], [at(59, -1, t(0, 1))])).toBe('OUT_OF_BOUNDS');
  });

  it('respects a smaller configured map', () => {
    const small = { ...cfg, mapSize: 16 };
    expect(check(EMPTY_BOARD, [t(0, 0)], [at(16, 0, t(0, 0))], small)).toBe('OUT_OF_BOUNDS');
    expect(check(EMPTY_BOARD, [t(0, 0)], [at(15, 15, t(0, 0))], small)).toBe('ok');
  });

  it('rejects an occupied cell, or two tiles on the same cell', () => {
    expect(check(redLine, [t(0, 3)], [at(10, 10, t(0, 3))])).toBe('CELL_OCCUPIED');
    const hand = [t(0, 3), t(0, 4)];
    expect(check(EMPTY_BOARD, hand, [at(5, 5, hand[0]!), at(5, 5, hand[1]!)])).toBe(
      'CELL_OCCUPIED',
    );
  });
});

describe('alignment and contiguity', () => {
  it('rejects tiles that are not on one row or column', () => {
    const hand = [t(0, 3), t(0, 4)];
    expect(check(redLine, hand, [at(13, 10, hand[0]!), at(14, 11, hand[1]!)])).toBe('NOT_ALIGNED');
  });

  it('rejects a gap between placed tiles', () => {
    const hand = [t(0, 3), t(0, 5)];
    expect(check(redLine, hand, [at(13, 10, hand[0]!), at(15, 10, hand[1]!)])).toBe(
      'NOT_CONTIGUOUS',
    );
  });

  it('accepts placed tiles separated only by existing tiles', () => {
    // Two tiles placed on both sides of an existing pair: the pair fills the middle.
    const board = withTiles(EMPTY_BOARD, [at(11, 10, t(0, 1)), at(12, 10, t(0, 2))]);
    expect(check(board, [t(0, 0), t(0, 3)], [at(10, 10, t(0, 0)), at(13, 10, t(0, 3))])).toBe('ok');
  });

  it('rejects a move that touches nothing', () => {
    expect(check(redLine, [t(0, 3)], [at(20, 20, t(0, 3))])).toBe('NOT_CONTIGUOUS');
  });

  it('rejects a diagonal contact', () => {
    expect(check(redLine, [t(0, 3)], [at(13, 11, t(0, 3))])).toBe('NOT_CONTIGUOUS');
  });

  it('accepts a tile touching the board from above', () => {
    expect(check(redLine, [t(1, 1)], [at(11, 9, t(1, 1))])).toBe('ok');
  });
});

describe('line validity', () => {
  it('accepts extending a line', () => {
    expect(check(redLine, [t(0, 3)], [at(13, 10, t(0, 3))])).toBe('ok');
    expect(check(redLine, [t(0, 5)], [at(9, 10, t(0, 5))])).toBe('ok');
  });

  it('rejects extending a line with a duplicate', () => {
    expect(check(redLine, [t(0, 1)], [at(13, 10, t(0, 1))])).toBe('INVALID_LINE');
  });

  it('rejects extending with the wrong color', () => {
    expect(check(redLine, [t(1, 3)], [at(13, 10, t(1, 3))])).toBe('INVALID_LINE');
  });

  it('rejects a move that breaks the crossing line', () => {
    // Above x = 11 there is a red 1; placing blue 1 above it ends a vertical shape-1 line: valid.
    // Placing blue 2 above it forms a vertical (red 1, blue 2) pair: invalid.
    expect(check(redLine, [t(1, 1)], [at(11, 9, t(1, 1))])).toBe('ok');
    expect(check(redLine, [t(1, 2)], [at(11, 9, t(1, 2))])).toBe('INVALID_LINE');
  });

  it('checks the crossing lines of every placed tile', () => {
    // Placing a row above redLine: each tile also forms a vertical pair with the tile below it.
    const hand = [t(1, 0), t(1, 1)];
    expect(check(redLine, hand, [at(10, 9, hand[0]!), at(11, 9, hand[1]!)])).toBe('ok');
    const bad = [t(1, 0), t(2, 2)];
    expect(check(redLine, bad, [at(10, 9, bad[0]!), at(11, 9, bad[1]!)])).toBe('INVALID_LINE');
  });

  it('joins two groups across a single empty cell', () => {
    const board = withTiles(EMPTY_BOARD, [at(5, 5, t(0, 0)), at(6, 5, t(0, 1)), at(8, 5, t(0, 3))]);
    expect(check(board, [t(0, 2)], [at(7, 5, t(0, 2))])).toBe('ok');
    expect(check(board, [t(0, 1)], [at(7, 5, t(0, 1))])).toBe('INVALID_LINE');
  });

  it('rejects a seventh tile in a line', () => {
    const six = withTiles(
      EMPTY_BOARD,
      [0, 1, 2, 3, 4, 5].map((s) => at(10 + s, 10, t(0, s))),
    );
    expect(check(six, [t(1, 0)], [at(16, 10, t(1, 0))])).toBe('INVALID_LINE');
  });

  it('returns the board after the move without touching the original', () => {
    const result = checkPlacement(redLine, cfg, [t(0, 3)], [at(13, 10, t(0, 3))]);
    expect(result.ok && Object.keys(result.value)).toHaveLength(4);
    expect(Object.keys(redLine)).toHaveLength(3);
  });
});

describe('playableCells', () => {
  it('returns nothing on an empty board (first move is free)', () => {
    expect(playableCells(EMPTY_BOARD, cfg, t(0, 0))).toEqual([]);
  });

  it('lists the cells where a tile can extend the line, and no other', () => {
    const cells = playableCells(redLine, cfg, t(0, 3)).map((c) => `${c.x},${c.y}`);
    // Extends the red line at both ends; sits above or below a red tile only if a vertical line allows it.
    expect(cells).toContain('13,10');
    expect(cells).toContain('9,10');
    // Red 3 above red 0 forms a red vertical pair with different shapes: valid.
    expect(cells).toContain('10,9');
    // Never an occupied cell.
    expect(cells).not.toContain('10,10');
  });

  it('excludes cells that would form an invalid line', () => {
    const cells = playableCells(redLine, cfg, t(1, 1)).map((c) => `${c.x},${c.y}`);
    // Blue 1 would join the red line horizontally: invalid.
    expect(cells).not.toContain('13,10');
    // Blue 1 above red 1 forms a vertical shape-1 line: valid.
    expect(cells).toContain('11,9');
  });

  it('stays inside the map', () => {
    const board = withTiles(EMPTY_BOARD, [at(0, 0, t(0, 0))]);
    for (const c of playableCells(board, cfg, t(0, 1))) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
    }
  });
});
