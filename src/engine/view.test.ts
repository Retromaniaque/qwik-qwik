import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './config';
import { createGame } from './game';
import { standings, winners } from './standings';
import type { GameState, PlayerState } from './types';
import { viewFor, type GameView } from './view';

function newGame(playerIds: string[] = ['a', 'b', 'c'], seed = 1): GameState {
  const result = createGame(DEFAULT_CONFIG, playerIds, seed);
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

function view(state: GameState, playerId: string): GameView {
  const result = viewFor(state, playerId);
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

function withScores(state: GameState, scores: number[], phase: GameState['phase']): GameState {
  const players: PlayerState[] = state.players.map((p, i) => ({ ...p, score: scores[i] ?? 0 }));
  return { ...state, players, phase };
}

describe('viewFor', () => {
  it('gives the player their own hand', () => {
    const state = newGame();
    expect(view(state, 'b').hand).toEqual(state.players[1]?.hand);
    expect(view(state, 'b').you).toBe('b');
  });

  it('only exposes hand sizes for everybody, never other hands', () => {
    const state = newGame();
    const v = view(state, 'a');
    expect(v.players).toEqual(
      state.players.map((p) => ({ id: p.id, score: p.score, handCount: 6, lastMove: [] })),
    );
    for (const player of v.players)
      expect(Object.keys(player).sort()).toEqual(['handCount', 'id', 'lastMove', 'score']);
  });

  it('exposes the size of the bag but not its content nor the generator state', () => {
    const state = newGame();
    const v = view(state, 'a');
    expect(v.bagCount).toBe(state.bag.length);
    const json = JSON.stringify(v);
    expect(json).not.toContain('"bag"');
    expect(json).not.toContain('rngState');
  });

  it('does not leak the tiles of other players anywhere in the serialized view', () => {
    const state = newGame(['a', 'b'], 3);
    const v = JSON.parse(JSON.stringify(view(state, 'a'))) as GameView;
    expect(v.hand).toEqual(state.players[0]?.hand);
    expect(Object.keys(v).sort()).toEqual(
      [
        'bagCount',
        'board',
        'config',
        'currentPlayerIndex',
        'hand',
        'phase',
        'players',
        'winners',
        'you',
      ].sort(),
    );
  });

  it('shares the board, the config and whose turn it is', () => {
    const state = newGame();
    const v = view(state, 'c');
    expect(v.board).toEqual(state.board);
    expect(v.config).toEqual(state.config);
    expect(v.currentPlayerIndex).toBe(state.currentPlayerIndex);
    expect(v.phase).toBe('playing');
  });

  it('does not alias the hand of the state', () => {
    const state = newGame();
    expect(view(state, 'a').hand).not.toBe(state.players[0]?.hand);
  });

  it('refuses an unknown player', () => {
    const result = viewFor(newGame(), 'nobody');
    expect(result.ok ? 'ok' : result.error.code).toBe('UNKNOWN_PLAYER');
  });
});

describe('standings', () => {
  it('orders players by score, best first', () => {
    const state = withScores(newGame(['a', 'b', 'c']), [10, 30, 20], 'playing');
    expect(standings(state)).toEqual([
      { playerId: 'b', score: 30, rank: 1 },
      { playerId: 'c', score: 20, rank: 2 },
      { playerId: 'a', score: 10, rank: 3 },
    ]);
  });

  it('gives tied players the same rank and skips the next one', () => {
    const state = withScores(newGame(['a', 'b', 'c', 'd']), [20, 30, 30, 10], 'playing');
    expect(standings(state).map((s) => [s.playerId, s.rank])).toEqual([
      ['b', 1],
      ['c', 1],
      ['a', 3],
      ['d', 4],
    ]);
  });

  it('keeps the order of arrival between equal scores', () => {
    const state = withScores(newGame(['a', 'b', 'c']), [5, 5, 5], 'playing');
    expect(standings(state).map((s) => s.playerId)).toEqual(['a', 'b', 'c']);
  });
});

describe('winners', () => {
  it('is empty while the game is running', () => {
    expect(winners(withScores(newGame(), [10, 30, 20], 'playing'))).toEqual([]);
  });

  it('is the best scorer once the game is finished', () => {
    const state = withScores(newGame(), [10, 30, 20], 'finished');
    expect(winners(state)).toEqual(['b']);
    expect(view(state, 'a').winners).toEqual(['b']);
  });

  it('lists everybody on a tie for first place', () => {
    const state = withScores(newGame(), [30, 30, 20], 'finished');
    expect(winners(state)).toEqual(['a', 'b']);
  });
});
