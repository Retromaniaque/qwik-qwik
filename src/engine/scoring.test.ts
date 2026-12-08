import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, withTiles } from './board';
import { DEFAULT_CONFIG } from './config';
import { scoreMove } from './scoring';
import type { PlacedTile, Tile } from './types';

const t = (color: number, shape: number): Tile => ({ color, shape });
const at = (x: number, y: number, tile: Tile): PlacedTile => ({ coord: { x, y }, tile });

/** Plays `placed` on top of `existing` and scores the move. */
function score(existing: PlacedTile[], placed: PlacedTile[], config = DEFAULT_CONFIG): number {
  const after = withTiles(withTiles(EMPTY_BOARD, existing), placed);
  return scoreMove(after, placed, config);
}

const redRow = (from: number, to: number, y = 10): PlacedTile[] =>
  Array.from({ length: to - from + 1 }, (_, i) => at(10 + i, y, t(0, from + i)));

describe('first move', () => {
  it('scores 1 for a single first tile', () => {
    expect(score([], [at(30, 30, t(2, 3))])).toBe(1);
  });

  it('scores the length of the line for several tiles', () => {
    expect(score([], redRow(0, 2))).toBe(3);
  });

  it('scores a Qwirkle on the first move', () => {
    expect(score([], redRow(0, 5))).toBe(12);
  });
});

describe('simple moves', () => {
  it('scores one point per tile of the extended line, existing tiles included', () => {
    expect(score(redRow(0, 2), [at(13, 10, t(0, 3))])).toBe(4);
  });

  it('counts a tile belonging to two lines in both', () => {
    const existing = [
      at(10, 10, t(0, 0)),
      at(11, 10, t(0, 1)),
      at(12, 11, t(1, 2)),
      at(12, 12, t(2, 2)),
    ];
    // horizontal red 0,1,2 = 3 and vertical shape-2 line of 3 tiles = 3
    expect(score(existing, [at(12, 10, t(0, 2))])).toBe(6);
  });

  it('counts the main line once plus each perpendicular line', () => {
    const existing = [at(10, 10, t(0, 0)), at(11, 11, t(1, 1))];
    const placed = [at(11, 10, t(0, 1)), at(12, 10, t(0, 2))];
    // main line of 3 + vertical pair (red 1 above blue 1) of 2
    expect(score(existing, placed)).toBe(5);
  });

  it('does not depend on the order of the placed tiles', () => {
    const existing = [at(10, 10, t(0, 0)), at(11, 11, t(1, 1))];
    const placed = [at(11, 10, t(0, 1)), at(12, 10, t(0, 2))];
    expect(score(existing, [...placed].reverse())).toBe(score(existing, placed));
  });

  it('ignores untouched lines, even complete ones', () => {
    const existing = redRow(0, 5);
    // blue 0 below red 0 only forms a vertical pair: 2 points, no Qwirkle bonus
    expect(score(existing, [at(10, 11, t(1, 0))])).toBe(2);
  });
});

describe('Qwirkle bonus', () => {
  it('adds 6 points for completing a line of 6', () => {
    expect(score(redRow(0, 4), [at(15, 10, t(0, 5))])).toBe(12);
  });

  it('adds one bonus per completed line', () => {
    const row = redRow(0, 4); // x 10..14, y 10: red shapes 0..4
    const column = [1, 2, 3, 4, 5].map((color, i) => at(15, 11 + i, t(color, 5)));
    expect(score([...row, ...column], [at(15, 10, t(0, 5))])).toBe(24);
  });

  it('follows the configured bonus', () => {
    const config = { ...DEFAULT_CONFIG, qwirkleBonus: 10 };
    expect(score(redRow(0, 4), [at(15, 10, t(0, 5))], config)).toBe(16);
  });

  it('uses the general line length with other numbers of colors and shapes', () => {
    const config = { ...DEFAULT_CONFIG, colors: 4, shapes: 5 };
    // a same-color line is complete at 5 tiles
    expect(score(redRow(0, 3), [at(14, 10, t(0, 4))], config)).toBe(5 + 6);
    // a same-shape line is complete at 4 tiles
    const column = [0, 1, 2].map((color, i) => at(10, 10 + i, t(color, 2)));
    expect(score(column, [at(10, 13, t(3, 2))], config)).toBe(4 + 6);
  });

  it('gives no bonus for a line that is not yet complete', () => {
    expect(score(redRow(0, 3), [at(14, 10, t(0, 4))])).toBe(5);
  });
});
