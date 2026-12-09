import { checkExchange } from '../../engine/game';
import type { ErrorCode } from '../../engine/result';
import type { Tile } from '../../engine/types';

export type ExchangeEvaluation =
  | { readonly status: 'empty' }
  | { readonly status: 'valid' }
  | { readonly status: 'invalid'; readonly code: ErrorCode };

/**
 * Live check of an exchange. The engine is the only judge of the rules: it needs only the
 * hand and the number of tiles in the bag, which every player's view contains.
 */
export function evaluateExchange(
  hand: readonly Tile[],
  bagCount: number,
  tiles: readonly Tile[],
): ExchangeEvaluation {
  if (tiles.length === 0) return { status: 'empty' };
  const result = checkExchange(hand, bagCount, tiles);
  return result.ok ? { status: 'valid' } : { status: 'invalid', code: result.error.code };
}

/** Adds the index to the selection, or removes it when it is already selected. */
export function toggleIndex(indices: readonly number[], index: number): number[] {
  return indices.includes(index)
    ? indices.filter((i) => i !== index)
    : [...indices, index].sort((a, b) => a - b);
}
