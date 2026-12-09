import { getTile, isInBounds } from '../../engine/board';
import { applyAction } from '../../engine/game';
import { isFirstMove } from '../../engine/placement';
import type { ErrorCode } from '../../engine/result';
import type { Coord, GameState, PlayerState, Tile } from '../../engine/types';
import { evaluateExchange, toggleIndex, type ExchangeEvaluation } from '../model/exchange';
import {
  candidateCells,
  evaluatePending,
  firstMoveHint,
  remainingHand,
  sameCoord,
  withPendingTile,
  withoutPendingAt,
  type Evaluation,
  type PendingMove,
} from '../model/pendingMove';

/** What the current player is doing: laying tiles on the board, or choosing tiles to exchange. */
export type TurnMode = 'place' | 'exchange';

/**
 * Game state for the single-screen mode, plus the move being built by the current player.
 * All rules come from the engine; this class only keeps the UI state (selection, pending tiles).
 */
export class GameStore {
  state: GameState = $state.raw() as GameState;
  mode: TurnMode = $state('place');
  /**
   * Single-screen mode: the hand stays hidden until the player who is about to play says
   * so, so that the previous player's hand is never left on screen.
   */
  handHidden: boolean = $state(true);
  /** Tiles laid on the board this turn, not confirmed yet. */
  pending: PendingMove = $state.raw([]);
  /** Index of the selected tile in `remaining` (placing). */
  selectedIndex: number | undefined = $state();
  /** Indices of the hand tiles chosen for an exchange. */
  exchangeIndices: readonly number[] = $state.raw([]);
  /** Error of the last refused confirmation (should not happen: the preview prevents it). */
  lastError: ErrorCode | undefined = $state();

  current: PlayerState = $derived(this.state.players[this.state.currentPlayerIndex] as PlayerState);
  /** The tiles shown in the hand: the hand minus the tiles laid on the board. */
  remaining: Tile[] = $derived(remainingHand(this.current.hand, this.pending));
  selectedTile: Tile | undefined = $derived(
    this.selectedIndex === undefined ? undefined : this.remaining[this.selectedIndex],
  );
  /** Highlighted tiles of the hand, whatever the mode. */
  selectedIndices: readonly number[] = $derived(
    this.mode === 'exchange'
      ? this.exchangeIndices
      : this.selectedIndex === undefined
        ? []
        : [this.selectedIndex],
  );
  evaluation: Evaluation = $derived(
    evaluatePending(this.state.board, this.state.config, this.current.hand, this.pending),
  );
  exchangeTiles: Tile[] = $derived(
    this.exchangeIndices.flatMap((index) => {
      const tile = this.remaining[index];
      return tile ? [tile] : [];
    }),
  );
  exchangeEvaluation: ExchangeEvaluation = $derived(
    this.mode === 'exchange'
      ? evaluateExchange(this.state, this.current.id, this.exchangeTiles)
      : { status: 'empty' },
  );
  /** Exchanging needs a running game, no tile laid on the board and something in the bag. */
  canStartExchange: boolean = $derived(
    this.state.phase === 'playing' && this.pending.length === 0 && this.state.bag.length > 0,
  );
  /** Cells to highlight for the selected tile. */
  hints: Coord[] = $derived(this.computeHints());

  constructor(initial: GameState) {
    this.state = initial;
  }

  private computeHints(): Coord[] {
    const tile = this.selectedTile;
    if (this.mode !== 'place' || !tile || this.state.phase === 'finished') return [];
    if (this.pending.length === 0 && isFirstMove(this.state.board)) {
      return [firstMoveHint(this.state.config)];
    }
    return candidateCells(
      this.state.board,
      this.state.config,
      this.current.hand,
      this.pending,
      tile,
    );
  }

  /**
   * Click on a tile of the hand. When placing, selects it (or unselects it); when exchanging,
   * adds it to or removes it from the tiles to exchange.
   */
  selectTile(index: number): void {
    if (this.mode === 'exchange') {
      this.exchangeIndices = toggleIndex(this.exchangeIndices, index);
      return;
    }
    this.selectedIndex = this.selectedIndex === index ? undefined : index;
  }

  /**
   * Click on a cell: takes back the pending tile that is there, or lays the selected tile
   * (anywhere free on the map; the preview tells whether the move is valid).
   */
  clickCell(coord: Coord): void {
    if (this.mode !== 'place' || this.state.phase === 'finished') return;
    if (this.pending.some((p) => sameCoord(p.coord, coord))) {
      this.pending = withoutPendingAt(this.pending, coord);
      this.selectedIndex = undefined;
      return;
    }
    const tile = this.selectedTile;
    if (!tile) return;
    if (!isInBounds(this.state.config.mapSize, coord) || getTile(this.state.board, coord)) return;
    this.pending = withPendingTile(this.pending, tile, coord);
    this.selectedIndex = undefined;
  }

  /** Takes every pending tile back to the hand. */
  undoAll(): void {
    this.pending = [];
    this.selectedIndex = undefined;
  }

  /** Confirms the move if the preview says it is valid. Returns whether it was applied. */
  commit(): boolean {
    if (this.mode !== 'place' || this.evaluation.status !== 'valid') return false;
    const result = applyAction(this.state, this.current.id, { type: 'place', tiles: this.pending });
    if (!result.ok) {
      this.lastError = result.error.code;
      return false;
    }
    this.endTurnWith(result.value);
    return true;
  }

  /** The player in front of the screen shows their hand. */
  revealHand(): void {
    this.handHidden = false;
  }

  /** Switches to the exchange mode, if an exchange is possible right now. */
  startExchange(): void {
    if (!this.canStartExchange) return;
    this.mode = 'exchange';
    this.selectedIndex = undefined;
    this.exchangeIndices = [];
  }

  /** Goes back to placing tiles, forgetting the tiles chosen for the exchange. */
  cancelExchange(): void {
    this.mode = 'place';
    this.exchangeIndices = [];
  }

  /** Confirms the exchange if the preview says it is valid. Returns whether it was applied. */
  confirmExchange(): boolean {
    if (this.mode !== 'exchange' || this.exchangeEvaluation.status !== 'valid') return false;
    const result = applyAction(this.state, this.current.id, {
      type: 'exchange',
      tiles: this.exchangeTiles,
    });
    if (!result.ok) {
      this.lastError = result.error.code;
      return false;
    }
    this.endTurnWith(result.value);
    return true;
  }

  private endTurnWith(next: GameState): void {
    this.state = next;
    this.handHidden = true;
    this.mode = 'place';
    this.pending = [];
    this.selectedIndex = undefined;
    this.exchangeIndices = [];
    this.lastError = undefined;
  }
}
