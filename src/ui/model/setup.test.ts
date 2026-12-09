import { describe, expect, it } from 'vitest';
import { resizeNames, validateNames } from './setup';

describe('validateNames', () => {
  it('accepts distinct names and trims them', () => {
    expect(validateNames([' Ann ', 'Bob'])).toEqual({ ok: true, names: ['Ann', 'Bob'] });
  });

  it('rejects an empty or blank name', () => {
    expect(validateNames(['Ann', ''])).toEqual({ ok: false, error: 'EMPTY_NAME' });
    expect(validateNames(['Ann', '   '])).toEqual({ ok: false, error: 'EMPTY_NAME' });
  });

  it('rejects repeated names, whatever the case or the spaces around', () => {
    expect(validateNames(['Ann', 'Ann'])).toEqual({ ok: false, error: 'DUPLICATE_NAME' });
    expect(validateNames(['Ann', ' ann '])).toEqual({ ok: false, error: 'DUPLICATE_NAME' });
  });
});

describe('resizeNames', () => {
  const defaultName = (n: number): string => `Joueur ${n}`;

  it('adds default names for new players and keeps typed ones', () => {
    expect(resizeNames(['Ann', 'Bob'], 4, defaultName)).toEqual([
      'Ann',
      'Bob',
      'Joueur 3',
      'Joueur 4',
    ]);
  });

  it('drops the last players when the count shrinks', () => {
    expect(resizeNames(['Ann', 'Bob', 'Cy'], 2, defaultName)).toEqual(['Ann', 'Bob']);
  });

  it('builds the initial list from nothing', () => {
    expect(resizeNames([], 2, defaultName)).toEqual(['Joueur 1', 'Joueur 2']);
  });
});
