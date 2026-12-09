import type { Channel } from '../../net/channel';
import { Client, type ClientState } from '../../net/client';
import type { ControlResult, Host, StartResult } from '../../net/host';
import type { HostSettings } from '../../engine/settings';
import type { Action, PlayerId } from '../../engine/types';
import type { GameView } from '../../engine/view';
import type { RejectCode } from '../../net/protocol';
import { turnKey } from '../model/turnKey';
import { TurnStore } from './turn.svelte';

export interface OnlineSessionOptions {
  readonly channel: Channel;
  /** The player's display name. */
  readonly name: string;
  /** Token of a previous visit, to take the same seat back. */
  readonly token?: string | undefined;
  /** Present when this browser runs the game. */
  readonly host?: Host | undefined;
  /** The game code, for the invitation. */
  readonly code?: string | undefined;
  /** Called once when the session ends, to release the network. */
  readonly dispose?: (() => void) | undefined;
  /** Called when the host gives this player their secret token (to keep it for a return). */
  readonly onSeat?: ((token: string) => void) | undefined;
}

/** One player's online game, as seen by the interface: reactive state and the few actions. */
export class OnlineSession {
  state: ClientState = $state.raw() as ClientState;
  readonly host: Host | undefined;
  readonly code: string | undefined;
  private readonly client: Client;
  private readonly dispose: (() => void) | undefined;
  private left = false;

  constructor(options: OnlineSessionOptions) {
    this.host = options.host;
    this.code = options.code;
    this.dispose = options.dispose;
    this.client = new Client(options.channel, {
      onChange: (state) => {
        const newToken = state.token !== undefined && state.token !== this.state.token;
        this.state = state;
        if (newToken && state.token !== undefined) options.onSeat?.(state.token);
      },
      log: (message) => console.warn(message),
    });
    this.state = this.client.state;
    this.client.join(options.name, options.token);
  }

  /** True once the player left on purpose (as opposed to a connection that dropped). */
  get hasLeft(): boolean {
    return this.left;
  }

  get isHost(): boolean {
    return this.host !== undefined;
  }

  nameOf(id: PlayerId): string {
    return this.state.roster.find((player) => player.id === id)?.name ?? id;
  }

  sendIntent(action: Action): void {
    this.client.sendIntent(action);
  }

  /** Host only: starts the game with the players present. */
  start(): StartResult {
    return this.host ? this.host.start() : { ok: false, code: 'NOT_HOST' };
  }

  /** Host only: sends a player away (from the lobby or from a running game). */
  kick(id: PlayerId): ControlResult {
    return this.host ? this.host.kick(id) : { ok: false, code: 'NOT_HOST' };
  }

  /** Host only: passes the turn of a player who is disconnected. */
  skipDisconnectedTurn(): ControlResult {
    return this.host ? this.host.skipDisconnectedTurn() : { ok: false, code: 'NOT_HOST' };
  }

  /** Host only: ends the game now, with the scores as they are. */
  endGame(): ControlResult {
    return this.host ? this.host.endGameNow() : { ok: false, code: 'NOT_HOST' };
  }

  /** Host only: changes the game settings (in the lobby). */
  setSettings(settings: HostSettings): void {
    this.host?.setSettings(settings);
  }

  leave(): void {
    this.left = true;
    this.client.leave();
    this.dispose?.();
  }
}

/** The turn of the player in front of the screen, in network mode. */
export class OnlineStore extends TurnStore {
  private lastKey: string | undefined;

  constructor(private readonly session: OnlineSession) {
    super();
  }

  protected readView(): GameView {
    const view = this.session.state.view;
    if (!view) throw new Error('The game has not started');
    return view;
  }

  override get isOnline(): boolean {
    return true;
  }

  override get canAct(): boolean {
    const view = this.view;
    return view.phase === 'playing' && view.players[view.currentPlayerIndex]?.id === view.you;
  }

  override get notice(): RejectCode | undefined {
    return this.session.state.rejection;
  }

  override nameOf(id: PlayerId): string {
    return this.session.nameOf(id);
  }

  /**
   * To call whenever the session state changes: once the game has moved on (the move was
   * accepted, or somebody else played), the move being built is forgotten. Updates that only
   * change who is connected leave it alone.
   */
  refresh(): void {
    const view = this.session.state.view;
    if (!view) return;
    const key = turnKey(view);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.resetTurn();
  }

  protected submit(action: Action): boolean {
    this.session.sendIntent(action);
    return true;
  }
}
