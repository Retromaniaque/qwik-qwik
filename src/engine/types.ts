import type { GameConfig } from './config';

/** Color and shape are indices from 0 to (count - 1); the UI maps each index to a drawing. */
export type Color = number;
export type Shape = number;

export interface Tile {
  readonly color: Color;
  readonly shape: Shape;
}

/** Board coordinates, from 0 to (mapSize - 1) on both axes. */
export interface Coord {
  readonly x: number;
  readonly y: number;
}

export type PlayerId = string;

/**
 * Sparse board: only placed tiles are stored, indexed by a "x,y" key.
 * A plain object (not a Map) so that the whole state stays JSON-serializable.
 */
export type Board = Readonly<Record<string, Tile>>;

export function coordKey(coord: Coord): string {
  return `${coord.x},${coord.y}`;
}

export interface PlayerState {
  readonly id: PlayerId;
  readonly hand: readonly Tile[];
  readonly score: number;
  /** Cells of the tiles this player laid on their last turn; empty after an exchange. */
  readonly lastMove: readonly Coord[];
}

export type GamePhase = 'playing' | 'finished';

/** Whole game state: JSON-serializable and treated as immutable. */
export interface GameState {
  readonly config: GameConfig;
  readonly players: readonly PlayerState[];
  readonly board: Board;
  readonly bag: readonly Tile[];
  readonly currentPlayerIndex: number;
  readonly phase: GamePhase;
  /** Internal state of the seeded pseudo-random generator (no Math.random in the engine). */
  readonly rngState: number;
}

export interface PlacedTile {
  readonly coord: Coord;
  readonly tile: Tile;
}

/** Intentions a player can express. The host validates them with the engine. */
export type Action =
  | { readonly type: 'place'; readonly tiles: readonly PlacedTile[] }
  | { readonly type: 'exchange'; readonly tiles: readonly Tile[] };
