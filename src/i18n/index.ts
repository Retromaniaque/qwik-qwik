import type fr from './fr.json';

/**
 * Tiny translation layer. Every `*.json` file of this folder is a language, named after its code
 * (`fr.json`, `en.json`...): adding a language only means adding a file.
 * `fr.json` is the reference: its keys define which message keys exist.
 */

type Messages = typeof fr;

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

/** Dotted path of a message, e.g. `'setup.start'`. Checked at compile time against `fr.json`. */
export type MessageKey = Leaves<Messages>;

export type MessageParams = Readonly<Record<string, string | number>>;

const modules = import.meta.glob<Messages>('./*.json', { eager: true, import: 'default' });

const locales = new Map<string, unknown>();
for (const [path, messages] of Object.entries(modules)) {
  const code = /\.\/(.+)\.json$/.exec(path)?.[1];
  if (code) locales.set(code, messages);
}

const DEFAULT_LOCALE = 'fr';
let currentLocale = DEFAULT_LOCALE;

export function availableLocales(): string[] {
  return [...locales.keys()];
}

/** Switches language. Returns false (and changes nothing) if there is no file for it. */
export function setLocale(code: string): boolean {
  if (!locales.has(code)) return false;
  currentLocale = code;
  return true;
}

export function getLocale(): string {
  return currentLocale;
}

function lookup(messages: unknown, key: string): string | undefined {
  let node: unknown = messages;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/**
 * Translates a key. `{name}` placeholders are replaced from `params`.
 * A message missing from the current language falls back to French, then to the key itself,
 * so a forgotten translation never breaks the screen.
 */
export function t(key: MessageKey, params?: MessageParams): string {
  const template =
    lookup(locales.get(currentLocale), key) ?? lookup(locales.get(DEFAULT_LOCALE), key) ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = params[name];
    return value === undefined ? placeholder : String(value);
  });
}
