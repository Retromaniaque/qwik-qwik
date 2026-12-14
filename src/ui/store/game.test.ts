import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../engine/config';
import { createGame } from '../../engine/game';
import type { GameState, Tile } from '../../engine/types';
import { GameStore } from './game.svelte';

function newState(): GameState {
  const created = createGame(DEFAULT_CONFIG, ['Ann', 'Bob'], 1);
  if (!created.ok) throw new Error(created.error.code);
  return created.value;
}

/** A store whose current player holds exactly these tiles. */
function storeWithHand(hand: Tile[]): GameStore {
  const state = newState();
  const players = state.players.map((p, i) =>
    i === state.currentPlayerIndex ? { ...p, hand } : p,
  );
  return new GameStore({ ...state, players });
}

const t = (color: number, shape: number): Tile => ({ color, shape });

describe('GameStore', () => {
  it('starts with the full hand and nothing pending', () => {
    const store = new GameStore(newState());
    expect(store.remaining).toHaveLength(6);
    expect(store.pending).toEqual([]);
    expect(store.evaluation).toEqual({ status: 'empty' });
  });

  it('rings the last move of the other players, not the one of the player at the screen', () => {
    const store = storeWithHand([t(0, 0), t(1, 1)]);
    const first = store.currentId;
    store.selectTile(0);
    store.clickCell({ x: 5, y: 7 });
    store.commit();
    // The next player sees the previous move ringed in its owner's color.
    expect(store.currentId).not.toBe(first);
    expect(store.lastMoves).toEqual([{ coord: { x: 5, y: 7 }, color: store.colorOf(first) }]);
  });

  it('selects and unselects a tile', () => {
    const store = storeWithHand([t(0, 0), t(1, 1)]);
    store.selectTile(1);
    expect(store.selectedTile).toEqual(t(1, 1));
    store.selectTile(1);
    expect(store.selectedTile).toBeUndefined();
  });

  it('suggests the middle cell for the first move and accepts any cell', () => {
    const store = storeWithHand([t(0, 0), t(1, 1)]);
    store.selectTile(0);
    expect(store.hints).toEqual([{ x: 30, y: 30 }]);
    store.clickCell({ x: 5, y: 7 });
    expect(store.pending).toEqual([{ coord: { x: 5, y: 7 }, tile: t(0, 0) }]);
    expect(store.remaining).toEqual([t(1, 1)]);
    expect(store.evaluation).toMatchObject({ status: 'valid', points: 1 });
  });

  it('never shows where a tile can go once the first tile is down', () => {
    const store = storeWithHand([t(0, 0), t(0, 1), t(0, 2)]);
    store.selectTile(0);
    store.clickCell({ x: 5, y: 7 });
    store.commit();
    // Whoever plays next, with whatever tile selected: no highlighted cell.
    store.revealHand();
    store.selectTile(0);
    expect(store.hints).toEqual([]);
  });

  it('ignores a cell click when no tile is selected, or outside the map', () => {
    const store = storeWithHand([t(0, 0)]);
    store.clickCell({ x: 5, y: 5 });
    expect(store.pending).toEqual([]);
    store.selectTile(0);
    store.clickCell({ x: 99, y: 5 });
    expect(store.pending).toEqual([]);
  });

  it('takes a pending tile back when its cell is clicked', () => {
    const store = storeWithHand([t(0, 0), t(1, 1)]);
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    store.clickCell({ x: 5, y: 5 });
    expect(store.pending).toEqual([]);
    expect(store.remaining).toHaveLength(2);
  });

  it('undoes the whole move', () => {
    const store = storeWithHand([t(0, 0), t(0, 1)]);
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    store.selectTile(0);
    store.clickCell({ x: 6, y: 5 });
    expect(store.pending).toHaveLength(2);
    store.undoAll();
    expect(store.pending).toEqual([]);
    expect(store.remaining).toHaveLength(2);
  });

  it('shows the engine error for an invalid move and refuses to commit it', () => {
    const store = storeWithHand([t(0, 0), t(1, 1)]);
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    store.selectTile(0);
    store.clickCell({ x: 6, y: 5 });
    expect(store.evaluation).toEqual({ status: 'invalid', code: 'INVALID_LINE' });
    expect(store.commit()).toBe(false);
    expect(store.state.board).toEqual({});
  });

  it('commits a valid move: board, score, refilled hand and next player', () => {
    const store = storeWithHand([t(0, 0), t(0, 1), t(3, 3)]);
    const player = store.current.id;
    store.selectTile(0);
    store.clickCell({ x: 5, y: 5 });
    store.selectTile(0);
    store.clickCell({ x: 6, y: 5 });
    expect(store.evaluation).toMatchObject({ status: 'valid', points: 2 });

    expect(store.commit()).toBe(true);
    expect(Object.keys(store.state.board)).toHaveLength(2);
    expect(store.state.players.find((p) => p.id === player)?.score).toBe(2);
    expect(store.current.id).not.toBe(player);
    expect(store.pending).toEqual([]);
    expect(store.selectedIndex).toBeUndefined();
  });
});
