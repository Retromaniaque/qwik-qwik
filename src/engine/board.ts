import { coordKey, type Board, type Coord, type PlacedTile, type Tile } from './types';

export type Direction = 'horizontal' | 'vertical';

export const EMPTY_BOARD: Board = {};

export function getTile(board: Board, coord: Coord): Tile | undefined {
  return board[coordKey(coord)];
}

export function isInBounds(mapSize: number, coord: Coord): boolean {
  return (
    Number.isInteger(coord.x) &&
    Number.isInteger(coord.y) &&
    coord.x >= 0 &&
    coord.y >= 0 &&
    coord.x < mapSize &&
    coord.y < mapSize
  );
}

/** Returns a new board with the tiles added. The input board is left untouched. */
export function withTiles(board: Board, placed: readonly PlacedTile[]): Board {
  const next: Record<string, Tile> = { ...board };
  for (const { coord, tile } of placed) next[coordKey(coord)] = tile;
  return next;
}

export function tileCount(board: Board): number {
  return Object.keys(board).length;
}

/** Every tile of the board with its coordinates (no particular order). */
export function placedTiles(board: Board): PlacedTile[] {
  return Object.entries(board).map(([key, tile]) => {
    const [x, y] = key.split(',').map(Number) as [number, number];
    return { coord: { x, y }, tile };
  });
}

function step(coord: Coord, direction: Direction, delta: number): Coord {
  return direction === 'horizontal'
    ? { x: coord.x + delta, y: coord.y }
    : { x: coord.x, y: coord.y + delta };
}

/**
 * The contiguous run of tiles through `coord` in a direction, in increasing coordinate order.
 * The cell itself counts as part of the run, whether or not it holds a tile on this board:
 * this lets callers ask "what line would a tile placed here form?".
 */
export function lineThrough(
  board: Board,
  coord: Coord,
  direction: Direction,
  tileAtCoord?: Tile,
): PlacedTile[] {
  const before: PlacedTile[] = [];
  for (let cursor = step(coord, direction, -1); ; cursor = step(cursor, direction, -1)) {
    const tile = getTile(board, cursor);
    if (!tile) break;
    before.unshift({ coord: cursor, tile });
  }

  const own = tileAtCoord ?? getTile(board, coord);
  const middle: PlacedTile[] = own ? [{ coord, tile: own }] : [];

  const after: PlacedTile[] = [];
  for (let cursor = step(coord, direction, 1); ; cursor = step(cursor, direction, 1)) {
    const tile = getTile(board, cursor);
    if (!tile) break;
    after.push({ coord: cursor, tile });
  }

  return [...before, ...middle, ...after];
}
