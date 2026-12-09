import { describe, expect, it } from 'vitest';
import { tileCount } from './board';
import { DEFAULT_CONFIG } from './config';
import { applyAction, createGame } from './game';
import { chooseRandomAction, playRandomGame } from './randomPlayer';
import { initialRngState } from './rng';

describe('chooseRandomAction', () => {
  it('proposes an action the engine accepts', () => {
    const created = createGame(DEFAULT_CONFIG, ['a', 'b'], 3);
    if (!created.ok) throw new Error(created.error.code);
    const state = created.value;
    const choice = chooseRandomAction(state, initialRngState(1));
    expect(choice).toBeDefined();
    const player = state.players[state.currentPlayerIndex];
    expect(applyAction(state, player?.id ?? '', choice!.action).ok).toBe(true);
  });

  it('is deterministic for a given generator state', () => {
    const created = createGame(DEFAULT_CONFIG, ['a', 'b'], 3);
    if (!created.ok) throw new Error(created.error.code);
    expect(chooseRandomAction(created.value, 9)).toEqual(chooseRandomAction(created.value, 9));
  });
});

describe('playRandomGame', () => {
  it('puts tiles on the board and is reproducible', () => {
    const game = playRandomGame(DEFAULT_CONFIG, ['a', 'b', 'c'], 5, 40);
    expect(tileCount(game.board)).toBeGreaterThan(10);
    expect(playRandomGame(DEFAULT_CONFIG, ['a', 'b', 'c'], 5, 40)).toEqual(game);
  });

  it('stops as soon as the condition is met', () => {
    const game = playRandomGame(
      DEFAULT_CONFIG,
      ['a', 'b', 'c'],
      5,
      1500,
      (s) => s.bag.length === 0,
    );
    expect(game.bag).toHaveLength(0);
    expect(game.phase).toBe('playing');
  });

  it('stops at the requested number of turns', () => {
    expect(tileCount(playRandomGame(DEFAULT_CONFIG, ['a', 'b'], 5, 0).board)).toBe(0);
  });
});
