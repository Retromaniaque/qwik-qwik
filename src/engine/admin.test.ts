import { describe, expect, it } from 'vitest';
import { endGame, removePlayer, skipTurn } from './admin';
import { DEFAULT_CONFIG } from './config';
import { createGame } from './game';
import { winners } from './standings';
import type { GameState } from './types';

function newGame(ids: string[] = ['a', 'b', 'c'], seed = 1): GameState {
  const result = createGame(DEFAULT_CONFIG, ids, seed);
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

function atTurn(state: GameState, index: number): GameState {
  return { ...state, currentPlayerIndex: index };
}

function unwrap(result: ReturnType<typeof skipTurn>): GameState {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

function tileCount(state: GameState): number {
  return (
    state.bag.length +
    Object.keys(state.board).length +
    state.players.reduce((sum, p) => sum + p.hand.length, 0)
  );
}

describe('skipTurn', () => {
  it('gives the turn to the next player and wraps around', () => {
    const state = newGame();
    expect(unwrap(skipTurn(atTurn(state, 0))).currentPlayerIndex).toBe(1);
    expect(unwrap(skipTurn(atTurn(state, 2))).currentPlayerIndex).toBe(0);
  });

  it('changes nothing else', () => {
    const state = atTurn(newGame(), 1);
    expect(unwrap(skipTurn(state))).toEqual({ ...state, currentPlayerIndex: 2 });
  });

  it('refuses a finished game', () => {
    const finished: GameState = { ...newGame(), phase: 'finished' };
    expect(skipTurn(finished)).toEqual({ ok: false, error: { code: 'GAME_OVER' } });
  });
});

describe('endGame', () => {
  it('finishes the game with the scores as they are, with no bonus', () => {
    const state = newGame();
    const scored: GameState = {
      ...state,
      players: state.players.map((p, i) => ({ ...p, score: [5, 9, 9][i] ?? 0 })),
    };
    const ended = unwrap(endGame(scored));
    expect(ended.phase).toBe('finished');
    expect(ended.players.map((p) => p.score)).toEqual([5, 9, 9]);
    expect(winners(ended)).toEqual(['b', 'c']);
  });

  it('refuses a game that is already finished', () => {
    const finished = unwrap(endGame(newGame()));
    expect(endGame(finished)).toEqual({ ok: false, error: { code: 'GAME_OVER' } });
  });
});

describe('removePlayer', () => {
  it('puts the tiles of the player back into the bag, and no tile is lost', () => {
    const state = newGame();
    const removed = unwrap(removePlayer(state, 'b'));
    expect(removed.players.map((p) => p.id)).toEqual(['a', 'c']);
    expect(removed.bag).toHaveLength(state.bag.length + 6);
    expect(tileCount(removed)).toBe(tileCount(state));
    expect(removed.phase).toBe('playing');
  });

  it('reshuffles the bag deterministically', () => {
    const state = newGame();
    expect(removePlayer(state, 'b')).toEqual(removePlayer(state, 'b'));
    expect(unwrap(removePlayer(state, 'b')).rngState).not.toBe(state.rngState);
  });

  it('keeps the turn with the same player when someone before them leaves', () => {
    const state = atTurn(newGame(), 2);
    const removed = unwrap(removePlayer(state, 'a'));
    expect(removed.players[removed.currentPlayerIndex]?.id).toBe('c');
  });

  it('keeps the turn with the same player when someone after them leaves', () => {
    const state = atTurn(newGame(), 0);
    const removed = unwrap(removePlayer(state, 'c'));
    expect(removed.players[removed.currentPlayerIndex]?.id).toBe('a');
  });

  it('gives the turn to the next player when the current player leaves', () => {
    const middle = unwrap(removePlayer(atTurn(newGame(), 1), 'b'));
    expect(middle.players[middle.currentPlayerIndex]?.id).toBe('c');
    const last = unwrap(removePlayer(atTurn(newGame(), 2), 'c'));
    expect(last.players[last.currentPlayerIndex]?.id).toBe('a');
  });

  it('ends the game when fewer than two players are left', () => {
    const removed = unwrap(removePlayer(newGame(['a', 'b']), 'b'));
    expect(removed.phase).toBe('finished');
    expect(removed.players).toHaveLength(1);
    expect(winners(removed)).toEqual(['a']);
  });

  it('refuses an unknown player or a finished game', () => {
    expect(removePlayer(newGame(), 'zzz')).toEqual({
      ok: false,
      error: { code: 'UNKNOWN_PLAYER' },
    });
    const finished = unwrap(endGame(newGame()));
    expect(removePlayer(finished, 'a')).toEqual({ ok: false, error: { code: 'GAME_OVER' } });
  });
});
