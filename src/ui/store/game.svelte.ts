import { getTile, isInBounds } from '../../engine/board';
import { applyAction } from '../../engine/game';
import type { ErrorCode } from '../../engine/result';
import type { Coord, GameState, PlayerState, Tile } from '../../engine/types';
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
import { isFirstMove } from '../../engine/placement';

/**
 * Game state for the single-screen mode, plus the move being built by the current player.
 * All rules come from the engine; this class only keeps the UI state (selection, pending tiles).
 */
export class GameStore {
  state: GameState = $state.raw() as GameState;
  /** Tiles laid on the board this turn, not confirmed yet. */
  pending: PendingMove = $state.raw([]);
  /** Index of the selected tile in `remaining`. */
  selectedIndex: number | undefined = $state();
  /** Error of the last refused confirmation (should not happen: the preview prevents it). */
  lastError: ErrorCode | undefined = $state();

  current: PlayerState = $derived(this.state.players[this.state.currentPlayerIndex] as PlayerState);
  remaining: Tile[] = $derived(remainingHand(this.current.hand, this.pending));
  selectedTile: Tile | undefined = $derived(
    this.selectedIndex === undefined ? undefined : this.remaining[this.selectedIndex],
  );
  evaluation: Evaluation = $derived(
    evaluatePending(this.state.board, this.state.config, this.current.hand, this.pending),
  );
  /** Cells to highlight for the selected tile. */
  hints: Coord[] = $derived(this.computeHints());

  constructor(initial: GameState) {
    this.state = initial;
  }

  private computeHints(): Coord[] {
    const tile = this.selectedTile;
    if (!tile || this.state.phase === 'finished') return [];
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

  /** Selects a tile of the hand, or unselects it when it is already selected. */
  selectTile(index: number): void {
    this.selectedIndex = this.selectedIndex === index ? undefined : index;
  }

  /**
   * Click on a cell: takes back the pending tile that is there, or lays the selected tile
   * (anywhere free on the map; the preview tells whether the move is valid).
   */
  clickCell(coord: Coord): void {
    if (this.state.phase === 'finished') return;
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
    if (this.evaluation.status !== 'valid') return false;
    const result = applyAction(this.state, this.current.id, { type: 'place', tiles: this.pending });
    if (!result.ok) {
      this.lastError = result.error.code;
      return false;
    }
    this.state = result.value;
    this.pending = [];
    this.selectedIndex = undefined;
    this.lastError = undefined;
    return true;
  }
}
