import { createMemoryChannelPair } from '../../net/channel';
import { Host } from '../../net/host';
import { connectToHost, openHostSession } from '../../net/peerSession';
import { OnlineSession } from './online.svelte';
import { saveHostRecord, saveSeatRecord, type HostRecord } from './saved';

/**
 * Creates a game on the public signalling service; this browser becomes its host and a player.
 * With a saved game, carries it on instead: same code, same players, same state.
 */
export async function hostOnline(name: string, resume?: HostRecord): Promise<OnlineSession> {
  let code = resume?.code ?? '';
  const host = new Host({
    // The seed is chosen here, outside the engine, which never calls Math.random().
    newSeed: () => Math.floor(Math.random() * 2 ** 31),
    newToken: () => crypto.randomUUID(),
    log: (message) => console.warn(message),
    ...(resume ? { resume: resume.snapshot } : {}),
    onPersist: (snapshot) => saveHostRecord({ code, snapshot }),
  });
  const hosting = await openHostSession(
    (channel) => host.addConnection(channel),
    resume ? { code: resume.code } : {},
  );
  code = hosting.code;
  // The host plays through an in-memory link to itself, like any other client.
  const [hostEnd, clientEnd] = createMemoryChannelPair();
  host.addLocalConnection(hostEnd);
  const ownSeat = resume?.snapshot.seats.find((seat) => seat.isHost);
  return new OnlineSession({
    channel: clientEnd,
    name: ownSeat?.name ?? name,
    token: ownSeat?.token,
    host,
    code,
    dispose: () => hosting.close(),
  });
}

/**
 * Joins the game with this code. With the token of a previous visit, takes the same seat
 * back. Rejects with a `ConnectError` if the host cannot be reached.
 */
export async function joinOnline(
  code: string,
  name: string,
  token?: string,
): Promise<OnlineSession> {
  const channel = await connectToHost(code);
  return new OnlineSession({
    channel,
    name,
    token,
    code,
    onSeat: (seatToken) => saveSeatRecord({ code, name, token: seatToken }),
  });
}
