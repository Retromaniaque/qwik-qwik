/** Typed error codes. The UI translates them; the engine never produces user-facing text. */
export type ErrorCode =
  // Configuration
  | 'INVALID_TILE_SET'
  | 'COPIES_OUT_OF_RANGE'
  | 'HAND_SIZE_OUT_OF_RANGE'
  | 'MAP_SIZE_INVALID'
  | 'PLAYER_COUNT_OUT_OF_RANGE'
  | 'NOT_ENOUGH_TILES'
  | 'DUPLICATE_PLAYER'
  | 'UNKNOWN_PLAYER'
  // Actions
  | 'NOT_YOUR_TURN'
  | 'GAME_OVER'
  | 'EMPTY_ACTION'
  | 'TILE_NOT_IN_HAND'
  | 'NOT_ALIGNED'
  | 'NOT_CONTIGUOUS'
  | 'CELL_OCCUPIED'
  | 'OUT_OF_BOUNDS'
  | 'INVALID_LINE'
  | 'NOT_ENOUGH_IN_BAG';

export interface GameError {
  readonly code: ErrorCode;
}

export type Result<T, E = GameError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err(code: ErrorCode): Result<never, GameError> {
  return { ok: false, error: { code } };
}
