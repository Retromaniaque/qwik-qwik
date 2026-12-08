import { afterEach, describe, expect, it } from 'vitest';
import fr from './fr.json';
import { availableLocales, getLocale, setLocale, t, type MessageKey } from './index';

function flatten(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  if (typeof node !== 'object' || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) =>
    flatten(value, prefix ? `${prefix}.${key}` : key),
  );
}

afterEach(() => {
  setLocale('fr');
});

describe('t', () => {
  it('returns the French message', () => {
    expect(t('app.title')).toBe('Qwik Qwik');
    expect(t('setup.start')).toBe('Commencer');
  });

  it('falls back to the key itself when a message is missing', () => {
    expect(t('does.not.exist' as MessageKey)).toBe('does.not.exist');
  });

  it('does not treat a group of messages as a message', () => {
    expect(t('setup' as MessageKey)).toBe('setup');
  });
});

describe('locales', () => {
  it('knows French and rejects unknown languages', () => {
    expect(availableLocales()).toContain('fr');
    expect(setLocale('xx')).toBe(false);
    expect(getLocale()).toBe('fr');
  });

  it('has the same keys in every language file as in the French reference', () => {
    const reference = flatten(fr).sort();
    expect(reference.length).toBeGreaterThan(0);
    // Each file is checked through the public API: every reference key must resolve.
    for (const code of availableLocales()) {
      expect(setLocale(code)).toBe(true);
      for (const key of reference) {
        expect(t(key as MessageKey)).not.toBe(key);
      }
    }
  });
});
