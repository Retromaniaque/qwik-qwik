import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../engine/config';
import { createGame } from '../../engine/game';
import type { GameState, Tile } from '../../engine/types';
import { GameStore } from './game.svelte';

const t = (color: number, shape: number): Tile => ({ color, shape });

/** A store whose current player holds exactly `hand`, with the given bag. */
function storeWith(hand: Tile[], bag?: Tile[]): GameStore {
  const created = createGame(DEFAULT_CONFIG, ['Ann', 'Bob'], 1);
  if (!created.ok) throw new Error(created.error.code);
  const state: GameState = created.value;
  const players = state.players.map((p, i) =>
    i === state.currentPlayerIndex ? { ...p, hand } : p,
  );
  return new GameStore({ ...state, players, bag: bag ?? state.bag });
}

describe('GameStore exchange', () => {
  const hand = [t(0, 0), t(1, 1), t(2, 2)];

  it('starts in placing mode and can switch to exchanging', () => {
    const store = storeWith(hand);
    expect(store.mode).toBe('place');
    expect(store.canStartExchange).toBe(true);
    store.startExchange();
    expect(store.mode).toBe('exchange');
    expect(store.exchangeEvaluation).toEqual({ status: 'empty' });
  });

  it('selects several tiles of the hand to exchange, and unselects them', () => {
    const store = storeWith(hand);
    store.startExchange();
    store.selectTile(2);
    store.selectTile(0);
    expect(store.selectedIndices).toEqual([0, 2]);
    expect(store.exchangeTiles).toEqual([t(0, 0), t(2, 2)]);
    store.selectTile(0);
    expect(store.selectedIndices).toEqual([2]);
  });

  it('does not lay tiles on the board while exchanging', () => {
    const store = storeWith(hand);
    store.startExchange();
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    expect(store.pending).toEqual([]);
    expect(store.hints).toEqual([]);
  });

  it('cancels the exchange and forgets the selection', () => {
    const store = storeWith(hand);
    store.startExchange();
    store.selectTile(1);
    store.cancelExchange();
    expect(store.mode).toBe('place');
    expect(store.exchangeIndices).toEqual([]);
    expect(store.selectedIndices).toEqual([]);
  });

  it('exchanges the chosen tiles: same hand size, same bag size, no points, next player', () => {
    const store = storeWith(hand, [t(3, 3), t(4, 4), t(5, 5)]);
    const player = store.current.id;
    store.startExchange();
    store.selectTile(0);
    store.selectTile(1);
    expect(store.exchangeEvaluation).toEqual({ status: 'valid' });

    expect(store.confirmExchange()).toBe(true);
    const exchanged = store.state.players.find((p) => p.id === player);
    expect(exchanged?.hand).toHaveLength(3);
    // drew the two tiles on top of the bag and kept the one that was not exchanged
    expect(exchanged?.hand).toEqual([t(2, 2), t(3, 3), t(4, 4)]);
    expect(store.state.bag).toHaveLength(3);
    expect(exchanged?.score).toBe(0);
    expect(store.current.id).not.toBe(player);
    expect(store.mode).toBe('place');
    expect(store.exchangeIndices).toEqual([]);
  });

  it('refuses to confirm an empty selection', () => {
    const store = storeWith(hand);
    store.startExchange();
    expect(store.confirmExchange()).toBe(false);
    expect(store.mode).toBe('exchange');
  });

  it('refuses an exchange larger than the bag and shows the engine error', () => {
    const store = storeWith(hand, [t(3, 3)]);
    store.startExchange();
    store.selectTile(0);
    store.selectTile(1);
    expect(store.exchangeEvaluation).toEqual({ status: 'invalid', code: 'NOT_ENOUGH_IN_BAG' });
    expect(store.confirmExchange()).toBe(false);
    store.selectTile(1);
    expect(store.exchangeEvaluation).toEqual({ status: 'valid' });
  });

  it('cannot start when the bag is empty', () => {
    const store = storeWith(hand, []);
    expect(store.canStartExchange).toBe(false);
    store.startExchange();
    expect(store.mode).toBe('place');
  });

  it('cannot start while tiles are laid on the board, until they are taken back', () => {
    const store = storeWith(hand);
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    expect(store.canStartExchange).toBe(false);
    store.startExchange();
    expect(store.mode).toBe('place');
    store.undoAll();
    expect(store.canStartExchange).toBe(true);
  });

  it('cannot place a move while in exchange mode', () => {
    const store = storeWith(hand);
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    expect(store.evaluation.status).toBe('valid');
    store.undoAll();
    store.startExchange();
    expect(store.commit()).toBe(false);
  });
});
