import type { GameView } from '../../engine/view';

/**
 * A short text that changes whenever the game moved on for this player: a move was played, a
 * turn passed, or their hand changed. It stays the same for updates that only change who is
 * connected, so that a player building a move is not interrupted by someone's reconnection.
 */
export function turnKey(view: GameView): string {
  const hand = view.hand.map((tile) => `${tile.color}.${tile.shape}`).join(',');
  const scores = view.players.map((player) => player.score).join(',');
  const tiles = Object.keys(view.board).length;
  return [view.phase, view.currentPlayerIndex, view.bagCount, tiles, scores, hand].join('|');
}
