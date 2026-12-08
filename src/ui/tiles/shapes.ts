/**
 * Tile shapes, by index, as SVG path data in a 100 x 100 box.
 * They are drawn for this game; each one is filled and outlined in the tile color
 * with a round line join, which softens the corners.
 */

/** A regular star centered on (cx, cy), starting with a point at the top. */
function starPath(cx: number, cy: number, outer: number, inner: number, points: number): string {
  const vertices: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    vertices.push(
      `${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`,
    );
  }
  return `M ${vertices.join(' L ')} Z`;
}

export const SHAPES = [
  { id: 'circle', path: 'M 22 50 A 28 28 0 1 0 78 50 A 28 28 0 1 0 22 50 Z' },
  { id: 'square', path: 'M 25 25 L 75 25 L 75 75 L 25 75 Z' },
  { id: 'triangle', path: 'M 50 22 L 80 74 L 20 74 Z' },
  { id: 'diamond', path: 'M 50 16 L 80 50 L 50 84 L 20 50 Z' },
  { id: 'star', path: starPath(50, 53, 34, 15, 5) },
  {
    id: 'cross',
    path: 'M 40 20 L 60 20 L 60 40 L 80 40 L 80 60 L 60 60 L 60 80 L 40 80 L 40 60 L 20 60 L 20 40 L 40 40 Z',
  },
] as const;

export type ShapeId = (typeof SHAPES)[number]['id'];

/** The shape for an index; indices beyond the set wrap around. */
export function shapeOf(index: number): (typeof SHAPES)[number] {
  const size = SHAPES.length;
  return SHAPES[((index % size) + size) % size] as (typeof SHAPES)[number];
}
