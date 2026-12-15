import { getTile, isInBounds } from '../../engine/board';
import { isFirstMove } from '../../engine/placement';
import type { ErrorCode } from '../../engine/result';
import type { Action, Coord, PlayerId, Tile } from '../../engine/types';
import type { GameView } from '../../engine/view';
import type { RejectCode } from '../../net/protocol';
import { lastMoveMarks, playerColor, type LastMoveMark } from '../model/playerColors';
import { evaluateExchange, toggleIndex, type ExchangeEvaluation } from '../model/exchange';
import {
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
 * The move being built by the player in front of the screen. It works only on a `GameView`
 * (the player's own hand, the board, counts), so the same code serves the single-screen mode
 * and the network mode. All rules come from the engine; this class only keeps UI state.
 *
 * A subclass says where the view comes from and what to do with a confirmed action.
 */
export abstract class TurnStore {
  /** Where the view comes from. (A method, not a property, so the fields below can use it.) */
  protected abstract readView(): GameView;

  /**
   * Hands a confirmed action over. Returns whether it was accepted (applied locally, or sent
   * to the host). Must call `resetTurn()` once the action has taken effect.
   */
  protected abstract submit(action: Action): boolean;

  /** The game as the player in front of the screen sees it. */
  get view(): GameView {
    return this.readView();
  }

  /** True in network mode: the screen belongs to one player, who may have to wait their turn. */
  get isOnline(): boolean {
    return false;
  }

  /** Whether the player in front of the screen may play now. */
  get canAct(): boolean {
    return true;
  }

  /** Why the last action was refused, if it was. */
  get notice(): RejectCode | undefined {
    return this.lastError;
  }

  mode: TurnMode = $state('place');
  /** Tiles laid on the board this turn, not confirmed yet. */
  pending: PendingMove = $state.raw([]);
  /** Index of the selected tile in `remaining` (placing). */
  selectedIndex: number | undefined = $state();
  /** Indices of the hand tiles chosen for an exchange. */
  exchangeIndices: readonly number[] = $state.raw([]);
  /** Error of the last refused action. */
  lastError: ErrorCode | undefined = $state();

  /** The color that stands for a player (marks on the board, dot next to the name). */
  colorOf(id: PlayerId): string {
    return playerColor(this.view.players, id, this.isOnline);
  }

  /** Cells of the other players' last moves, in their color: your own move is not ringed. */
  get lastMoves(): LastMoveMark[] {
    const others = this.view.players.filter((player) => player.id !== this.view.you);
    return lastMoveMarks(others, (id) => this.colorOf(id));
  }

  /** Id of the player whose turn it is. */
  currentId: PlayerId = $derived(this.view.players[this.view.currentPlayerIndex]?.id ?? '');
  /** The tiles shown in the hand: the hand minus the tiles laid on the board. */
  remaining: Tile[] = $derived(remainingHand(this.view.hand, this.pending));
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
    evaluatePending(this.view.board, this.view.config, this.view.hand, this.pending),
  );
  exchangeTiles: Tile[] = $derived(
    this.exchangeIndices.flatMap((index) => {
      const tile = this.remaining[index];
      return tile ? [tile] : [];
    }),
  );
  exchangeEvaluation: ExchangeEvaluation = $derived(
    this.mode === 'exchange'
      ? evaluateExchange(this.view.hand, this.view.bagCount, this.exchangeTiles)
      : { status: 'empty' },
  );
  /** Exchanging needs a running game, no tile laid on the board and something in the bag. */
  canStartExchange: boolean = $derived(
    this.canAct &&
      this.view.phase === 'playing' &&
      this.pending.length === 0 &&
      this.view.bagCount > 0,
  );
  /**
   * Cells to highlight for the selected tile: only the middle of the map, as a suggestion for
   * the very first move. The cells where a tile can go are never shown: finding them is the game.
   */
  hints: Coord[] = $derived(this.computeHints());

  /** Display name of a player. Subclasses that know real names override it. */
  nameOf(id: PlayerId): string {
    return id;
  }

  private computeHints(): Coord[] {
    const tile = this.selectedTile;
    const { board, config, phase } = this.view;
    if (this.mode !== 'place' || !tile || phase === 'finished') return [];
    return this.pending.length === 0 && isFirstMove(board) ? [firstMoveHint(config)] : [];
  }

  /**
   * Click on a tile of the hand. When placing, selects it (or unselects it); when exchanging,
   * adds it to or removes it from the tiles to exchange.
   */
  selectTile(index: number): void {
    if (!this.canAct) return;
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
    if (!this.canAct || this.mode !== 'place' || this.view.phase === 'finished') return;
    if (this.pending.some((p) => sameCoord(p.coord, coord))) {
      this.pending = withoutPendingAt(this.pending, coord);
      this.selectedIndex = undefined;
      return;
    }
    const tile = this.selectedTile;
    if (!tile) return;
    if (!isInBounds(this.view.config.mapSize, coord) || getTile(this.view.board, coord)) return;
    this.pending = withPendingTile(this.pending, tile, coord);
    this.selectedIndex = undefined;
  }

  /** Takes every pending tile back to the hand. */
  undoAll(): void {
    this.pending = [];
    this.selectedIndex = undefined;
  }

  /** Confirms the move if the preview says it is valid. Returns whether it was accepted. */
  commit(): boolean {
    if (!this.canAct || this.mode !== 'place' || this.evaluation.status !== 'valid') return false;
    return this.submit({ type: 'place', tiles: this.pending });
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

  /** Confirms the exchange if the preview says it is valid. Returns whether it was accepted. */
  confirmExchange(): boolean {
    if (!this.canAct || this.mode !== 'exchange' || this.exchangeEvaluation.status !== 'valid') {
      return false;
    }
    return this.submit({ type: 'exchange', tiles: this.exchangeTiles });
  }

  /** Forgets everything built during the turn: pending tiles, selection, exchange. */
  protected resetTurn(): void {
    this.mode = 'place';
    this.pending = [];
    this.selectedIndex = undefined;
    this.exchangeIndices = [];
    this.lastError = undefined;
  }
}
