import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './config';
import { applyAction, checkExchange, createGame } from './game';
import { longestLine } from './lines';
import type { GameState, PlacedTile, PlayerState, Tile } from './types';

const t = (color: number, shape: number): Tile => ({ color, shape });
const at = (x: number, y: number, tile: Tile): PlacedTile => ({ coord: { x, y }, tile });

function newGame(playerIds: string[] = ['a', 'b', 'c'], seed = 1): GameState {
  const result = createGame(DEFAULT_CONFIG, playerIds, seed);
  if (!result.ok) throw new Error(`createGame failed: ${result.error.code}`);
  return result.value;
}

/** A state with chosen hands, bag and current player, for rule tests. */
function makeState(options: {
  hands: Tile[][];
  bag?: Tile[];
  current?: number;
  board?: GameState['board'];
}): GameState {
  const base = newGame(options.hands.map((_, i) => `p${i}`));
  const players: PlayerState[] = options.hands.map((hand, i) => ({
    id: `p${i}`,
    hand,
    score: 0,
    lastMove: [],
  }));
  return {
    ...base,
    players,
    bag: options.bag ?? [],
    currentPlayerIndex: options.current ?? 0,
    board: options.board ?? {},
  };
}

function play(state: GameState, playerId: string, action: Parameters<typeof applyAction>[2]) {
  const result = applyAction(state, playerId, action);
  if (!result.ok) throw new Error(`applyAction failed: ${result.error.code}`);
  return result.value;
}

function errorOf(state: GameState, playerId: string, action: Parameters<typeof applyAction>[2]) {
  const result = applyAction(state, playerId, action);
  return result.ok ? 'ok' : result.error.code;
}

function allTiles(state: GameState): Tile[] {
  return [...state.players.flatMap((p) => p.hand), ...state.bag, ...Object.values(state.board)];
}

function countByKey(tiles: readonly Tile[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const tile of tiles) {
    const key = `${tile.color}-${tile.shape}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

describe('longestLine', () => {
  it('is 0 for no tile and 1 when no valid pair exists', () => {
    expect(longestLine([])).toBe(0);
    expect(longestLine([t(0, 0), t(1, 1), t(2, 2)])).toBe(1);
  });

  it('counts distinct shapes of one color or distinct colors of one shape', () => {
    expect(longestLine([t(0, 0), t(0, 1), t(0, 2), t(1, 5)])).toBe(3);
    expect(longestLine([t(0, 3), t(1, 3), t(2, 3), t(3, 3), t(0, 0)])).toBe(4);
  });

  it('ignores duplicates', () => {
    expect(longestLine([t(0, 0), t(0, 0), t(0, 0)])).toBe(1);
    expect(longestLine([t(0, 0), t(0, 0), t(0, 1)])).toBe(2);
  });
});

describe('createGame', () => {
  it('deals a full hand to each player and keeps the rest in the bag', () => {
    const state = newGame(['a', 'b', 'c']);
    expect(state.players.map((p) => p.hand.length)).toEqual([6, 6, 6]);
    expect(state.bag).toHaveLength(108 - 18);
    expect(state.players.every((p) => p.score === 0)).toBe(true);
    expect(state.board).toEqual({});
    expect(state.phase).toBe('playing');
  });

  it('keeps every tile of the game', () => {
    expect(countByKey(allTiles(newGame()))).toEqual(countByKey(allTiles(newGame(['a', 'b'], 9))));
    expect(allTiles(newGame())).toHaveLength(108);
  });

  it('is fully determined by config, players and seed', () => {
    expect(newGame(['a', 'b'], 42)).toEqual(newGame(['a', 'b'], 42));
    expect(newGame(['a', 'b'], 42)).not.toEqual(newGame(['a', 'b'], 43));
  });

  it('is JSON-serializable', () => {
    const state = newGame();
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it('refuses an invalid configuration or duplicate players', () => {
    const one = createGame(DEFAULT_CONFIG, ['a'], 1);
    expect(one.ok ? 'ok' : one.error.code).toBe('PLAYER_COUNT_OUT_OF_RANGE');
    const dup = createGame(DEFAULT_CONFIG, ['a', 'a'], 1);
    expect(dup.ok ? 'ok' : dup.error.code).toBe('DUPLICATE_PLAYER');
  });

  it('starts with the player who can form the longest line, whatever the seed', () => {
    for (let seed = 0; seed < 200; seed++) {
      const state = newGame(['a', 'b', 'c', 'd'], seed);
      const lengths = state.players.map((p) => longestLine(p.hand));
      expect(lengths[state.currentPlayerIndex]).toBe(Math.max(...lengths));
    }
  });

  it('breaks ties at random: every player can start', () => {
    const starters = new Set<number>();
    for (let seed = 0; seed < 300; seed++)
      starters.add(newGame(['a', 'b'], seed).currentPlayerIndex);
    expect(starters).toEqual(new Set([0, 1]));
  });
});

describe('applyAction: turn rules', () => {
  const hands = [[t(0, 0)], [t(1, 1)]];

  it('refuses a player who is not the current one', () => {
    const state = makeState({ hands, current: 0 });
    expect(errorOf(state, 'p1', { type: 'place', tiles: [at(5, 5, t(1, 1))] })).toBe(
      'NOT_YOUR_TURN',
    );
    expect(errorOf(state, 'nobody', { type: 'exchange', tiles: [t(0, 0)] })).toBe('NOT_YOUR_TURN');
  });

  it('refuses any action once the game is finished', () => {
    const state = { ...makeState({ hands }), phase: 'finished' as const };
    expect(errorOf(state, 'p0', { type: 'place', tiles: [at(5, 5, t(0, 0))] })).toBe('GAME_OVER');
  });

  it('forwards placement errors and leaves the state untouched', () => {
    const state = makeState({ hands: [[t(0, 0), t(1, 1)], [t(2, 2)]] });
    const before = JSON.stringify(state);
    expect(errorOf(state, 'p0', { type: 'place', tiles: [at(5, 5, t(3, 3))] })).toBe(
      'TILE_NOT_IN_HAND',
    );
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('applyAction: place', () => {
  it('puts the tiles on the board, scores, refills the hand and passes the turn', () => {
    const hand = [t(0, 0), t(0, 1), t(0, 2), t(3, 3)];
    const bag = [t(4, 4), t(5, 5), t(1, 3), t(2, 4), t(5, 0), t(3, 0), t(3, 1)];
    const state = makeState({ hands: [hand, [t(1, 1)], [t(2, 2)]], bag });
    const next = play(state, 'p0', {
      type: 'place',
      tiles: [at(5, 5, t(0, 0)), at(6, 5, t(0, 1)), at(7, 5, t(0, 2))],
    });

    expect(Object.keys(next.board)).toHaveLength(3);
    expect(next.players[0]?.score).toBe(3);
    // 1 tile left in hand, refilled up to 6 with the 5 tiles on top of the bag
    expect(next.players[0]?.hand).toEqual([t(3, 3), t(4, 4), t(5, 5), t(1, 3), t(2, 4), t(5, 0)]);
    expect(next.bag).toEqual([t(3, 0), t(3, 1)]);
    expect(next.currentPlayerIndex).toBe(1);
    expect(next.phase).toBe('playing');
  });

  it('remembers the cells of the last move of each player', () => {
    const state = makeState({
      hands: [[t(0, 0), t(0, 1)], [t(0, 2)], [t(2, 2)]],
      bag: [t(4, 4), t(5, 5), t(1, 3)],
    });
    const first = play(state, 'p0', {
      type: 'place',
      tiles: [at(5, 5, t(0, 0)), at(6, 5, t(0, 1))],
    });
    expect(first.players[0]?.lastMove).toEqual([
      { x: 5, y: 5 },
      { x: 6, y: 5 },
    ]);
    expect(first.players[1]?.lastMove).toEqual([]);

    const second = play(first, 'p1', { type: 'place', tiles: [at(7, 5, t(0, 2))] }).players;
    expect(second[1]?.lastMove).toEqual([{ x: 7, y: 5 }]);
    // the first player's move is still remembered
    expect(second[0]?.lastMove).toHaveLength(2);
  });

  it('wraps around to the first player', () => {
    const state = makeState({
      hands: [[t(0, 0)], [t(1, 1)], [t(2, 2), t(2, 3)]],
      bag: [t(4, 4)],
      current: 2,
    });
    expect(
      play(state, 'p2', { type: 'place', tiles: [at(5, 5, t(2, 2))] }).currentPlayerIndex,
    ).toBe(0);
  });

  it('refills only as much as the bag allows', () => {
    const state = makeState({
      hands: [[t(0, 0), t(1, 1), t(2, 2)], [t(3, 3)]],
      bag: [t(4, 4)],
    });
    const next = play(state, 'p0', { type: 'place', tiles: [at(5, 5, t(0, 0))] });
    expect(next.players[0]?.hand).toHaveLength(3); // 2 left + the only tile of the bag
    expect(next.bag).toHaveLength(0);
    expect(next.phase).toBe('playing');
  });

  it('keeps playing when the bag is empty but the hand is not', () => {
    const state = makeState({ hands: [[t(0, 0), t(1, 1)], [t(2, 2)]] });
    const next = play(state, 'p0', { type: 'place', tiles: [at(5, 5, t(0, 0))] });
    expect(next.phase).toBe('playing');
    expect(next.players[0]?.hand).toEqual([t(1, 1)]);
    expect(next.currentPlayerIndex).toBe(1);
  });

  it('ends the game with the bonus when the last tile is played and the bag is empty', () => {
    const state = makeState({ hands: [[t(0, 0)], [t(1, 1), t(2, 2)]] });
    const next = play(state, 'p0', { type: 'place', tiles: [at(5, 5, t(0, 0))] });
    expect(next.phase).toBe('finished');
    // 1 point for the lone first tile + 6 bonus
    expect(next.players[0]?.score).toBe(7);
    expect(next.players[0]?.hand).toHaveLength(0);
    expect(next.currentPlayerIndex).toBe(0);
    expect(errorOf(next, 'p1', { type: 'exchange', tiles: [t(1, 1)] })).toBe('GAME_OVER');
  });

  it('follows the configured last-tile bonus', () => {
    const state = makeState({ hands: [[t(0, 0)], [t(1, 1)]] });
    const custom = { ...state, config: { ...state.config, lastTileBonus: 2 } };
    expect(
      play(custom, 'p0', { type: 'place', tiles: [at(5, 5, t(0, 0))] }).players[0]?.score,
    ).toBe(3);
  });

  it('does not end the game when the hand empties but the bag is not empty', () => {
    // Impossible in practice (the hand is refilled), but the refill must come first.
    const state = makeState({ hands: [[t(0, 0)], [t(1, 1)]], bag: [t(2, 2)] });
    const next = play(state, 'p0', { type: 'place', tiles: [at(5, 5, t(0, 0))] });
    expect(next.phase).toBe('playing');
    expect(next.players[0]?.hand).toEqual([t(2, 2)]);
  });
});

describe('applyAction: exchange', () => {
  it('swaps tiles with the bag, scores nothing and passes the turn', () => {
    const state = makeState({
      hands: [[t(0, 0), t(1, 1), t(2, 2)], [t(3, 3)]],
      bag: [t(4, 4), t(5, 5), t(1, 0)],
    });
    const next = play(state, 'p0', { type: 'exchange', tiles: [t(0, 0), t(2, 2)] });

    // drew the two tiles on top of the bag first
    expect(next.players[0]?.hand).toEqual([t(1, 1), t(4, 4), t(5, 5)]);
    expect(next.players[0]?.score).toBe(0);
    expect(next.currentPlayerIndex).toBe(1);
    // old tiles went back into the bag
    expect(countByKey(next.bag)).toEqual(countByKey([t(1, 0), t(0, 0), t(2, 2)]));
    expect(next.board).toEqual({});
  });

  it('clears the last move of the player, who laid nothing', () => {
    const state = makeState({
      hands: [[t(0, 0), t(1, 1)], [t(3, 3)]],
      bag: [t(4, 4), t(5, 5), t(1, 0)],
    });
    const placed = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, lastMove: [{ x: 1, y: 1 }] } : p)),
    };
    const next = play(placed, 'p0', { type: 'exchange', tiles: [t(0, 0)] });
    expect(next.players[0]?.lastMove).toEqual([]);
  });

  it('keeps the total of tiles unchanged', () => {
    const state = newGame(['a', 'b']);
    const current = state.players[state.currentPlayerIndex] as PlayerState;
    const next = play(state, current.id, { type: 'exchange', tiles: [current.hand[0] as Tile] });
    expect(countByKey(allTiles(next))).toEqual(countByKey(allTiles(state)));
    expect(next.bag).toHaveLength(state.bag.length);
  });

  it('is allowed when the bag holds exactly as many tiles as exchanged', () => {
    const state = makeState({ hands: [[t(0, 0), t(1, 1)], [t(3, 3)]], bag: [t(4, 4), t(5, 5)] });
    expect(errorOf(state, 'p0', { type: 'exchange', tiles: [t(0, 0), t(1, 1)] })).toBe('ok');
  });

  it('is refused when the bag holds fewer tiles than exchanged', () => {
    const state = makeState({ hands: [[t(0, 0), t(1, 1)], [t(3, 3)]], bag: [t(4, 4)] });
    expect(errorOf(state, 'p0', { type: 'exchange', tiles: [t(0, 0), t(1, 1)] })).toBe(
      'NOT_ENOUGH_IN_BAG',
    );
    const empty = makeState({ hands: [[t(0, 0)], [t(3, 3)]] });
    expect(errorOf(empty, 'p0', { type: 'exchange', tiles: [t(0, 0)] })).toBe('NOT_ENOUGH_IN_BAG');
  });

  it('refuses tiles that are not in the hand, or an empty exchange', () => {
    const state = makeState({ hands: [[t(0, 0)], [t(3, 3)]], bag: [t(4, 4)] });
    expect(errorOf(state, 'p0', { type: 'exchange', tiles: [t(5, 5)] })).toBe('TILE_NOT_IN_HAND');
    expect(errorOf(state, 'p0', { type: 'exchange', tiles: [] })).toBe('EMPTY_ACTION');
  });

  it('is deterministic', () => {
    const state = newGame(['a', 'b'], 5);
    const current = state.players[state.currentPlayerIndex] as PlayerState;
    const action = { type: 'exchange' as const, tiles: [current.hand[0] as Tile] };
    expect(play(state, current.id, action)).toEqual(play(state, current.id, action));
  });
});

describe('checkExchange', () => {
  const hand = [
    { color: 0, shape: 0 },
    { color: 1, shape: 1 },
  ];

  it('refuses an empty exchange, a tile not in the hand and a bag that is too small', () => {
    const code = (bagCount: number, tiles: typeof hand) => {
      const result = checkExchange(hand, bagCount, tiles);
      return result.ok ? 'ok' : result.error.code;
    };
    expect(code(5, [])).toBe('EMPTY_ACTION');
    expect(code(5, [{ color: 2, shape: 2 }])).toBe('TILE_NOT_IN_HAND');
    expect(code(1, hand)).toBe('NOT_ENOUGH_IN_BAG');
    expect(code(2, hand)).toBe('ok');
  });
});
