import { validateConfig, type GameConfig } from './config';
import { createBag, drawTiles, returnTiles } from './bag';
import { handHolds, removeFromHand } from './hand';
import { longestLine } from './lines';
import { checkPlacement } from './placement';
import { err, ok, type GameError, type Result } from './result';
import { initialRngState, nextInt } from './rng';
import { scoreMove } from './scoring';
import type { Action, GameState, PlayerId, PlayerState, Tile } from './types';

/**
 * Picks who starts: the player who can form the longest valid line with their hand.
 * Ties are broken at random with the seeded generator.
 */
function chooseStarter(
  hands: readonly (readonly Tile[])[],
  rngState: number,
): { index: number; rngState: number } {
  const lengths = hands.map(longestLine);
  const best = Math.max(...lengths);
  const tied = lengths.flatMap((length, index) => (length === best ? [index] : []));
  const roll = nextInt(rngState, tied.length);
  return { index: tied[roll.value] ?? 0, rngState: roll.rngState };
}

/** Starts a game: shuffles the bag, deals the hands and picks the first player. */
export function createGame(
  config: GameConfig,
  playerIds: readonly PlayerId[],
  seed: number,
): Result<GameState, GameError> {
  const valid = validateConfig(config, playerIds.length);
  if (!valid.ok) return valid;
  if (new Set(playerIds).size !== playerIds.length) return err('DUPLICATE_PLAYER');

  const shuffled = createBag(config, initialRngState(seed));
  let bag: readonly Tile[] = shuffled.value;
  const players: PlayerState[] = [];
  for (const id of playerIds) {
    const draw = drawTiles(bag, config.handSize);
    bag = draw.bag;
    players.push({ id, hand: draw.drawn, score: 0, lastMove: [] });
  }

  const starter = chooseStarter(
    players.map((p) => p.hand),
    shuffled.rngState,
  );
  return ok({
    config,
    players,
    board: {},
    bag,
    currentPlayerIndex: starter.index,
    phase: 'playing',
    rngState: starter.rngState,
  });
}

function replaceCurrentPlayer(state: GameState, player: PlayerState): PlayerState[] {
  return state.players.map((p, index) => (index === state.currentPlayerIndex ? player : p));
}

function nextPlayerIndex(state: GameState): number {
  return (state.currentPlayerIndex + 1) % state.players.length;
}

function applyPlace(
  state: GameState,
  current: PlayerState,
  action: Extract<Action, { type: 'place' }>,
): Result<GameState, GameError> {
  const checked = checkPlacement(state.board, state.config, current.hand, action.tiles);
  if (!checked.ok) return checked;

  const points = scoreMove(checked.value, action.tiles, state.config);
  const remaining = removeFromHand(
    current.hand,
    action.tiles.map((p) => p.tile),
  );
  const draw = drawTiles(state.bag, state.config.handSize - remaining.length);
  const hand = [...remaining, ...draw.drawn];

  // Bag empty and last tile played: the game ends and the player gets the bonus.
  const finished = draw.bag.length === 0 && hand.length === 0;
  const bonus = finished ? state.config.lastTileBonus : 0;

  return ok({
    ...state,
    board: checked.value,
    bag: draw.bag,
    players: replaceCurrentPlayer(state, {
      ...current,
      hand,
      score: current.score + points + bonus,
      lastMove: action.tiles.map((placed) => placed.coord),
    }),
    currentPlayerIndex: finished ? state.currentPlayerIndex : nextPlayerIndex(state),
    phase: finished ? 'finished' : 'playing',
  });
}

/**
 * Whether a player holding `hand` may exchange `tiles` when the bag holds `bagCount` tiles.
 * Needs no full game state, so a client holding only its view can run the same check.
 */
export function checkExchange(
  hand: readonly Tile[],
  bagCount: number,
  tiles: readonly Tile[],
): Result<true, GameError> {
  if (tiles.length === 0) return err('EMPTY_ACTION');
  if (!handHolds(hand, tiles)) return err('TILE_NOT_IN_HAND');
  if (bagCount < tiles.length) return err('NOT_ENOUGH_IN_BAG');
  return ok(true);
}

function applyExchange(
  state: GameState,
  current: PlayerState,
  action: Extract<Action, { type: 'exchange' }>,
): Result<GameState, GameError> {
  const checked = checkExchange(current.hand, state.bag.length, action.tiles);
  if (!checked.ok) return checked;

  // Draw first, then put the old tiles back, so a player can never draw their own tiles again.
  const draw = drawTiles(state.bag, action.tiles.length);
  const returned = returnTiles(draw.bag, action.tiles, state.rngState);
  const hand = [...removeFromHand(current.hand, action.tiles), ...draw.drawn];

  return ok({
    ...state,
    bag: returned.value,
    rngState: returned.rngState,
    players: replaceCurrentPlayer(state, { ...current, hand, lastMove: [] }),
    currentPlayerIndex: nextPlayerIndex(state),
  });
}

/**
 * Applies one action of a player. Pure: returns the new state or a typed error,
 * and never throws for an invalid action.
 */
export function applyAction(
  state: GameState,
  playerId: PlayerId,
  action: Action,
): Result<GameState, GameError> {
  if (state.phase === 'finished') return err('GAME_OVER');
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId) return err('NOT_YOUR_TURN');

  return action.type === 'place'
    ? applyPlace(state, current, action)
    : applyExchange(state, current, action);
}
