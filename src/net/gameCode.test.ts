import { describe, expect, it } from 'vitest';
import {
  CODE_LENGTH,
  codeFromHash,
  generateCode,
  inviteLink,
  normalizeCode,
  peerIdFromCode,
} from './gameCode';

describe('generateCode', () => {
  it('makes codes of the right length that are valid for normalizeCode', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateCode(Math.random);
      expect(code).toHaveLength(CODE_LENGTH);
      expect(normalizeCode(code)).toBe(code);
    }
  });

  it('copes with the extremes of the random generator', () => {
    expect(normalizeCode(generateCode(() => 0))).toBeDefined();
    expect(normalizeCode(generateCode(() => 0.9999999))).toBeDefined();
    expect(normalizeCode(generateCode(() => 1))).toBeDefined();
  });

  it('is deterministic for a given generator', () => {
    expect(generateCode(() => 0.5)).toBe(generateCode(() => 0.5));
  });
});

describe('normalizeCode', () => {
  it('accepts lower case and surrounding spaces', () => {
    expect(normalizeCode(' k7qm ')).toBe('K7QM');
  });

  it('refuses a wrong length or characters that are not in the alphabet', () => {
    expect(normalizeCode('K7Q')).toBeUndefined();
    expect(normalizeCode('K7QMX')).toBeUndefined();
    expect(normalizeCode('K7Q0')).toBeUndefined();
    expect(normalizeCode('K7-M')).toBeUndefined();
    expect(normalizeCode('')).toBeUndefined();
  });
});

describe('links', () => {
  it('builds the peer id with the project prefix', () => {
    expect(peerIdFromCode('K7QM')).toBe('qwikqwik-K7QM');
  });

  it('builds an invitation link and replaces an existing fragment', () => {
    expect(inviteLink('https://example.org/jeu/', 'K7QM')).toBe('https://example.org/jeu/#K7QM');
    expect(inviteLink('https://example.org/jeu/#OLD1', 'K7QM')).toBe(
      'https://example.org/jeu/#K7QM',
    );
  });

  it('reads the code back from an address fragment', () => {
    expect(codeFromHash('#K7QM')).toBe('K7QM');
    expect(codeFromHash('#k7qm')).toBe('K7QM');
    expect(codeFromHash('')).toBeUndefined();
    expect(codeFromHash('#gallery')).toBeUndefined();
  });
});
