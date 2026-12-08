import { describe, expect, it } from 'vitest';
import { COLORS, TILE_BACKGROUND, colorOf } from './colors';
import { contrastRatio, minDistance, parseHex, simulate, toLab, type Vision } from './colorVision';
import { tileLabel } from './label';
import { SHAPES, shapeOf } from './shapes';

const palette = COLORS.map((c) => parseHex(c.hex));

describe('palette', () => {
  it('has 6 distinct valid colors', () => {
    expect(COLORS).toHaveLength(6);
    expect(new Set(COLORS.map((c) => c.hex)).size).toBe(6);
    expect(new Set(COLORS.map((c) => c.id)).size).toBe(6);
  });

  it('keeps colors easy to tell apart with normal vision', () => {
    expect(minDistance(palette, 'normal')).toBeGreaterThan(25);
  });

  it.each(['protanopia', 'deuteranopia', 'tritanopia'] as Vision[])(
    'keeps colors apart for %s',
    (vision) => {
      expect(minDistance(palette, vision)).toBeGreaterThan(15);
    },
  );

  it('stands out against the tile face (WCAG non-text contrast of 3:1)', () => {
    const background = parseHex(TILE_BACKGROUND);
    for (const color of palette) expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(3);
  });

  it('wraps indices around the palette', () => {
    expect(colorOf(6)).toBe(colorOf(0));
    expect(colorOf(-1)).toBe(colorOf(5));
  });
});

describe('color vision maths', () => {
  it('leaves normal vision and grays unchanged', () => {
    expect(simulate([10, 200, 30], 'normal')).toEqual([10, 200, 30]);
    for (const vision of ['protanopia', 'deuteranopia', 'tritanopia'] as Vision[]) {
      const [r, g, b] = simulate([128, 128, 128], vision);
      expect(Math.abs(r - 128) + Math.abs(g - 128) + Math.abs(b - 128)).toBeLessThan(3);
    }
  });

  it('measures black vs white as the full lightness range, with contrast 21', () => {
    expect(toLab([255, 255, 255])[0]).toBeCloseTo(100, 0);
    expect(toLab([0, 0, 0])[0]).toBeCloseTo(0, 0);
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0);
  });

  it('rejects malformed colors', () => {
    expect(() => parseHex('red')).toThrow();
  });
});

describe('shapes', () => {
  it('has 6 distinct shapes', () => {
    expect(SHAPES).toHaveLength(6);
    expect(new Set(SHAPES.map((s) => s.path)).size).toBe(6);
    expect(new Set(SHAPES.map((s) => s.id)).size).toBe(6);
  });

  it('keeps every coordinate inside the 100 x 100 box', () => {
    for (const shape of SHAPES) {
      const numbers = shape.path.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      expect(numbers.length).toBeGreaterThan(0);
      for (const n of numbers) {
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(100);
      }
    }
  });

  it('draws the star with 10 vertices', () => {
    const star = SHAPES.find((s) => s.id === 'star');
    expect(star?.path.match(/[ML]/g)).toHaveLength(10);
  });

  it('wraps indices around the set', () => {
    expect(shapeOf(6)).toBe(shapeOf(0));
    expect(shapeOf(-1)).toBe(shapeOf(5));
  });
});

describe('tileLabel', () => {
  it('names a tile by shape and color', () => {
    expect(tileLabel({ color: 2, shape: 4 })).toBe('étoile jaune');
    expect(tileLabel({ color: 0, shape: 0 })).toBe('cercle rouge');
  });
});
