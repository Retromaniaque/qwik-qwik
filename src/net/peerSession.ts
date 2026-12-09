import { Peer, type DataConnection, type PeerOptions } from 'peerjs';
import { z } from 'zod';
import type { Channel } from './channel';
import { generateCode, normalizeCode, peerIdFromCode } from './gameCode';
import { PeerChannel, type DataConnectionLike } from './peerChannel';

export type ConnectErrorCode = 'GAME_NOT_FOUND' | 'INVALID_CODE' | 'NETWORK';

/** Why a connection could not be set up. The UI translates the code. */
export class ConnectError extends Error {
  constructor(readonly code: ConnectErrorCode) {
    super(code);
    this.name = 'ConnectError';
  }
}

export interface HostSession {
  /** The game code, for example `K7QM`. */
  readonly code: string;
  /** Stops accepting players and closes every connection. */
  close(): void;
}

const MAX_CODE_ATTEMPTS = 5;
/** After a reload the signalling service may still hold the old registration for a while. */
const RESUME_ATTEMPTS = 12;
const RESUME_RETRY_MS = 3_000;
const CONNECT_TIMEOUT_MS = 15_000;

const iceServersSchema = z.array(
  z.object({
    urls: z.union([z.string(), z.array(z.string())]),
    username: z.string().optional(),
    credential: z.string().optional(),
  }),
);

/**
 * Relay servers (TURN) come from the build environment: `VITE_ICE_SERVERS` holds a JSON list.
 * Without it, only the default public STUN servers are used. No secret is kept in the repository.
 */
function peerOptions(): PeerOptions {
  const raw: unknown = import.meta.env.VITE_ICE_SERVERS;
  if (typeof raw !== 'string' || raw.trim() === '') return {};
  try {
    const servers = iceServersSchema.parse(JSON.parse(raw));
    return { config: { iceServers: servers } };
  } catch {
    console.warn('VITE_ICE_SERVERS is not a valid list of ICE servers: ignored.');
    return {};
  }
}

function toLike(connection: DataConnection): DataConnectionLike {
  return {
    send: (data) => connection.send(data),
    close: () => connection.close(),
    onData: (handler) => {
      connection.on('data', handler);
    },
    onClose: (handler) => {
      connection.on('close', handler);
      connection.on('error', handler);
    },
  };
}

function isError(error: unknown, type: string): boolean {
  return typeof error === 'object' && error !== null && 'type' in error && error.type === type;
}

/** Opens a peer with the given id, or fails with the PeerJS error. */
function openPeer(id: string | undefined): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id === undefined ? new Peer(peerOptions()) : new Peer(id, peerOptions());
    peer.on('open', () => resolve(peer));
    peer.on('error', (error) => {
      peer.destroy();
      reject(error);
    });
  });
}

export interface HostSessionOptions {
  /** Take this code back (resuming a saved game) instead of drawing a new one. */
  readonly code?: string;
  readonly random?: () => number;
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Registers a game on the public signalling service and calls `onChannel` for every player
 * who connects. A new game draws a random code and tries another if it is taken. A resumed
 * game keeps its code, and waits for the previous registration to expire if needed.
 */
export async function openHostSession(
  onChannel: (channel: Channel) => void,
  options: HostSessionOptions = {},
): Promise<HostSession> {
  const attempts = options.code ? RESUME_ATTEMPTS : MAX_CODE_ATTEMPTS;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const code = options.code ?? generateCode(options.random ?? Math.random);
    let peer: Peer;
    try {
      peer = await openPeer(peerIdFromCode(code));
    } catch (error) {
      if (!isError(error, 'unavailable-id')) throw new ConnectError('NETWORK');
      if (options.code) await wait(RESUME_RETRY_MS);
      continue;
    }
    peer.on('connection', (connection) => onChannel(new PeerChannel(toLike(connection))));
    // The link to the signalling server can drop: players already connected are not affected,
    // but new ones could not find the game any more, so reconnect.
    peer.on('disconnected', () => {
      if (!peer.destroyed) peer.reconnect();
    });
    peer.on('error', (error) => console.warn('PeerJS:', error));
    return { code, close: () => peer.destroy() };
  }
  throw new ConnectError('NETWORK');
}

/** Connects to the host of a game. Resolves once the link is open. */
export async function connectToHost(rawCode: string): Promise<Channel> {
  const code = normalizeCode(rawCode);
  if (!code) throw new ConnectError('INVALID_CODE');

  let peer: Peer;
  try {
    peer = await openPeer(undefined);
  } catch {
    throw new ConnectError('NETWORK');
  }

  return new Promise<Channel>((resolve, reject) => {
    const fail = (error: ConnectError): void => {
      clearTimeout(timer);
      peer.destroy();
      reject(error);
    };
    const timer = setTimeout(() => fail(new ConnectError('NETWORK')), CONNECT_TIMEOUT_MS);
    const connection = peer.connect(peerIdFromCode(code), {
      serialization: 'json',
      reliable: true,
    });
    peer.on('error', (error) =>
      fail(new ConnectError(isError(error, 'peer-unavailable') ? 'GAME_NOT_FOUND' : 'NETWORK')),
    );
    connection.on('error', () => fail(new ConnectError('NETWORK')));
    connection.on('open', () => {
      clearTimeout(timer);
      resolve(new PeerChannel(toLike(connection), () => peer.destroy()));
    });
  });
}
