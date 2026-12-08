import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { DEFAULT_CONFIG } from './config';
import { isCompleteLine, isValidLine, lineKind, maxLineLength } from './lines';
import type { Tile } from './types';

const t = (color: number, shape: number): Tile => ({ color, shape });

describe('lineKind / isValidLine', () => {
  it('accepts a single tile or no tile as a non-line', () => {
    expect(isValidLine([])).toBe(true);
    expect(isValidLine([t(0, 0)])).toBe(true);
    expect(lineKind([t(0, 0)])).toBeUndefined();
  });

  it('accepts same color with different shapes', () => {
    expect(lineKind([t(2, 0), t(2, 3)])).toBe('color');
    expect(isValidLine([t(2, 0), t(2, 3), t(2, 5)])).toBe(true);
  });

  it('accepts same shape with different colors', () => {
    expect(lineKind([t(0, 4), t(5, 4)])).toBe('shape');
    expect(isValidLine([t(0, 4), t(1, 4), t(5, 4)])).toBe(true);
  });

  it('rejects two identical tiles', () => {
    expect(isValidLine([t(1, 1), t(1, 1)])).toBe(false);
  });

  it('rejects a repeated shape in a same-color line', () => {
    expect(isValidLine([t(0, 1), t(0, 2), t(0, 1)])).toBe(false);
  });

  it('rejects a repeated color in a same-shape line', () => {
    expect(isValidLine([t(0, 1), t(2, 1), t(0, 1)])).toBe(false);
  });

  it('rejects tiles sharing neither color nor shape', () => {
    expect(isValidLine([t(0, 0), t(1, 1)])).toBe(false);
  });

  it('rejects a line mixing both kinds', () => {
    expect(isValidLine([t(0, 0), t(0, 1), t(1, 1)])).toBe(false);
  });

  it('does not depend on the order of the tiles', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            color: fc.integer({ min: 0, max: 5 }),
            shape: fc.integer({ min: 0, max: 5 }),
          }),
          {
            maxLength: 7,
          },
        ),
        (tiles) => isValidLine(tiles) === isValidLine([...tiles].reverse()),
      ),
    );
  });

  it('never accepts a valid line longer than 6 with 6 colors and 6 shapes', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            color: fc.integer({ min: 0, max: 5 }),
            shape: fc.integer({ min: 0, max: 5 }),
          }),
          {
            minLength: 7,
            maxLength: 12,
          },
        ),
        (tiles) => !isValidLine(tiles),
      ),
    );
  });
});

describe('maxLineLength / isCompleteLine', () => {
  it('is 6 for both kinds with the default config', () => {
    expect(maxLineLength('color', DEFAULT_CONFIG)).toBe(6);
    expect(maxLineLength('shape', DEFAULT_CONFIG)).toBe(6);
  });

  it('differs by kind when colors and shapes differ', () => {
    const config = { ...DEFAULT_CONFIG, colors: 4, shapes: 5 };
    expect(maxLineLength('color', config)).toBe(5);
    expect(maxLineLength('shape', config)).toBe(4);
  });

  it('detects a complete line of the default config', () => {
    const line = [0, 1, 2, 3, 4, 5].map((shape) => t(3, shape));
    expect(isCompleteLine(line, DEFAULT_CONFIG)).toBe(true);
    expect(isCompleteLine(line.slice(0, 5), DEFAULT_CONFIG)).toBe(false);
  });

  it('detects complete lines per kind in a 4 colors x 5 shapes game', () => {
    const config = { ...DEFAULT_CONFIG, colors: 4, shapes: 5 };
    const sameColor = [0, 1, 2, 3, 4].map((shape) => t(1, shape));
    const sameShape = [0, 1, 2, 3].map((color) => t(color, 2));
    expect(isCompleteLine(sameColor, config)).toBe(true);
    expect(isCompleteLine(sameShape, config)).toBe(true);
    expect(isCompleteLine(sameColor.slice(0, 4), config)).toBe(false);
    expect(isCompleteLine(sameShape.slice(0, 3), config)).toBe(false);
  });

  it('never calls an invalid line complete', () => {
    expect(
      isCompleteLine([t(0, 0), t(0, 0), t(0, 0), t(0, 0), t(0, 0), t(0, 0)], DEFAULT_CONFIG),
    ).toBe(false);
  });
});
