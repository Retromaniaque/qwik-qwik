import { describe, expect, it } from 'vitest';
import { COLORS } from '../tiles/colors';
import { lastMoveMarks, PLAYER_COLORS, playerColor } from './playerColors';

const players = (ids: string[]) =>
  ids.map((id) => ({ id, score: 0, handCount: 6, lastMove: [] as { x: number; y: number }[] }));

describe('playerColor', () => {
  it('gives each of 8 players a different color, none of them a tile color', () => {
    expect(new Set(PLAYER_COLORS).size).toBe(8);
    const tileColors = COLORS.map((color) => color.hex.toLowerCase());
    for (const color of PLAYER_COLORS) expect(tileColors).not.toContain(color.toLowerCase());
  });

  it('follows the order of the players outside network mode', () => {
    const list = players(['Ana', 'Bob']);
    expect(playerColor(list, 'Ana', false)).toBe(PLAYER_COLORS[0]);
    expect(playerColor(list, 'Bob', false)).toBe(PLAYER_COLORS[1]);
  });

  it('follows the seat number in network mode, even after a player left', () => {
    const list = players(['p1', 'p3']);
    expect(playerColor(list, 'p3', true)).toBe(PLAYER_COLORS[2]);
    expect(playerColor(list, 'p1', true)).toBe(PLAYER_COLORS[0]);
  });
});

describe('lastMoveMarks', () => {
  it('colors the cells of each player with their own color', () => {
    const list = players(['a', 'b']);
    list[0] = { ...list[0]!, lastMove: [{ x: 1, y: 1 }] };
    list[1] = {
      ...list[1]!,
      lastMove: [
        { x: 2, y: 1 },
        { x: 3, y: 1 },
      ],
    };
    const marks = lastMoveMarks(list, (id) => (id === 'a' ? 'red' : 'blue'));
    expect(marks).toEqual([
      { coord: { x: 1, y: 1 }, color: 'red' },
      { coord: { x: 2, y: 1 }, color: 'blue' },
      { coord: { x: 3, y: 1 }, color: 'blue' },
    ]);
  });
});
