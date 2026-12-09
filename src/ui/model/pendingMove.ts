import { getTile, isInBounds, placedTiles, withTiles } from '../../engine/board';
import type { GameConfig } from '../../engine/config';
import { removeFromHand } from '../../engine/hand';
import { checkPlacement, isFirstMove, playableCells } from '../../engine/placement';
import type { ErrorCode } from '../../engine/result';
import { scoreMove } from '../../engine/scoring';
import { coordKey, type Board, type Coord, type PlacedTile, type Tile } from '../../engine/types';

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

function neighbors(coord: Coord): Coord[] {
  return [
    { x: coord.x - 1, y: coord.y },
    { x: coord.x + 1, y: coord.y },
    { x: coord.x, y: coord.y - 1 },
    { x: coord.x, y: coord.y + 1 },
  ];
}

/**
 * Cells where `tile` can be added to the current move and keep it valid. These are only hints
 * (the first tile of the game can go anywhere, see `firstMoveHint`).
 */
export function candidateCells(
  board: Board,
  config: GameConfig,
  hand: readonly Tile[],
  pending: PendingMove,
  tile: Tile,
): Coord[] {
  if (pending.length === 0) return isFirstMove(board) ? [] : playableCells(board, config, tile);

  const found = new Map<string, Coord>();
  for (const { coord } of placedTiles(withTiles(board, pending))) {
    for (const cell of neighbors(coord)) {
      if (isInBounds(config.mapSize, cell) && !getTile(board, cell))
        found.set(coordKey(cell), cell);
    }
  }
  return [...found.values()].filter(
    (cell) =>
      !pending.some((p) => sameCoord(p.coord, cell)) &&
      checkPlacement(board, config, hand, [...pending, { coord: cell, tile }]).ok,
  );
}

/** The middle cell of the map: shown as a suggestion for the first move, never enforced. */
export function firstMoveHint(config: GameConfig): Coord {
  return { x: config.mapSize / 2, y: config.mapSize / 2 };
}
