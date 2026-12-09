import type { HostSettings } from '../engine/settings';
import type { Action, PlayerId } from '../engine/types';
import type { GameView } from '../engine/view';
import type { Channel } from './channel';
import {
  PROTOCOL_VERSION,
  parseHostMessage,
  type ClientMessage,
  type RejectCode,
  type RosterEntry,
} from './protocol';

export type ClientStatus =
  /** Waiting for the host to answer. */
  | 'connecting'
  | 'lobby'
  | 'playing'
  /** The host sent this player away. */
  | 'kicked'
  /** The link to the host is closed. */
  | 'closed';

/** What a client knows. Replaced (never modified) at each change, so a UI can compare it. */
export interface ClientState {
  readonly status: ClientStatus;
  readonly playerId: PlayerId | undefined;
  /** Secret to keep in the browser, to take the seat back after a reconnection. */
  readonly token: string | undefined;
  readonly roster: readonly RosterEntry[];
  readonly settings: HostSettings | undefined;
  readonly view: GameView | undefined;
  /** Last refusal from the host; cleared by the next update that is not a refusal. */
  readonly rejection: RejectCode | undefined;
}

export interface ClientOptions {
  readonly onChange: (state: ClientState) => void;
  /** Receives the reason when a message is ignored. */
  readonly log?: (message: string) => void;
}

const INITIAL_STATE: ClientState = {
  status: 'connecting',
  playerId: undefined,
  token: undefined,
  roster: [],
  settings: undefined,
  view: undefined,
  rejection: undefined,
};

/** A player's side of the connection: it sends intentions and keeps the latest news from the host. */
export class Client {
  private current: ClientState = INITIAL_STATE;

  constructor(
    private readonly channel: Channel,
    private readonly options: ClientOptions,
  ) {
    channel.onMessage((raw) => this.receive(raw));
    channel.onClose(() => {
      if (this.current.status !== 'kicked') this.update({ status: 'closed' });
    });
  }

  get state(): ClientState {
    return this.current;
  }

  /** Asks for a seat. With the token of a previous visit, asks for the same seat back. */
  join(name: string, token?: string): void {
    this.send(
      token
        ? { v: PROTOCOL_VERSION, type: 'join', name, token }
        : { v: PROTOCOL_VERSION, type: 'join', name },
    );
  }

  /** Sends an intention. The host answers with a new view, or with a refusal. */
  sendIntent(action: Action): void {
    this.send({ v: PROTOCOL_VERSION, type: 'intent', action });
  }

  /** Closes the link on purpose. */
  leave(): void {
    this.channel.close();
    if (this.current.status !== 'closed') this.update({ status: 'closed' });
  }

  private send(message: ClientMessage): void {
    this.channel.send(message);
  }

  private update(changes: Partial<ClientState>): void {
    this.current = { ...this.current, ...changes };
    this.options.onChange(this.current);
  }

  private receive(raw: unknown): void {
    const parsed = parseHostMessage(raw);
    if (!parsed.ok) {
      this.options.log?.(`Ignored an invalid message: ${parsed.reason}`);
      return;
    }
    const message = parsed.message;
    switch (message.type) {
      case 'welcome':
        this.update({ playerId: message.playerId, token: message.token, rejection: undefined });
        return;
      case 'lobby':
        this.update({
          status: 'lobby',
          roster: message.roster,
          settings: message.settings,
          view: undefined,
          rejection: undefined,
        });
        return;
      case 'view':
        if (this.current.playerId !== undefined && message.view.you !== this.current.playerId) {
          this.options.log?.('Ignored a view meant for another player');
          return;
        }
        this.update({
          status: 'playing',
          roster: message.roster,
          view: message.view,
          rejection: undefined,
        });
        return;
      case 'rejected':
        this.update({ rejection: message.code });
        return;
      case 'kicked':
        this.update({ status: 'kicked' });
        this.channel.close();
        return;
    }
  }
}
