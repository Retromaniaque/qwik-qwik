import { applyAction } from '../../engine/game';
import type { ErrorCode } from '../../engine/result';
import type { GameState, PlayerId, Tile } from '../../engine/types';

export type ExchangeEvaluation =
  | { readonly status: 'empty' }
  | { readonly status: 'valid' }
  | { readonly status: 'invalid'; readonly code: ErrorCode };

/**
 * Live check of an exchange. The engine is the only judge of the rules: the action is simply
 * tried on the current state and the result is thrown away.
 */
export function evaluateExchange(
  state: GameState,
  playerId: PlayerId,
  tiles: readonly Tile[],
): ExchangeEvaluation {
  if (tiles.length === 0) return { status: 'empty' };
  const result = applyAction(state, playerId, { type: 'exchange', tiles });
  return result.ok ? { status: 'valid' } : { status: 'invalid', code: result.error.code };
}

/** Adds the index to the selection, or removes it when it is already selected. */
export function toggleIndex(indices: readonly number[], index: number): number[] {
  return indices.includes(index)
    ? indices.filter((i) => i !== index)
    : [...indices, index].sort((a, b) => a - b);
}
