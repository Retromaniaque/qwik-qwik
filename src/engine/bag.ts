import type { GameConfig } from './config';
import { shuffle, type Rolled } from './rng';
import type { Tile } from './types';

/** Every tile of the game, in a fixed order: each color/shape combination, `copies` times. */
export function createTiles(config: GameConfig): Tile[] {
  const tiles: Tile[] = [];
  for (let copy = 0; copy < config.copies; copy++) {
    for (let color = 0; color < config.colors; color++) {
      for (let shape = 0; shape < config.shapes; shape++) {
        tiles.push({ color, shape });
      }
    }
  }
  return tiles;
}

/** A freshly shuffled bag. */
export function createBag(config: GameConfig, rngState: number): Rolled<Tile[]> {
  return shuffle(createTiles(config), rngState);
}

export interface Draw {
  readonly drawn: readonly Tile[];
  readonly bag: readonly Tile[];
}

/** Draws up to `count` tiles from the top of the bag (fewer if the bag runs out). */
export function drawTiles(bag: readonly Tile[], count: number): Draw {
  const taken = Math.min(Math.max(count, 0), bag.length);
  return { drawn: bag.slice(0, taken), bag: bag.slice(taken) };
}

/** Puts tiles back into the bag and reshuffles it, so returned tiles cannot be predicted. */
export function returnTiles(
  bag: readonly Tile[],
  tiles: readonly Tile[],
  rngState: number,
): Rolled<Tile[]> {
  return shuffle([...bag, ...tiles], rngState);
}
