import type { GameConfig } from './config';
import type { Tile } from './types';

/**
 * 'color': same color, all shapes different.
 * 'shape': same shape, all colors different.
 */
export type LineKind = 'color' | 'shape';

function allDistinct(values: readonly number[]): boolean {
  return new Set(values).size === values.length;
}

/**
 * Kind of a line of at least two tiles, or `undefined` if the tiles do not form a valid line
 * (or if there are fewer than two of them). Two identical tiles never form a valid line.
 */
export function lineKind(tiles: readonly Tile[]): LineKind | undefined {
  if (tiles.length < 2) return undefined;
  const colors = tiles.map((t) => t.color);
  const shapes = tiles.map((t) => t.shape);
  if (new Set(colors).size === 1 && allDistinct(shapes)) return 'color';
  if (new Set(shapes).size === 1 && allDistinct(colors)) return 'shape';
  return undefined;
}

/** A single tile (or nothing) is not a line, so it is always acceptable. */
export function isValidLine(tiles: readonly Tile[]): boolean {
  return tiles.length < 2 || lineKind(tiles) !== undefined;
}

/**
 * Length of the longest valid line that can be formed with these tiles (0 for no tile).
 * With tiles but no valid pair, a single tile is the longest "line": 1.
 */
export function longestLine(tiles: readonly Tile[]): number {
  if (tiles.length === 0) return 0;
  const shapesByColor = new Map<number, Set<number>>();
  const colorsByShape = new Map<number, Set<number>>();
  for (const { color, shape } of tiles) {
    shapesByColor.set(color, (shapesByColor.get(color) ?? new Set<number>()).add(shape));
    colorsByShape.set(shape, (colorsByShape.get(shape) ?? new Set<number>()).add(color));
  }
  const sizes = [...shapesByColor.values(), ...colorsByShape.values()].map((s) => s.size);
  return Math.max(1, ...sizes);
}

/**
 * Length of a complete line: a same-color line holds one tile per shape,
 * a same-shape line holds one tile per color.
 */
export function maxLineLength(kind: LineKind, config: GameConfig): number {
  return kind === 'color' ? config.shapes : config.colors;
}

/** True when the line is valid and cannot be extended any further (a "Qwirkle"). */
export function isCompleteLine(tiles: readonly Tile[], config: GameConfig): boolean {
  const kind = lineKind(tiles);
  return kind !== undefined && tiles.length === maxLineLength(kind, config);
}
