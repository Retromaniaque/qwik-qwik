import type { Tile } from './types';

function tileKey(tile: Tile): string {
  return `${tile.color}-${tile.shape}`;
}

/** True when every tile can be taken from the hand (duplicates need as many copies). */
export function handHolds(hand: readonly Tile[], tiles: readonly Tile[]): boolean {
  const available = new Map<string, number>();
  for (const tile of hand) available.set(tileKey(tile), (available.get(tileKey(tile)) ?? 0) + 1);
  for (const tile of tiles) {
    const left = available.get(tileKey(tile)) ?? 0;
    if (left === 0) return false;
    available.set(tileKey(tile), left - 1);
  }
  return true;
}

/** The hand without the given tiles (one copy removed per tile). Assumes `handHolds` is true. */
export function removeFromHand(hand: readonly Tile[], tiles: readonly Tile[]): Tile[] {
  const result = [...hand];
  for (const tile of tiles) {
    const index = result.findIndex((t) => t.color === tile.color && t.shape === tile.shape);
    if (index !== -1) result.splice(index, 1);
  }
  return result;
}
