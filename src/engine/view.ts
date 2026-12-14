import type { GameConfig } from './config';
import { err, ok, type GameError, type Result } from './result';
import { winners } from './standings';
import type { Board, Coord, GamePhase, PlayerId, Tile } from './types';
import type { GameState } from './types';

/** What everybody may know about a player: never their hand. */
export interface PublicPlayer {
  readonly id: PlayerId;
  readonly score: number;
  readonly handCount: number;
  /** Cells of the tiles this player laid on their last turn (public: they are on the board). */
  readonly lastMove: readonly Coord[];
}

/**
 * The game as one player sees it: their own hand, but only the number of tiles
 * in the other hands and in the bag. The generator state is never exposed either.
 * This is what the host sends to each client.
 */
export interface GameView {
  readonly config: GameConfig;
  readonly board: Board;
  readonly players: readonly PublicPlayer[];
  readonly bagCount: number;
  readonly currentPlayerIndex: number;
  readonly phase: GamePhase;
  /** Winners of a finished game (several on a tie); empty while the game is running. */
  readonly winners: readonly PlayerId[];
  readonly you: PlayerId;
  readonly hand: readonly Tile[];
}

export function viewFor(state: GameState, playerId: PlayerId): Result<GameView, GameError> {
  const me = state.players.find((p) => p.id === playerId);
  if (!me) return err('UNKNOWN_PLAYER');

  return ok({
    config: state.config,
    board: state.board,
    players: state.players.map((p) => ({
      id: p.id,
      score: p.score,
      handCount: p.hand.length,
      lastMove: p.lastMove,
    })),
    bagCount: state.bag.length,
    currentPlayerIndex: state.currentPlayerIndex,
    phase: state.phase,
    winners: winners(state),
    you: me.id,
    hand: [...me.hand],
  });
}
