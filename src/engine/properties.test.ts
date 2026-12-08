import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createTiles } from './bag';
import { getTile, isInBounds, lineThrough } from './board';
import { DEFAULT_CONFIG, type GameConfig } from './config';
import { applyAction, createGame } from './game';
import { isValidLine } from './lines';
import { checkPlacement, isFirstMove, playableCells } from './placement';
import { initialRngState, nextInt, shuffle } from './rng';
import type { Action, GameState, PlacedTile, PlayerId, Tile } from './types';
import { viewFor } from './view';

// ---------------------------------------------------------------------------
// A random player used to play whole games. It lives in the tests only.
// ---------------------------------------------------------------------------

class Dice {
  constructor(public state: number) {}

  int(maxExclusive: number): number {
    const roll = nextInt(this.state, maxExclusive);
    this.state = roll.rngState;
    return roll.value;
  }

  shuffled<T>(items: readonly T[]): T[] {
    const result = shuffle(items, this.state);
    this.state = result.rngState;
    return result.value;
  }
}

function pick<T>(items: readonly T[], dice: Dice): T {
  return items[dice.int(items.length)] as T;
}

function neighborsOf(coord: { x: number; y: number }): { x: number; y: number }[] {
  return [
    { x: coord.x - 1, y: coord.y },
    { x: coord.x + 1, y: coord.y },
    { x: coord.x, y: coord.y - 1 },
    { x: coord.x, y: coord.y + 1 },
  ];
}

/** Adds more tiles to a valid move, as long as the result stays valid. */
function growMove(
  state: GameState,
  hand: readonly Tile[],
  first: PlacedTile,
  dice: Dice,
): PlacedTile[] {
  let placed = [first];
  while (dice.int(3) !== 0) {
    const options: PlacedTile[] = [];
    for (const tile of hand) {
      for (const p of placed) {
        for (const coord of neighborsOf(p.coord)) {
          if (
            getTile(state.board, coord) ||
            placed.some((q) => q.coord.x === coord.x && q.coord.y === coord.y)
          )
            continue;
          const candidate = { coord, tile };
          if (checkPlacement(state.board, state.config, hand, [...placed, candidate]).ok) {
            options.push(candidate);
          }
        }
      }
    }
    if (options.length === 0) break;
    placed = [...placed, pick(options, dice)];
  }
  return placed;
}

function choosePlacement(
  state: GameState,
  hand: readonly Tile[],
  dice: Dice,
): PlacedTile[] | undefined {
  if (isFirstMove(state.board)) {
    const coord = { x: dice.int(state.config.mapSize), y: dice.int(state.config.mapSize) };
    return growMove(state, hand, { coord, tile: pick(hand, dice) }, dice);
  }
  const singles: PlacedTile[] = [];
  const seen = new Set<string>();
  for (const tile of hand) {
    const key = `${tile.color}-${tile.shape}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const coord of playableCells(state.board, state.config, tile))
      singles.push({ coord, tile });
  }
  if (singles.length === 0) return undefined;
  return growMove(state, hand, pick(singles, dice), dice);
}

function chooseAction(state: GameState, dice: Dice): Action | undefined {
  const player = state.players[state.currentPlayerIndex];
  if (!player) return undefined;
  const placement = choosePlacement(state, player.hand, dice);
  if (placement) return { type: 'place', tiles: placement };
  if (state.bag.length === 0) return undefined; // no move at all: the game is stuck
  const count = 1 + dice.int(Math.min(state.bag.length, player.hand.length));
  return { type: 'exchange', tiles: dice.shuffled(player.hand).slice(0, count) };
}

// ---------------------------------------------------------------------------
// Invariants
// ---------------------------------------------------------------------------

function countByKey(tiles: readonly Tile[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const tile of tiles) {
    const key = `${tile.color}-${tile.shape}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function allTiles(state: GameState): Tile[] {
  return [...state.players.flatMap((p) => p.hand), ...state.bag, ...Object.values(state.board)];
}

function expectBoardLinesValid(state: GameState): void {
  for (const key of Object.keys(state.board)) {
    const [x, y] = key.split(',').map(Number) as [number, number];
    expect(isInBounds(state.config.mapSize, { x, y })).toBe(true);
    for (const direction of ['horizontal', 'vertical'] as const) {
      const line = lineThrough(state.board, { x, y }, direction).map((p) => p.tile);
      expect(isValidLine(line)).toBe(true);
    }
  }
}

function expectInvariants(state: GameState, before: GameState | undefined): void {
  // No tile is ever created or lost.
  expect(countByKey(allTiles(state))).toEqual(countByKey(createTiles(state.config)));
  // No invalid line, nothing outside the map.
  expectBoardLinesValid(state);
  // Hands never exceed the configured size.
  for (const player of state.players) {
    expect(player.hand.length).toBeLessThanOrEqual(state.config.handSize);
  }
  // Scores never go down.
  if (before) {
    state.players.forEach((player, index) => {
      expect(player.score).toBeGreaterThanOrEqual(before.players[index]?.score ?? 0);
    });
  }
  // A finished game means an empty bag and a player with no tile left.
  if (state.phase === 'finished') {
    expect(state.bag).toHaveLength(0);
    expect(state.players.some((p) => p.hand.length === 0)).toBe(true);
  }
}

interface Simulation {
  readonly initial: GameState;
  readonly final: GameState;
  readonly actions: readonly { playerId: PlayerId; action: Action }[];
  readonly stuck: boolean;
}

const MAX_TURNS = 1500;

/** Playing whole games takes a few seconds: give these tests more than Vitest's default 5 s. */
const SLOW = 60_000;

function simulate(config: GameConfig, playerCount: number, seed: number): Simulation {
  const ids = Array.from({ length: playerCount }, (_, i) => `p${i}`);
  const created = createGame(config, ids, seed);
  if (!created.ok) throw new Error(`createGame failed: ${created.error.code}`);

  const dice = new Dice(initialRngState(seed + 1));
  const actions: { playerId: PlayerId; action: Action }[] = [];
  let state = created.value;
  expectInvariants(state, undefined);

  for (let turn = 0; turn < MAX_TURNS && state.phase === 'playing'; turn++) {
    const action = chooseAction(state, dice);
    if (!action) return { initial: created.value, final: state, actions, stuck: true };
    const playerId = (state.players[state.currentPlayerIndex] as { id: PlayerId }).id;
    const result = applyAction(state, playerId, action);
    expect(result.ok).toBe(true);
    if (!result.ok) break;
    actions.push({ playerId, action });
    expectInvariants(result.value, state);
    state = result.value;
  }
  return { initial: created.value, final: state, actions, stuck: false };
}

const gameParams = fc.record({
  players: fc.integer({ min: 2, max: 4 }),
  copies: fc.integer({ min: 2, max: 3 }),
  handSize: fc.integer({ min: 4, max: 6 }),
  halfMap: fc.integer({ min: 8, max: 30 }),
  seed: fc.integer(),
});

function configOf(p: { copies: number; handSize: number; halfMap: number }): GameConfig {
  return { ...DEFAULT_CONFIG, copies: p.copies, handSize: p.handSize, mapSize: p.halfMap * 2 };
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

describe('random games', () => {
  it(
    'never create or lose a tile, never form an invalid line, never lower a score',
    () => {
      fc.assert(
        fc.property(gameParams, (p) => {
          simulate(configOf(p), p.players, p.seed); // invariants are checked after every move
        }),
        { numRuns: 15 },
      );
    },
    SLOW,
  );

  it(
    'are replayed identically from config, seed and the list of actions',
    () => {
      fc.assert(
        fc.property(gameParams, (p) => {
          const config = configOf(p);
          const first = simulate(config, p.players, p.seed);
          expect(simulate(config, p.players, p.seed).final).toEqual(first.final);

          const ids = first.initial.players.map((player) => player.id);
          const replayed = createGame(config, ids, p.seed);
          expect(replayed.ok).toBe(true);
          if (!replayed.ok) return;
          let state = replayed.value;
          for (const { playerId, action } of first.actions) {
            const result = applyAction(state, playerId, action);
            expect(result.ok).toBe(true);
            if (!result.ok) return;
            state = result.value;
          }
          expect(state).toEqual(first.final);
        }),
        { numRuns: 8 },
      );
    },
    SLOW,
  );

  it(
    'keep views consistent with the real state',
    () => {
      fc.assert(
        fc.property(gameParams, (p) => {
          const { final } = simulate(configOf(p), p.players, p.seed);
          const views = final.players.map((player) => {
            const result = viewFor(final, player.id);
            if (!result.ok) throw new Error(result.error.code);
            return result.value;
          });
          for (const view of views) {
            const counted =
              view.players.reduce((sum, player) => sum + player.handCount, 0) +
              view.bagCount +
              Object.keys(view.board).length;
            expect(counted).toBe(createTiles(final.config).length);
          }
        }),
        { numRuns: 8 },
      );
    },
    SLOW,
  );

  it(
    'usually run to the end on the default config, with the last-tile bonus',
    () => {
      let finished = 0;
      for (let seed = 0; seed < 10; seed++) {
        const { final, stuck } = simulate(DEFAULT_CONFIG, 3, seed);
        if (final.phase === 'finished') {
          finished++;
          expect(stuck).toBe(false);
          expect(final.players.some((p) => p.hand.length === 0)).toBe(true);
        }
      }
      expect(finished).toBeGreaterThanOrEqual(5);
    },
    SLOW,
  );
});

describe('arbitrary actions', () => {
  const tile = fc.record({
    color: fc.integer({ min: -1, max: 7 }),
    shape: fc.integer({ min: -1, max: 7 }),
  });
  const placed = fc.record({
    coord: fc.record({ x: fc.integer({ min: -3, max: 63 }), y: fc.integer({ min: -3, max: 63 }) }),
    tile,
  });
  const action: fc.Arbitrary<Action> = fc.oneof(
    fc.record({ type: fc.constant('place' as const), tiles: fc.array(placed, { maxLength: 5 }) }),
    fc.record({ type: fc.constant('exchange' as const), tiles: fc.array(tile, { maxLength: 5 }) }),
  );

  it('never throw, and never change the state when refused', () => {
    const created = createGame(DEFAULT_CONFIG, ['a', 'b'], 7);
    if (!created.ok) throw new Error(created.error.code);
    const state = created.value;
    const current = (state.players[state.currentPlayerIndex] as { id: PlayerId }).id;
    const snapshot = JSON.stringify(state);

    fc.assert(
      fc.property(fc.constantFrom(current, 'a', 'b', 'nobody'), action, (playerId, act) => {
        const result = applyAction(state, playerId, act);
        expect(JSON.stringify(state)).toBe(snapshot);
        if (result.ok) expectInvariants(result.value, state);
      }),
      { numRuns: 500 },
    );
  });

  it('mostly come from the hand: random actions built from the hand are checked too', () => {
    // Placing tiles taken from the real hand at random cells: accepted moves keep every invariant.
    const created = createGame(DEFAULT_CONFIG, ['a', 'b'], 11);
    if (!created.ok) throw new Error(created.error.code);
    const state = created.value;
    const player = state.players[state.currentPlayerIndex];
    if (!player) throw new Error('no current player');

    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            i: fc.nat(player.hand.length - 1),
            x: fc.integer({ min: 25, max: 35 }),
            y: fc.integer({ min: 25, max: 35 }),
          }),
          { minLength: 1, maxLength: 4 },
        ),
        (picks) => {
          const tiles = picks.map(({ i, x, y }) => ({
            coord: { x, y },
            tile: player.hand[i] as Tile,
          }));
          const result = applyAction(state, player.id, { type: 'place', tiles });
          if (result.ok) expectInvariants(result.value, state);
        },
      ),
      { numRuns: 500 },
    );
  });
});
