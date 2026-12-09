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

/**
 * Registers a new game on the public signalling service and calls `onChannel` for every
 * player who connects. The code is drawn at random; if it is already taken, another is tried.
 */
export async function openHostSession(
  onChannel: (channel: Channel) => void,
  random: () => number = Math.random,
): Promise<HostSession> {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = generateCode(random);
    let peer: Peer;
    try {
      peer = await openPeer(peerIdFromCode(code));
    } catch (error) {
      if (isError(error, 'unavailable-id')) continue;
      throw new ConnectError('NETWORK');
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
