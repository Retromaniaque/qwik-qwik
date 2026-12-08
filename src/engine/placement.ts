import { getTile, isInBounds, lineThrough, tileCount, withTiles, type Direction } from './board';
import type { GameConfig } from './config';
import { isValidLine } from './lines';
import { err, ok, type GameError, type Result } from './result';
import { coordKey, type Board, type Coord, type PlacedTile, type Tile } from './types';

const DIRECTIONS: readonly Direction[] = ['horizontal', 'vertical'];

export function isFirstMove(board: Board): boolean {
  return tileCount(board) === 0;
}

function tileKey(tile: Tile): string {
  return `${tile.color}-${tile.shape}`;
}

/** True when every tile can be taken from the hand (duplicates need as many copies). */
function handHolds(hand: readonly Tile[], tiles: readonly Tile[]): boolean {
  const available = new Map<string, number>();
  for (const tile of hand) available.set(tileKey(tile), (available.get(tileKey(tile)) ?? 0) + 1);
  for (const tile of tiles) {
    const left = available.get(tileKey(tile)) ?? 0;
    if (left === 0) return false;
    available.set(tileKey(tile), left - 1);
  }
  return true;
}

function neighbors(coord: Coord): Coord[] {
  return [
    { x: coord.x - 1, y: coord.y },
    { x: coord.x + 1, y: coord.y },
    { x: coord.x, y: coord.y - 1 },
    { x: coord.x, y: coord.y + 1 },
  ];
}

/** Direction shared by all coordinates, or undefined if they are not on one row or column. */
function sharedDirection(coords: readonly Coord[]): Direction | undefined | 'none' {
  const first = coords[0];
  if (!first) return 'none';
  if (coords.every((c) => c.y === first.y)) return 'horizontal';
  if (coords.every((c) => c.x === first.x)) return 'vertical';
  return undefined;
}

/** True when no empty cell separates the placed tiles (existing tiles can fill the gaps). */
function hasNoGap(board: Board, coords: readonly Coord[], direction: Direction): boolean {
  const placedKeys = new Set(coords.map(coordKey));
  const axis = (c: Coord): number => (direction === 'horizontal' ? c.x : c.y);
  const values = coords.map(axis);
  const from = Math.min(...values);
  const to = Math.max(...values);
  const fixed = coords[0] as Coord;
  for (let i = from; i <= to; i++) {
    const cell: Coord = direction === 'horizontal' ? { x: i, y: fixed.y } : { x: fixed.x, y: i };
    if (!placedKeys.has(coordKey(cell)) && !getTile(board, cell)) return false;
  }
  return true;
}

/**
 * Checks a move made of one or more tiles placed in one turn.
 * On success returns the board as it will be after the move.
 *
 * Rules: the tiles come from the hand, fit in the map on free cells, share one row or column
 * without gaps, touch the existing tiles (except for the very first move, which can go
 * anywhere), and every line they form or extend, in both directions, is valid.
 */
export function checkPlacement(
  board: Board,
  config: GameConfig,
  hand: readonly Tile[],
  placed: readonly PlacedTile[],
): Result<Board, GameError> {
  if (placed.length === 0) return err('EMPTY_ACTION');
  if (
    !handHolds(
      hand,
      placed.map((p) => p.tile),
    )
  )
    return err('TILE_NOT_IN_HAND');

  const coords = placed.map((p) => p.coord);
  if (!coords.every((c) => isInBounds(config.mapSize, c))) return err('OUT_OF_BOUNDS');

  const keys = new Set(coords.map(coordKey));
  if (keys.size !== coords.length || coords.some((c) => getTile(board, c))) {
    return err('CELL_OCCUPIED');
  }

  const direction = sharedDirection(coords);
  if (direction === undefined || direction === 'none') return err('NOT_ALIGNED');
  if (!hasNoGap(board, coords, direction)) return err('NOT_CONTIGUOUS');

  if (!isFirstMove(board)) {
    const touchesBoard = coords.some((c) => neighbors(c).some((n) => getTile(board, n)));
    if (!touchesBoard) return err('NOT_CONTIGUOUS');
  }

  const next = withTiles(board, placed);
  for (const { coord } of placed) {
    for (const lineDirection of DIRECTIONS) {
      const line = lineThrough(next, coord, lineDirection).map((p) => p.tile);
      if (!isValidLine(line)) return err('INVALID_LINE');
    }
  }
  return ok(next);
}

/**
 * Empty cells where `tile` could be placed as a single-tile move, next to existing tiles.
 * On an empty board this returns an empty list: the first move can go anywhere
 * (see `isFirstMove`), and listing the whole map would be wasteful.
 */
export function playableCells(board: Board, config: GameConfig, tile: Tile): Coord[] {
  const candidates = new Map<string, Coord>();
  for (const key of Object.keys(board)) {
    const [x, y] = key.split(',').map(Number);
    if (x === undefined || y === undefined) continue;
    for (const n of neighbors({ x, y })) {
      if (isInBounds(config.mapSize, n) && !getTile(board, n)) candidates.set(coordKey(n), n);
    }
  }
  return [...candidates.values()].filter(
    (coord) => checkPlacement(board, config, [tile], [{ coord, tile }]).ok,
  );
}
