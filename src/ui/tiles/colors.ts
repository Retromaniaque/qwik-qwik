/**
 * Tile colors, by index (the engine only knows indices 0..5).
 * Based on the Okabe-Ito color-blind-safe palette; checked against simulated
 * color blindness in colors.test.ts. Shapes carry the same information, so a tile never
 * relies on color alone.
 */
export const COLORS = [
  { id: 'red', hex: '#D55E00' },
  { id: 'orange', hex: '#E69F00' },
  { id: 'yellow', hex: '#F0E442' },
  { id: 'green', hex: '#009E73' },
  { id: 'blue', hex: '#0072B2' },
  { id: 'pink', hex: '#CC79A7' },
] as const;

export type ColorId = (typeof COLORS)[number]['id'];

/** Dark face of a tile: all the palette colors stand out against it. */
export const TILE_BACKGROUND = '#1b1f2a';

/** The color for an index; indices beyond the palette wrap around. */
export function colorOf(index: number): (typeof COLORS)[number] {
  const size = COLORS.length;
  return COLORS[((index % size) + size) % size] as (typeof COLORS)[number];
}
