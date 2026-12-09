import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../engine/config';
import { createGame } from '../../engine/game';
import type { GameState, Tile } from '../../engine/types';
import { evaluateExchange, toggleIndex } from './exchange';

const t = (color: number, shape: number): Tile => ({ color, shape });

function stateWith(hand: Tile[], bag: Tile[]): GameState {
  const created = createGame(DEFAULT_CONFIG, ['a', 'b'], 1);
  if (!created.ok) throw new Error(created.error.code);
  const state = created.value;
  const players = state.players.map((p, i) =>
    i === state.currentPlayerIndex ? { ...p, hand } : p,
  );
  return { ...state, players, bag };
}

function currentId(state: GameState): string {
  return state.players[state.currentPlayerIndex]?.id ?? '';
}

describe('evaluateExchange', () => {
  const hand = [t(0, 0), t(1, 1), t(2, 2)];

  it('has nothing to say about an empty selection', () => {
    const state = stateWith(hand, [t(3, 3)]);
    expect(evaluateExchange(state, currentId(state), [])).toEqual({ status: 'empty' });
  });

  it('accepts an exchange the bag can cover', () => {
    const state = stateWith(hand, [t(3, 3), t(4, 4)]);
    expect(evaluateExchange(state, currentId(state), [t(0, 0), t(1, 1)])).toEqual({
      status: 'valid',
    });
  });

  it('reports a bag that is too small', () => {
    const state = stateWith(hand, [t(3, 3)]);
    expect(evaluateExchange(state, currentId(state), [t(0, 0), t(1, 1)])).toEqual({
      status: 'invalid',
      code: 'NOT_ENOUGH_IN_BAG',
    });
  });

  it('reports a tile that is not in the hand', () => {
    const state = stateWith(hand, [t(3, 3)]);
    expect(evaluateExchange(state, currentId(state), [t(5, 5)])).toEqual({
      status: 'invalid',
      code: 'TILE_NOT_IN_HAND',
    });
  });

  it('does not change the state it is given', () => {
    const state = stateWith(hand, [t(3, 3), t(4, 4)]);
    const before = JSON.stringify(state);
    evaluateExchange(state, currentId(state), [t(0, 0)]);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('toggleIndex', () => {
  it('adds and removes an index, keeping the list sorted', () => {
    expect(toggleIndex([], 2)).toEqual([2]);
    expect(toggleIndex([2], 0)).toEqual([0, 2]);
    expect(toggleIndex([0, 2], 2)).toEqual([0]);
  });
});
