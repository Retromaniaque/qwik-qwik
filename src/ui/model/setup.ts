export type NameError = 'EMPTY_NAME' | 'DUPLICATE_NAME';

export type NamesResult =
  | { readonly ok: true; readonly names: string[] }
  | { readonly ok: false; readonly error: NameError };

/**
 * Checks the player names typed on the setup screen: none empty, none repeated
 * (compared without case). Names are trimmed. In single-screen mode a name is the player's id.
 */
export function validateNames(names: readonly string[]): NamesResult {
  const trimmed = names.map((name) => name.trim());
  if (trimmed.some((name) => name === '')) return { ok: false, error: 'EMPTY_NAME' };
  const lowered = trimmed.map((name) => name.toLowerCase());
  if (new Set(lowered).size !== lowered.length) return { ok: false, error: 'DUPLICATE_NAME' };
  return { ok: true, names: trimmed };
}

/**
 * Changes the number of names: existing names are kept, new players get a default name,
 * and players beyond the new count are dropped.
 */
export function resizeNames(
  names: readonly string[],
  count: number,
  defaultName: (position: number) => string,
): string[] {
  return Array.from({ length: count }, (_, index) => names[index] ?? defaultName(index + 1));
}
