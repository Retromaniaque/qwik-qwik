import { describe, expect, it } from 'vitest';
import { loadTheme, resolveTheme, saveTheme, THEME_KEY } from './theme';
import type { KeyValueStore } from '../store/saved';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('theme', () => {
  it('follows the system setting when nothing is saved', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
  });

  it('prefers the saved choice over the system setting', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('ignores a saved value it does not know', () => {
    expect(resolveTheme('blue', true)).toBe('dark');
  });

  it('saves and loads the choice', () => {
    const storage = memoryStore();
    saveTheme(storage, 'dark');
    expect(storage.getItem(THEME_KEY)).toBe('dark');
    expect(loadTheme(storage, false)).toBe('dark');
  });

  it('survives a storage that throws', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {},
    };
    expect(loadTheme(broken, true)).toBe('dark');
    expect(() => saveTheme(broken, 'light')).not.toThrow();
  });
});
