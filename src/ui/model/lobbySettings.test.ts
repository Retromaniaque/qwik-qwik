import { describe, expect, it } from 'vitest';
import {
  checkSettings,
  DEFAULT_SETTINGS,
  isMapSmall,
  tileSummary,
  type HostSettings,
} from './lobbySettings';

function withSettings(overrides: Partial<HostSettings>): HostSettings {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

describe('checkSettings', () => {
  it('accepts the default settings and builds a full config', () => {
    const result = checkSettings(DEFAULT_SETTINGS, 2);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.colors).toBe(6);
      expect(result.config.copies).toBe(3);
      expect(result.config.mapSize).toBe(60);
    }
  });

  it('refuses a game without enough tiles for every hand', () => {
    // 36 tiles, 8 players x 6 tiles = 48 needed.
    expect(checkSettings(withSettings({ copies: 1 }), 8)).toEqual({
      ok: false,
      code: 'NOT_ENOUGH_TILES',
    });
  });

  it('accepts exactly enough tiles', () => {
    // 36 tiles, 6 players x 6 tiles = 36 needed.
    expect(checkSettings(withSettings({ copies: 1 }), 6).ok).toBe(true);
  });

  it('refuses one tile too few', () => {
    // 36 tiles, 7 players x 6 tiles = 42 needed.
    expect(checkSettings(withSettings({ copies: 1 }), 7).ok).toBe(false);
  });

  it('forwards the engine codes for out-of-range values', () => {
    expect(checkSettings(withSettings({ copies: 7 }), 2)).toEqual({
      ok: false,
      code: 'COPIES_OUT_OF_RANGE',
    });
    expect(checkSettings(withSettings({ handSize: 3 }), 2)).toEqual({
      ok: false,
      code: 'HAND_SIZE_OUT_OF_RANGE',
    });
    expect(checkSettings(withSettings({ mapSize: 61 }), 2)).toEqual({
      ok: false,
      code: 'MAP_SIZE_INVALID',
    });
    expect(checkSettings(withSettings({ copies: Number.NaN }), 2)).toEqual({
      ok: false,
      code: 'COPIES_OUT_OF_RANGE',
    });
  });
});

describe('isMapSmall', () => {
  it('does not warn with the default settings', () => {
    expect(isMapSmall(DEFAULT_SETTINGS)).toBe(false);
  });

  it('warns when there are fewer than 4 cells per tile', () => {
    // 108 tiles: 16 x 16 = 256 cells < 432.
    expect(isMapSmall(withSettings({ mapSize: 16 }))).toBe(true);
  });

  it('does not warn at exactly 4 cells per tile', () => {
    // 4 copies: 144 tiles, 576 cells needed. 24 x 24 = 576 is the exact limit.
    expect(isMapSmall(withSettings({ copies: 4, mapSize: 24 }))).toBe(false);
    expect(isMapSmall(withSettings({ copies: 4, mapSize: 22 }))).toBe(true);
  });
});

describe('tileSummary', () => {
  it('gives the total and the number of tiles needed for the hands', () => {
    expect(tileSummary(DEFAULT_SETTINGS, 4)).toEqual({ total: 108, needed: 24 });
  });
});
