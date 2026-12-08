import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  DEFAULT_SCALE,
  SCALE_LIMITS,
  boardToScreen,
  cellAt,
  clampViewport,
  initialViewport,
  moveCenter,
  panBy,
  pinch,
  screenToBoard,
  zoomAt,
  type Size,
  type Viewport,
} from './viewport';

const size: Size = { width: 800, height: 600 };
const mapSize = 60;
const view: Viewport = { cx: 30, cy: 30, scale: 50 };

describe('coordinates', () => {
  it('puts the view center in the middle of the screen', () => {
    expect(boardToScreen(view, size, { x: 30, y: 30 })).toEqual({ x: 400, y: 300 });
    expect(screenToBoard(view, size, { x: 400, y: 300 })).toEqual({ x: 30, y: 30 });
  });

  it('converts back and forth without loss', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -100, max: 900, noNaN: true }),
        fc.double({ min: -100, max: 700, noNaN: true }),
        (x, y) => {
          const back = boardToScreen(view, size, screenToBoard(view, size, { x, y }));
          expect(back.x).toBeCloseTo(x, 6);
          expect(back.y).toBeCloseTo(y, 6);
        },
      ),
    );
  });

  it('finds the cell under a point, including cells left of or above the origin', () => {
    expect(cellAt(view, size, { x: 400, y: 300 })).toEqual({ x: 30, y: 30 });
    expect(cellAt(view, size, { x: 399, y: 299 })).toEqual({ x: 29, y: 29 });
    const corner: Viewport = { cx: 0, cy: 0, scale: 50 };
    expect(cellAt(corner, size, { x: 399, y: 299 })).toEqual({ x: -1, y: -1 });
  });
});

describe('initialViewport', () => {
  it('starts on the middle of the map when nothing is placed', () => {
    expect(initialViewport([], 60)).toEqual({ cx: 30, cy: 30, scale: DEFAULT_SCALE });
  });

  it('starts on the middle of the placed tiles', () => {
    const start = initialViewport(
      [
        { x: 10, y: 20 },
        { x: 13, y: 21 },
      ],
      60,
    );
    // tiles span x 10..13 (4 cells) and y 20..21 (2 cells)
    expect(start.cx).toBe(12);
    expect(start.cy).toBe(21);
  });
});

describe('panBy', () => {
  it('makes the content follow the pointer', () => {
    const dragged = panBy(view, 100, 0, mapSize);
    // dragging right by 2 cells shows what is 2 cells further left
    expect(dragged.cx).toBe(28);
    expect(dragged.cy).toBe(30);
    // the tile that was at the center is now 100 px to the right
    expect(boardToScreen(dragged, size, { x: 30, y: 30 }).x).toBe(500);
  });

  it('never leaves the map', () => {
    expect(panBy(view, 1e6, 1e6, mapSize)).toMatchObject({ cx: 0, cy: 0 });
    expect(panBy(view, -1e6, -1e6, mapSize)).toMatchObject({ cx: 60, cy: 60 });
  });
});

describe('moveCenter', () => {
  it('moves by cells and stays within the map', () => {
    expect(moveCenter(view, 2, -3, mapSize)).toMatchObject({ cx: 32, cy: 27 });
    expect(moveCenter(view, 100, 100, mapSize)).toMatchObject({ cx: 60, cy: 60 });
  });
});

describe('zoomAt', () => {
  it('keeps the point under the cursor in place', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 800, noNaN: true }),
        fc.double({ min: 0, max: 600, noNaN: true }),
        fc.double({ min: 0.5, max: 2, noNaN: true }),
        (x, y, factor) => {
          const centered: Viewport = { cx: 30, cy: 30, scale: 60 };
          const zoomed = zoomAt(centered, size, { x, y }, factor, mapSize);
          const before = screenToBoard(centered, size, { x, y });
          const after = screenToBoard(zoomed, size, { x, y });
          expect(after.x).toBeCloseTo(before.x, 6);
          expect(after.y).toBeCloseTo(before.y, 6);
        },
      ),
    );
  });

  it('zooms in and out', () => {
    expect(zoomAt(view, size, { x: 400, y: 300 }, 2, mapSize).scale).toBe(100);
    expect(zoomAt(view, size, { x: 400, y: 300 }, 0.5, mapSize).scale).toBe(25);
  });

  it('respects the scale limits', () => {
    expect(zoomAt(view, size, { x: 0, y: 0 }, 1000, mapSize).scale).toBe(SCALE_LIMITS.max);
    expect(zoomAt(view, size, { x: 0, y: 0 }, 0.0001, mapSize).scale).toBe(SCALE_LIMITS.min);
  });
});

describe('pinch', () => {
  const left = { x: 300, y: 300 };
  const right = { x: 500, y: 300 };

  it('zooms in when the fingers move apart, around their middle', () => {
    const result = pinch(
      view,
      size,
      [left, right],
      [
        { x: 200, y: 300 },
        { x: 600, y: 300 },
      ],
      mapSize,
    );
    expect(result.scale).toBeCloseTo(100, 6);
    expect(result.cx).toBeCloseTo(30, 6);
  });

  it('zooms out when the fingers come together', () => {
    const result = pinch(
      view,
      size,
      [left, right],
      [
        { x: 350, y: 300 },
        { x: 450, y: 300 },
      ],
      mapSize,
    );
    expect(result.scale).toBeCloseTo(25, 6);
  });

  it('pans when both fingers move together', () => {
    const result = pinch(
      view,
      size,
      [left, right],
      [
        { x: 400, y: 300 },
        { x: 600, y: 300 },
      ],
      mapSize,
    );
    expect(result.scale).toBeCloseTo(50, 6);
    expect(result.cx).toBeCloseTo(28, 6);
  });

  it('ignores two fingers on the same spot', () => {
    const result = pinch(view, size, [left, left], [right, right], mapSize);
    expect(result.scale).toBe(50);
  });
});

describe('clampViewport', () => {
  it('limits scale and center', () => {
    expect(clampViewport({ cx: -5, cy: 99, scale: 1 }, 60)).toEqual({
      cx: 0,
      cy: 60,
      scale: SCALE_LIMITS.min,
    });
  });
});
