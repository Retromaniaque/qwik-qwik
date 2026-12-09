import type { GamePhase, PlayerId } from './types';

/** What the ranking needs: both a full game state and a player's view fit. */
export interface ScoredPlayers {
  readonly players: readonly { readonly id: PlayerId; readonly score: number }[];
}

export interface Standing {
  readonly playerId: PlayerId;
  readonly score: number;
  /** 1 for the best score. Players with equal scores share a rank (1, 1, 3...). */
  readonly rank: number;
}

/** Players ordered from best to worst score; equal scores keep the order of arrival. */
export function standings(state: ScoredPlayers): Standing[] {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  return sorted.map((player) => ({
    playerId: player.id,
    score: player.score,
    rank: sorted.findIndex((p) => p.score === player.score) + 1,
  }));
}

/** Winners of a finished game: everyone holding the best score (several on a tie). */
export function winners(state: ScoredPlayers & { readonly phase: GamePhase }): PlayerId[] {
  if (state.phase !== 'finished') return [];
  return standings(state)
    .filter((s) => s.rank === 1)
    .map((s) => s.playerId);
}
