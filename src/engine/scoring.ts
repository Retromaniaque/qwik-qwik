import { lineThrough, type Direction } from './board';
import type { GameConfig } from './config';
import { isCompleteLine } from './lines';
import type { Board, PlacedTile } from './types';

const DIRECTIONS: readonly Direction[] = ['horizontal', 'vertical'];

/**
 * Score of a move, computed on the board as it is after the move.
 *
 * Every line (two tiles or more) touched by at least one placed tile scores one point per tile,
 * including tiles that were already there. A placed tile that belongs to two lines counts in both.
 * Each line completed this turn also earns the Qwirkle bonus.
 * A tile that forms no line at all (only possible for the very first tile of the game) scores 1.
 */
export function scoreMove(
  boardAfter: Board,
  placed: readonly PlacedTile[],
  config: GameConfig,
): number {
  // A line touched by several placed tiles must only be counted once: key it by direction + start.
  const seen = new Set<string>();
  let score = 0;

  for (const { coord } of placed) {
    for (const direction of DIRECTIONS) {
      const line = lineThrough(boardAfter, coord, direction);
      const start = line[0];
      if (!start || line.length < 2) continue;

      const key = `${direction}:${start.coord.x},${start.coord.y}`;
      if (seen.has(key)) continue;
      seen.add(key);

      score += line.length;
      if (
        isCompleteLine(
          line.map((p) => p.tile),
          config,
        )
      )
        score += config.qwirkleBonus;
    }
  }

  return score === 0 ? 1 : score;
}
