import { getTile } from './board';
import { applyAction, createGame } from './game';
import { checkPlacement, isFirstMove, playableCells } from './placement';
import { initialRngState, nextInt, shuffle } from './rng';
import type { GameConfig } from './config';
import type { Action, Coord, GameState, PlacedTile, PlayerId, Tile } from './types';

/**
 * A player that picks valid moves at random. Used by tests (random games) and by development
 * pages that need a realistic board. It is a deterministic function of the generator state,
 * like the rest of the engine.
 */

/** Small helper to draw several random numbers in a row from a generator state. */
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

  pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)] as T;
  }
}

function neighborsOf(coord: Coord): Coord[] {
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
          const taken =
            getTile(state.board, coord) ||
            placed.some((q) => q.coord.x === coord.x && q.coord.y === coord.y);
          if (taken) continue;
          const candidate = { coord, tile };
          if (checkPlacement(state.board, state.config, hand, [...placed, candidate]).ok) {
            options.push(candidate);
          }
        }
      }
    }
    if (options.length === 0) break;
    placed = [...placed, dice.pick(options)];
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
    return growMove(state, hand, { coord, tile: dice.pick(hand) }, dice);
  }
  const singles: PlacedTile[] = [];
  const seen = new Set<string>();
  for (const tile of hand) {
    const key = `${tile.color}-${tile.shape}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const coord of playableCells(state.board, state.config, tile)) {
      singles.push({ coord, tile });
    }
  }
  if (singles.length === 0) return undefined;
  return growMove(state, hand, dice.pick(singles), dice);
}

export interface RandomChoice {
  readonly action: Action;
  readonly rngState: number;
}

/**
 * A random valid action for the current player: a placement when one exists, otherwise an
 * exchange. Returns undefined when the player has no move at all (empty bag, nothing playable).
 */
export function chooseRandomAction(state: GameState, rngState: number): RandomChoice | undefined {
  const player = state.players[state.currentPlayerIndex];
  if (!player) return undefined;
  const dice = new Dice(rngState);

  const placement = choosePlacement(state, player.hand, dice);
  if (placement) return { action: { type: 'place', tiles: placement }, rngState: dice.state };
  if (state.bag.length === 0) return undefined;

  const count = 1 + dice.int(Math.min(state.bag.length, player.hand.length));
  const tiles = dice.shuffled(player.hand).slice(0, count);
  return { action: { type: 'exchange', tiles }, rngState: dice.state };
}

/**
 * Plays up to `maxTurns` random turns of a new game, or until `until` is true for the state.
 * Handy to get a realistic board, or a game that is nearly over.
 */
export function playRandomGame(
  config: GameConfig,
  playerIds: readonly PlayerId[],
  seed: number,
  maxTurns: number,
  until?: (state: GameState) => boolean,
): GameState {
  const created = createGame(config, playerIds, seed);
  if (!created.ok) throw new Error(`createGame failed: ${created.error.code}`);

  let state = created.value;
  let rngState = initialRngState(seed + 1);
  for (let turn = 0; turn < maxTurns && state.phase === 'playing'; turn++) {
    if (until?.(state)) break;
    const choice = chooseRandomAction(state, rngState);
    if (!choice) break;
    rngState = choice.rngState;
    const player = state.players[state.currentPlayerIndex] as { id: PlayerId };
    const result = applyAction(state, player.id, choice.action);
    if (!result.ok) break;
    state = result.value;
  }
  return state;
}
