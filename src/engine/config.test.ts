import { describe, expect, it } from 'vitest';
import {
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  totalTiles,
  validateConfig,
  type GameConfig,
} from './config';

function withConfig(overrides: Partial<GameConfig>): GameConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}

function errorCode(config: GameConfig, players: number): string | undefined {
  const result = validateConfig(config, players);
  return result.ok ? undefined : result.error.code;
}

describe('DEFAULT_CONFIG', () => {
  it('has 108 tiles', () => {
    expect(totalTiles(DEFAULT_CONFIG)).toBe(108);
  });

  it('is valid for 2 to 8 players', () => {
    for (let players = 2; players <= 8; players++) {
      expect(validateConfig(DEFAULT_CONFIG, players).ok).toBe(true);
    }
  });
});

describe('validateConfig', () => {
  it('rejects invalid player counts', () => {
    expect(errorCode(DEFAULT_CONFIG, 1)).toBe('PLAYER_COUNT_OUT_OF_RANGE');
    expect(errorCode(DEFAULT_CONFIG, 9)).toBe('PLAYER_COUNT_OUT_OF_RANGE');
    expect(errorCode(DEFAULT_CONFIG, 2.5)).toBe('PLAYER_COUNT_OUT_OF_RANGE');
  });

  it('enforces the copies range', () => {
    expect(errorCode(withConfig({ copies: CONFIG_LIMITS.copies.min - 1 }), 2)).toBe(
      'COPIES_OUT_OF_RANGE',
    );
    expect(errorCode(withConfig({ copies: CONFIG_LIMITS.copies.max + 1 }), 2)).toBe(
      'COPIES_OUT_OF_RANGE',
    );
    expect(validateConfig(withConfig({ copies: CONFIG_LIMITS.copies.max }), 2).ok).toBe(true);
  });

  it('enforces the hand size range', () => {
    expect(errorCode(withConfig({ handSize: 3 }), 2)).toBe('HAND_SIZE_OUT_OF_RANGE');
    expect(errorCode(withConfig({ handSize: 9 }), 2)).toBe('HAND_SIZE_OUT_OF_RANGE');
  });

  it('accepts only even map sizes within range', () => {
    expect(validateConfig(withConfig({ mapSize: 16 }), 2).ok).toBe(true);
    expect(validateConfig(withConfig({ mapSize: 128 }), 2).ok).toBe(true);
    expect(errorCode(withConfig({ mapSize: 15 }), 2)).toBe('MAP_SIZE_INVALID');
    expect(errorCode(withConfig({ mapSize: 61 }), 2)).toBe('MAP_SIZE_INVALID');
    expect(errorCode(withConfig({ mapSize: 14 }), 2)).toBe('MAP_SIZE_INVALID');
    expect(errorCode(withConfig({ mapSize: 130 }), 2)).toBe('MAP_SIZE_INVALID');
  });

  it('rejects a tile set that cannot fill every hand', () => {
    // 36 tiles, 8 players x 6 tiles = 48 needed
    expect(errorCode(withConfig({ copies: 1 }), 8)).toBe('NOT_ENOUGH_TILES');
    // 36 tiles, 6 players x 6 tiles = 36 needed: exactly enough
    expect(validateConfig(withConfig({ copies: 1 }), 6).ok).toBe(true);
  });

  it('rejects an empty tile set', () => {
    expect(errorCode(withConfig({ colors: 0 }), 2)).toBe('INVALID_TILE_SET');
    expect(errorCode(withConfig({ shapes: 1.5 }), 2)).toBe('INVALID_TILE_SET');
  });
});
