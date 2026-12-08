import { describe, expect, it } from 'vitest';
import { createBag, createTiles, drawTiles, returnTiles } from './bag';
import { DEFAULT_CONFIG } from './config';
import type { Tile } from './types';

function countByKey(tiles: readonly Tile[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const tile of tiles) {
    const key = `${tile.color}-${tile.shape}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

describe('createTiles', () => {
  it('creates 108 tiles with the default config', () => {
    expect(createTiles(DEFAULT_CONFIG)).toHaveLength(108);
  });

  it('creates exactly 3 copies of each of the 36 combinations', () => {
    const counts = countByKey(createTiles(DEFAULT_CONFIG));
    expect(counts.size).toBe(36);
    for (const count of counts.values()) expect(count).toBe(3);
  });

  it('follows the configured numbers of colors, shapes and copies', () => {
    const tiles = createTiles({ ...DEFAULT_CONFIG, colors: 4, shapes: 5, copies: 2 });
    expect(tiles).toHaveLength(40);
    expect(Math.max(...tiles.map((t) => t.color))).toBe(3);
    expect(Math.max(...tiles.map((t) => t.shape))).toBe(4);
  });
});

describe('createBag', () => {
  it('contains the same tiles as createTiles, shuffled', () => {
    const { value: bag } = createBag(DEFAULT_CONFIG, 1);
    expect(countByKey(bag)).toEqual(countByKey(createTiles(DEFAULT_CONFIG)));
    expect(bag).not.toEqual(createTiles(DEFAULT_CONFIG));
  });

  it('gives the same bag for the same seed and another one for another seed', () => {
    expect(createBag(DEFAULT_CONFIG, 10)).toEqual(createBag(DEFAULT_CONFIG, 10));
    expect(createBag(DEFAULT_CONFIG, 10).value).not.toEqual(createBag(DEFAULT_CONFIG, 11).value);
  });
});

describe('drawTiles', () => {
  const bag = createTiles(DEFAULT_CONFIG);

  it('takes tiles from the top and leaves the rest', () => {
    const { drawn, bag: rest } = drawTiles(bag, 6);
    expect(drawn).toEqual(bag.slice(0, 6));
    expect(rest).toHaveLength(102);
  });

  it('draws fewer tiles when the bag is nearly empty', () => {
    const { drawn, bag: rest } = drawTiles(bag.slice(0, 2), 6);
    expect(drawn).toHaveLength(2);
    expect(rest).toHaveLength(0);
  });

  it('draws nothing for a count of zero or less', () => {
    expect(drawTiles(bag, 0).drawn).toHaveLength(0);
    expect(drawTiles(bag, -3).drawn).toHaveLength(0);
  });

  it('does not mutate the bag', () => {
    drawTiles(bag, 6);
    expect(bag).toHaveLength(108);
  });
});

describe('returnTiles', () => {
  it('keeps every tile and is deterministic', () => {
    const { value: bag } = createBag(DEFAULT_CONFIG, 3);
    const { drawn, bag: rest } = drawTiles(bag, 4);
    const result = returnTiles(rest, drawn, 8);
    expect(result.value).toHaveLength(108);
    expect(countByKey(result.value)).toEqual(countByKey(bag));
    expect(returnTiles(rest, drawn, 8)).toEqual(result);
  });
});
