import { CONFIG_LIMITS } from '../engine/config';
import { endGame, removePlayer, skipTurn } from '../engine/admin';
import { applyAction, createGame } from '../engine/game';
import type { ErrorCode, GameError, Result } from '../engine/result';
import { checkSettings, DEFAULT_SETTINGS, type HostSettings } from '../engine/settings';
import type { Action, GameState, PlayerId } from '../engine/types';
import { viewFor } from '../engine/view';
import type { Channel } from './channel';
import { SNAPSHOT_VERSION, type HostSnapshot } from './snapshot';
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  type ClientMessage,
  type HostMessage,
  type RejectCode,
  type RosterEntry,
} from './protocol';

export interface HostOptions {
  /** Seed of the game, chosen outside the engine (which never calls `Math.random`). */
  readonly newSeed: () => number;
  /** A hard-to-guess secret that reserves a seat for its owner. */
  readonly newToken: () => string;
  /** Receives the reason when a message is refused or ignored. */
  readonly log?: (message: string) => void;
  /** A saved game to carry on: every player starts disconnected and comes back with their token. */
  readonly resume?: HostSnapshot;
  /** Called with the new snapshot each time a started game changes, to save it. */
  readonly onPersist?: (snapshot: HostSnapshot) => void;
}

const KICK_CLOSE_DELAY_MS = 1000;

export type StartResult =
  { readonly ok: true } | { readonly ok: false; readonly code: RejectCode | ErrorCode };

/** Result of a control reserved for the host. */
export type ControlResult = StartResult;

interface Seat {
  readonly id: PlayerId;
  readonly name: string;
  readonly token: string;
  readonly isHost: boolean;
  channel: Channel | undefined;
}

interface Connection {
  readonly channel: Channel;
  readonly isLocal: boolean;
  seat: Seat | undefined;
}

/**
 * The authority of a game. Clients only send intentions; the host checks them with the
 * engine, applies them, then sends each player their own view. Hands never leave this class
 * except to their owner. The host's own player is a normal client reached through
 * `addLocalConnection`, so the interface is the same for everybody.
 */
export class Host {
  private readonly connections = new Set<Connection>();
  private seats: Seat[] = [];
  private settings: HostSettings = DEFAULT_SETTINGS;
  private game: GameState | undefined;
  private seatCounter = 0;

  constructor(private readonly options: HostOptions) {
    const saved = options.resume;
    if (saved) {
      this.settings = saved.settings;
      this.seatCounter = saved.seatCounter;
      this.game = saved.game;
      this.seats = saved.seats.map((seat) => ({ ...seat, channel: undefined }));
    }
  }

  get phase(): 'lobby' | 'playing' {
    return this.game ? 'playing' : 'lobby';
  }

  /** The authoritative state, for saving. Never send it to a client. */
  get state(): GameState | undefined {
    return this.game;
  }

  /** What to save to carry on this game later. Only a started game can be saved. */
  snapshot(): HostSnapshot | undefined {
    if (!this.game) return undefined;
    return {
      v: SNAPSHOT_VERSION,
      settings: this.settings,
      seatCounter: this.seatCounter,
      seats: this.seats.map(({ id, name, token, isHost }) => ({ id, name, token, isHost })),
      game: this.game,
    };
  }

  get hostSettings(): HostSettings {
    return this.settings;
  }

  roster(): RosterEntry[] {
    return this.seats.map((seat) => ({
      id: seat.id,
      name: seat.name,
      connected: seat.channel !== undefined,
      isHost: seat.isHost,
    }));
  }

  /** Accepts a remote player's channel. It must send `join` first. */
  addConnection(channel: Channel): void {
    this.attach({ channel, isLocal: false, seat: undefined });
  }

  /** Accepts the channel of the host's own player. */
  addLocalConnection(channel: Channel): void {
    this.attach({ channel, isLocal: true, seat: undefined });
  }

  /**
   * Changes the game settings. Only possible in the lobby, and only with whole numbers: the
   * values are sent to the players, so they must survive JSON (NaN would not). Whether the
   * game can start with them is checked by `start()`.
   */
  setSettings(settings: HostSettings): boolean {
    if (this.game) return false;
    if (!Object.values(settings).every(Number.isInteger)) return false;
    this.settings = settings;
    this.broadcast();
    return true;
  }

  /** Starts the game with the players in the lobby, in order of arrival. */
  start(): StartResult {
    if (this.game) return { ok: false, code: 'GAME_ALREADY_STARTED' };
    const checked = checkSettings(this.settings, this.seats.length);
    if (!checked.ok) return { ok: false, code: checked.code };
    const created = createGame(
      checked.config,
      this.seats.map((seat) => seat.id),
      this.options.newSeed(),
    );
    if (!created.ok) return { ok: false, code: created.error.code };
    this.game = created.value;
    this.persist();
    this.broadcast();
    return { ok: true };
  }

  /**
   * Host control: passes the turn of a player who is disconnected, so the game is not stuck
   * waiting for them. Refused while that player is connected.
   */
  skipDisconnectedTurn(): ControlResult {
    const game = this.game;
    if (!game) return { ok: false, code: 'GAME_NOT_STARTED' };
    const current = game.players[game.currentPlayerIndex];
    const seat = this.seats.find((s) => s.id === current?.id);
    if (seat?.channel) return { ok: false, code: 'NOT_DISCONNECTED' };
    return this.change(skipTurn(game));
  }

  /** Host control: ends the game now. The scores stay as they are, without the last-tile bonus. */
  endGameNow(): ControlResult {
    if (!this.game) return { ok: false, code: 'GAME_NOT_STARTED' };
    return this.change(endGame(this.game));
  }

  /**
   * Host control: sends a player away. In a running game their tiles go back into the bag
   * and they leave the order of play. The host cannot exclude themselves.
   */
  kick(playerId: PlayerId): ControlResult {
    const seat = this.seats.find((s) => s.id === playerId);
    if (!seat) return { ok: false, code: 'UNKNOWN_PLAYER' };
    if (seat.isHost) return { ok: false, code: 'CANNOT_KICK_HOST' };
    if (this.game) {
      const removed = removePlayer(this.game, playerId);
      if (!removed.ok) return { ok: false, code: removed.error.code };
      this.game = removed.value;
    }
    this.seats = this.seats.filter((s) => s !== seat);
    for (const connection of this.connections) {
      if (connection.seat !== seat) continue;
      connection.seat = undefined;
      connection.channel.send({ v: PROTOCOL_VERSION, type: 'kicked' } satisfies HostMessage);
      // The player closes the link when they read the message. In case they do not, close it
      // after a delay: closing at once could cut the message short on a real connection.
      const channel = connection.channel;
      setTimeout(() => channel.close(), KICK_CLOSE_DELAY_MS);
      this.connections.delete(connection);
    }
    this.persist();
    this.broadcast();
    return { ok: true };
  }

  private change(next: Result<GameState, GameError>): ControlResult {
    if (!next.ok) return { ok: false, code: next.error.code };
    this.game = next.value;
    this.persist();
    this.broadcast();
    return { ok: true };
  }

  private attach(connection: Connection): void {
    this.connections.add(connection);
    connection.channel.onMessage((raw) => this.receive(connection, raw));
    connection.channel.onClose(() => this.disconnect(connection));
  }

  private receive(connection: Connection, raw: unknown): void {
    const parsed = parseClientMessage(raw);
    if (!parsed.ok) {
      this.options.log?.(`Ignored an invalid message: ${parsed.reason}`);
      return;
    }
    if (parsed.message.type === 'join') this.join(connection, parsed.message);
    else this.intent(connection, parsed.message.action);
  }

  private join(connection: Connection, message: Extract<ClientMessage, { type: 'join' }>): void {
    if (connection.seat) {
      this.options.log?.('Ignored a second join on the same connection');
      return;
    }
    const known = message.token
      ? this.seats.find((seat) => seat.token === message.token)
      : undefined;
    if (known) {
      this.reconnect(connection, known);
      return;
    }
    if (this.game) {
      this.reject(connection, message.token ? 'BAD_TOKEN' : 'GAME_ALREADY_STARTED');
      return;
    }
    const name = message.name.trim();
    if (this.seats.some((seat) => seat.name.toLowerCase() === name.toLowerCase())) {
      this.reject(connection, 'NAME_TAKEN');
      return;
    }
    if (this.seats.length >= CONFIG_LIMITS.players.max) {
      this.reject(connection, 'GAME_FULL');
      return;
    }
    this.seatCounter += 1;
    const seat: Seat = {
      id: `p${this.seatCounter}`,
      name,
      token: this.options.newToken(),
      isHost: connection.isLocal,
      channel: connection.channel,
    };
    this.seats.push(seat);
    connection.seat = seat;
    this.sendWelcome(seat);
    this.broadcast();
  }

  /** A player comes back with their secret token: they get their seat back. */
  private reconnect(connection: Connection, seat: Seat): void {
    const previous = seat.channel;
    seat.channel = connection.channel;
    connection.seat = seat;
    if (previous && previous !== connection.channel) {
      // The old link is replaced: detach it first so that its closing does not free the seat.
      for (const other of this.connections) {
        if (other.channel === previous) other.seat = undefined;
      }
      previous.close();
    }
    this.sendWelcome(seat);
    this.broadcast();
  }

  private intent(connection: Connection, action: Action): void {
    const seat = connection.seat;
    if (!seat) {
      this.reject(connection, 'NOT_IN_GAME');
      return;
    }
    if (!this.game) {
      this.reject(connection, 'GAME_NOT_STARTED');
      return;
    }
    const applied = applyAction(this.game, seat.id, action);
    if (!applied.ok) {
      this.reject(connection, applied.error.code);
      return;
    }
    this.game = applied.value;
    this.persist();
    this.broadcast();
  }

  private persist(): void {
    const snapshot = this.snapshot();
    if (snapshot) this.options.onPersist?.(snapshot);
  }

  private disconnect(connection: Connection): void {
    this.connections.delete(connection);
    const seat = connection.seat;
    if (!seat || seat.channel !== connection.channel) return;
    if (this.game) {
      seat.channel = undefined;
    } else {
      this.seats = this.seats.filter((other) => other !== seat);
    }
    this.broadcast();
  }

  private reject(connection: Connection, code: RejectCode): void {
    this.options.log?.(`Refused a request: ${code}`);
    connection.channel.send({ v: PROTOCOL_VERSION, type: 'rejected', code } satisfies HostMessage);
  }

  private sendWelcome(seat: Seat): void {
    seat.channel?.send({
      v: PROTOCOL_VERSION,
      type: 'welcome',
      playerId: seat.id,
      token: seat.token,
    } satisfies HostMessage);
  }

  /** Sends everybody the current lobby or their own view of the game. */
  private broadcast(): void {
    const roster = this.roster();
    for (const seat of this.seats) {
      if (!seat.channel) continue;
      seat.channel.send(this.messageFor(seat, roster));
    }
  }

  private messageFor(seat: Seat, roster: RosterEntry[]): HostMessage {
    if (this.game) {
      const view = viewFor(this.game, seat.id);
      if (view.ok) return { v: PROTOCOL_VERSION, type: 'view', view: view.value, roster };
    }
    return { v: PROTOCOL_VERSION, type: 'lobby', you: seat.id, roster, settings: this.settings };
  }
}
