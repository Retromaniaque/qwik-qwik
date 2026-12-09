import type { GameConfig } from '../../engine/config';
import { removeFromHand } from '../../engine/hand';
import { checkPlacement } from '../../engine/placement';
import type { ErrorCode } from '../../engine/result';
import { scoreMove } from '../../engine/scoring';
import type { Board, Coord, PlacedTile, Tile } from '../../engine/types';

/**
 * The move a player is building: tiles taken from the hand and laid on the board, not yet
 * confirmed. These helpers hold no rules of their own: validity and score come from the engine.
 */
export type PendingMove = readonly PlacedTile[];

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Adds a tile on a cell. Does nothing if a pending tile is already there. */
export function withPendingTile(pending: PendingMove, tile: Tile, coord: Coord): PendingMove {
  if (pending.some((p) => sameCoord(p.coord, coord))) return pending;
  return [...pending, { coord, tile }];
}

/** Takes the pending tile on a cell back. */
export function withoutPendingAt(pending: PendingMove, coord: Coord): PendingMove {
  return pending.filter((p) => !sameCoord(p.coord, coord));
}

/** The hand minus the tiles already laid on the board. */
export function remainingHand(hand: readonly Tile[], pending: PendingMove): Tile[] {
  return removeFromHand(
    hand,
    pending.map((p) => p.tile),
  );
}

export type Evaluation =
  | { readonly status: 'empty' }
  | { readonly status: 'valid'; readonly points: number; readonly board: Board }
  | { readonly status: 'invalid'; readonly code: ErrorCode };

/** Live preview: is the move valid as it stands, and how many points would it bring? */
export function evaluatePending(
  board: Board,
  config: GameConfig,
  hand: readonly Tile[],
  pending: PendingMove,
): Evaluation {
  if (pending.length === 0) return { status: 'empty' };
  const checked = checkPlacement(board, config, hand, pending);
  if (!checked.ok) return { status: 'invalid', code: checked.error.code };
  return {
    status: 'valid',
    points: scoreMove(checked.value, pending, config),
    board: checked.value,
  };
}

/** The middle cell of the map: shown as a suggestion for the first move, never enforced. */
export function firstMoveHint(config: GameConfig): Coord {
  return { x: config.mapSize / 2, y: config.mapSize / 2 };
}
