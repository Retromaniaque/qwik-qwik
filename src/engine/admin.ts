import { returnTiles } from './bag';
import { err, ok, type GameError, type Result } from './result';
import type { GameState, PlayerId } from './types';

/**
 * Operations that belong to the host of an online game, not to a player: they are not
 * actions of the game and are never sent by a client. Like everything in the engine they are
 * pure and return a new state.
 */

/** The turn goes to the next player. Nothing else changes: no point, hands untouched. */
export function skipTurn(state: GameState): Result<GameState, GameError> {
  if (state.phase === 'finished') return err('GAME_OVER');
  return ok({
    ...state,
    currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
  });
}

/**
 * Ends the game now. Scores stay as they are: nobody played their last tile, so nobody gets
 * the last-tile bonus.
 */
export function endGame(state: GameState): Result<GameState, GameError> {
  if (state.phase === 'finished') return err('GAME_OVER');
  return ok({ ...state, phase: 'finished' });
}

/**
 * Takes a player out of a running game. Their tiles go back into the bag, which is reshuffled
 * with the game's generator, and they leave the order of play: the turn stays with the
 * same player, or goes to the next one if it was the removed player's turn. With fewer than
 * two players left, the game ends.
 */
export function removePlayer(state: GameState, playerId: PlayerId): Result<GameState, GameError> {
  if (state.phase === 'finished') return err('GAME_OVER');
  const index = state.players.findIndex((player) => player.id === playerId);
  const leaving = state.players[index];
  if (index < 0 || !leaving) return err('UNKNOWN_PLAYER');

  const returned = returnTiles(state.bag, leaving.hand, state.rngState);
  const players = state.players.filter((_, i) => i !== index);
  let currentPlayerIndex = state.currentPlayerIndex;
  if (index < currentPlayerIndex) currentPlayerIndex -= 1;
  if (currentPlayerIndex >= players.length) currentPlayerIndex = 0;

  return ok({
    ...state,
    players,
    bag: returned.value,
    rngState: returned.rngState,
    currentPlayerIndex,
    phase: players.length < 2 ? 'finished' : 'playing',
  });
}
