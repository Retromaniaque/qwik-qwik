import { DEFAULT_CONFIG, totalTiles, validateConfig, type GameConfig } from '../../engine/config';
import type { ErrorCode } from '../../engine/result';

/** The settings the host can change in the lobby. The rest of the config keeps its defaults. */
export interface HostSettings {
  readonly copies: number;
  readonly handSize: number;
  readonly mapSize: number;
}

export const DEFAULT_SETTINGS: HostSettings = {
  copies: DEFAULT_CONFIG.copies,
  handSize: DEFAULT_CONFIG.handSize,
  mapSize: DEFAULT_CONFIG.mapSize,
};

/** Below this many map cells per tile, the lobby warns that the map may be too small. */
export const MIN_CELLS_PER_TILE = 4;

export type SettingsResult =
  | { readonly ok: true; readonly config: GameConfig }
  | { readonly ok: false; readonly code: ErrorCode };

export function configFromSettings(settings: HostSettings): GameConfig {
  return { ...DEFAULT_CONFIG, ...settings };
}

/** Builds the game config from the host settings, or returns the engine's error code. */
export function checkSettings(settings: HostSettings, playerCount: number): SettingsResult {
  const config = configFromSettings(settings);
  const checked = validateConfig(config, playerCount);
  return checked.ok ? { ok: true, config } : { ok: false, code: checked.error.code };
}

/** True when the map offers fewer than `MIN_CELLS_PER_TILE` cells per tile. Never blocks the start. */
export function isMapSmall(settings: HostSettings): boolean {
  const tiles = totalTiles(configFromSettings(settings));
  return settings.mapSize * settings.mapSize < MIN_CELLS_PER_TILE * tiles;
}

/** Total tiles in the game, and the minimum needed to deal a full hand to every player. */
export function tileSummary(
  settings: HostSettings,
  playerCount: number,
): { readonly total: number; readonly needed: number } {
  return {
    total: totalTiles(configFromSettings(settings)),
    needed: playerCount * settings.handSize,
  };
}
