import { applyAction } from '../../engine/game';
import type { Action, GameState, PlayerState } from '../../engine/types';
import { viewFor, type GameView } from '../../engine/view';
import { TurnStore } from './turn.svelte';

export type { TurnMode } from './turn.svelte';

/**
 * Single-screen mode: the game state lives here, and the players pass the computer around.
 * The view is always the one of the player whose turn it is. All rules come from the engine.
 */
export class GameStore extends TurnStore {
  state: GameState = $state.raw() as GameState;
  /**
   * The hand stays hidden until the player who is about to play says so, so that the
   * previous player's hand is never left on screen.
   */
  handHidden: boolean = $state(true);

  current: PlayerState = $derived(this.state.players[this.state.currentPlayerIndex] as PlayerState);
  private readonly currentView: GameView = $derived.by(() => {
    const view = viewFor(this.state, this.current.id);
    if (!view.ok) throw new Error(view.error.code);
    return view.value;
  });

  protected readView(): GameView {
    return this.currentView;
  }

  constructor(initial: GameState) {
    super();
    this.state = initial;
  }

  /** The player in front of the screen shows their hand. */
  revealHand(): void {
    this.handHidden = false;
  }

  protected submit(action: Action): boolean {
    const result = applyAction(this.state, this.current.id, action);
    if (!result.ok) {
      this.lastError = result.error.code;
      return false;
    }
    this.state = result.value;
    this.handHidden = true;
    this.resetTurn();
    return true;
  }
}
