import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../engine/config';
import { createGame } from '../../engine/game';
import type { Tile } from '../../engine/types';
import { GameStore } from './game.svelte';

const t = (color: number, shape: number): Tile => ({ color, shape });

function newStore(): GameStore {
  const created = createGame(DEFAULT_CONFIG, ['Ann', 'Bob'], 1);
  if (!created.ok) throw new Error(created.error.code);
  const state = created.value;
  const players = state.players.map((p, i) =>
    i === state.currentPlayerIndex ? { ...p, hand: [t(0, 0), t(1, 1), t(2, 2)] } : p,
  );
  return new GameStore({ ...state, players });
}

describe('hand handover', () => {
  it('starts with the hand hidden, and shows it on request', () => {
    const store = newStore();
    expect(store.handHidden).toBe(true);
    store.revealHand();
    expect(store.handHidden).toBe(false);
  });

  it('hides the hand again once a move is confirmed', () => {
    const store = newStore();
    store.revealHand();
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    expect(store.commit()).toBe(true);
    expect(store.handHidden).toBe(true);
  });

  it('hides the hand again once an exchange is confirmed', () => {
    const store = newStore();
    store.revealHand();
    store.startExchange();
    store.selectTile(0);
    expect(store.confirmExchange()).toBe(true);
    expect(store.handHidden).toBe(true);
  });

  it('keeps the hand shown while the player is still building their move', () => {
    const store = newStore();
    store.revealHand();
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    store.undoAll();
    expect(store.handHidden).toBe(false);
  });
});
