import { DEFAULT_CONFIG } from '../engine/config';
import { playRandomGame } from '../engine/randomPlayer';
import type { GameState } from '../engine/types';

const PLAYERS = ['Ann', 'Bob', 'Cleo'];
const MAX_TURNS = 1500;

/**
 * Games prepared for the development pages (dev mode only):
 * `#almost` has an empty bag, so the last tiles can be played by hand;
 * `#end` is a finished game, to look at the final screen.
 */
export function devGameFor(hash: string): GameState | undefined {
  if (hash === '#almost') {
    return playRandomGame(DEFAULT_CONFIG, PLAYERS, 7, MAX_TURNS, (s) => s.bag.length === 0);
  }
  if (hash === '#end') {
    for (let seed = 1; seed <= 30; seed++) {
      const game = playRandomGame(DEFAULT_CONFIG, PLAYERS, seed, MAX_TURNS);
      if (game.phase === 'finished') return game;
    }
  }
  return undefined;
}
