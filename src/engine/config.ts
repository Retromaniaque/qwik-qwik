import { err, ok, type Result, type GameError } from './result';

export interface GameConfig {
  readonly colors: number;
  readonly shapes: number;
  /** Copies of each color/shape combination. */
  readonly copies: number;
  readonly handSize: number;
  /** Side of the square map. Always even. */
  readonly mapSize: number;
  readonly qwirkleBonus: number;
  /** Bonus for the player who plays their last tile once the bag is empty. */
  readonly lastTileBonus: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  colors: 6,
  shapes: 6,
  copies: 3,
  handSize: 6,
  mapSize: 60,
  qwirkleBonus: 6,
  lastTileBonus: 6,
};

/** Ranges offered to the host (see "Réglages de l'hôte" in CLAUDE.md). */
export const CONFIG_LIMITS = {
  copies: { min: 1, max: 6 },
  handSize: { min: 4, max: 8 },
  mapSize: { min: 16, max: 128 },
  players: { min: 2, max: 8 },
} as const;

export function totalTiles(config: GameConfig): number {
  return config.colors * config.shapes * config.copies;
}

function isInteger(value: number): boolean {
  return Number.isInteger(value);
}

function inRange(value: number, range: { min: number; max: number }): boolean {
  return isInteger(value) && value >= range.min && value <= range.max;
}

/** Checks a configuration for a given number of players. Returns the first problem found. */
export function validateConfig(
  config: GameConfig,
  playerCount: number,
): Result<GameConfig, GameError> {
  if (
    !isInteger(config.colors) ||
    config.colors < 1 ||
    !isInteger(config.shapes) ||
    config.shapes < 1
  ) {
    return err('INVALID_TILE_SET');
  }
  if (!inRange(config.copies, CONFIG_LIMITS.copies)) return err('COPIES_OUT_OF_RANGE');
  if (!inRange(config.handSize, CONFIG_LIMITS.handSize)) return err('HAND_SIZE_OUT_OF_RANGE');
  if (!inRange(config.mapSize, CONFIG_LIMITS.mapSize) || config.mapSize % 2 !== 0) {
    return err('MAP_SIZE_INVALID');
  }
  if (!inRange(playerCount, CONFIG_LIMITS.players)) return err('PLAYER_COUNT_OUT_OF_RANGE');
  if (totalTiles(config) < playerCount * config.handSize) return err('NOT_ENOUGH_TILES');
  return ok(config);
}
