import { loadTheme, saveTheme, type Theme } from '../model/theme';

/** The theme of this browser. Each client chooses for itself: nothing goes over the network. */
class ThemeStore {
  current: Theme = $state(
    loadTheme(
      typeof localStorage === 'undefined' ? undefined : localStorage,
      typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches,
    ),
  );

  constructor() {
    this.apply();
  }

  get isDark(): boolean {
    return this.current === 'dark';
  }

  set(theme: Theme): void {
    this.current = theme;
    this.apply();
    saveTheme(typeof localStorage === 'undefined' ? undefined : localStorage, theme);
  }

  private apply(): void {
    if (typeof document !== 'undefined') document.documentElement.dataset.theme = this.current;
  }
}

export const theme = new ThemeStore();
