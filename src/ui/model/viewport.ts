import type { Coord } from '../../engine/types';

/**
 * Which part of the board is on screen, and the maths to move around it.
 * Board units are cells: cell (x, y) covers [x, x + 1) x [y, y + 1).
 * Pure functions, so that panning and zooming are testable without a browser.
 */

export interface Viewport {
  /** Board point shown at the center of the screen, in cells. */
  readonly cx: number;
  readonly cy: number;
  /** Pixels per cell. */
  readonly scale: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export const SCALE_LIMITS = { min: 8, max: 140 } as const;
export const DEFAULT_SCALE = 56;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keeps the scale within limits and the center within the map. */
export function clampViewport(view: Viewport, mapSize: number): Viewport {
  return {
    cx: clamp(view.cx, 0, mapSize),
    cy: clamp(view.cy, 0, mapSize),
    scale: clamp(view.scale, SCALE_LIMITS.min, SCALE_LIMITS.max),
  };
}

/** Starts on the middle of the placed tiles, or on the middle of the map when it is empty. */
export function initialViewport(tiles: readonly Coord[], mapSize: number): Viewport {
  if (tiles.length === 0) return { cx: mapSize / 2, cy: mapSize / 2, scale: DEFAULT_SCALE };
  const xs = tiles.map((t) => t.x);
  const ys = tiles.map((t) => t.y);
  return clampViewport(
    {
      cx: (Math.min(...xs) + Math.max(...xs) + 1) / 2,
      cy: (Math.min(...ys) + Math.max(...ys) + 1) / 2,
      scale: DEFAULT_SCALE,
    },
    mapSize,
  );
}

export function screenToBoard(view: Viewport, size: Size, point: Point): Point {
  return {
    x: view.cx + (point.x - size.width / 2) / view.scale,
    y: view.cy + (point.y - size.height / 2) / view.scale,
  };
}

export function boardToScreen(view: Viewport, size: Size, point: Point): Point {
  return {
    x: (point.x - view.cx) * view.scale + size.width / 2,
    y: (point.y - view.cy) * view.scale + size.height / 2,
  };
}

/** The cell under a screen point (may be outside the map: callers check bounds). */
export function cellAt(view: Viewport, size: Size, point: Point): Coord {
  const board = screenToBoard(view, size, point);
  return { x: Math.floor(board.x), y: Math.floor(board.y) };
}

/** Moves the view by a number of cells. */
export function moveCenter(
  view: Viewport,
  dxCells: number,
  dyCells: number,
  mapSize: number,
): Viewport {
  return clampViewport({ ...view, cx: view.cx + dxCells, cy: view.cy + dyCells }, mapSize);
}

/** Drags the board by a number of screen pixels: the content follows the pointer. */
export function panBy(
  view: Viewport,
  dxPixels: number,
  dyPixels: number,
  mapSize: number,
): Viewport {
  return moveCenter(view, -dxPixels / view.scale, -dyPixels / view.scale, mapSize);
}

/** Zooms by a factor while the board point under `anchor` stays under it. */
export function zoomAt(
  view: Viewport,
  size: Size,
  anchor: Point,
  factor: number,
  mapSize: number,
): Viewport {
  const scale = clamp(view.scale * factor, SCALE_LIMITS.min, SCALE_LIMITS.max);
  const under = screenToBoard(view, size, anchor);
  return clampViewport(
    {
      cx: under.x - (anchor.x - size.width / 2) / scale,
      cy: under.y - (anchor.y - size.height / 2) / scale,
      scale,
    },
    mapSize,
  );
}

export type PointerPair = readonly [Point, Point];

function middle(pair: PointerPair): Point {
  return { x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 };
}

function gap(pair: PointerPair): number {
  return Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
}

/**
 * Two-finger gesture: the content follows the middle of the fingers and is scaled
 * by how much they moved apart or together.
 */
export function pinch(
  view: Viewport,
  size: Size,
  previous: PointerPair,
  next: PointerPair,
  mapSize: number,
): Viewport {
  const before = gap(previous);
  const factor = before > 0 ? gap(next) / before : 1;
  const from = middle(previous);
  const to = middle(next);
  const zoomed = zoomAt(view, size, from, factor, mapSize);
  return panBy(zoomed, to.x - from.x, to.y - from.y, mapSize);
}
