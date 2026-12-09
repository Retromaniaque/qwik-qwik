import { createMemoryChannelPair } from '../../net/channel';
import { Host } from '../../net/host';
import { connectToHost, openHostSession } from '../../net/peerSession';
import { OnlineSession } from './online.svelte';

/** Creates a game on the public signalling service; this browser becomes its host and a player. */
export async function hostOnline(name: string): Promise<OnlineSession> {
  const host = new Host({
    // The seed is chosen here, outside the engine, which never calls Math.random().
    newSeed: () => Math.floor(Math.random() * 2 ** 31),
    newToken: () => crypto.randomUUID(),
    log: (message) => console.warn(message),
  });
  const hosting = await openHostSession((channel) => host.addConnection(channel));
  // The host plays through an in-memory link to itself, like any other client.
  const [hostEnd, clientEnd] = createMemoryChannelPair();
  host.addLocalConnection(hostEnd);
  return new OnlineSession({
    channel: clientEnd,
    name,
    host,
    code: hosting.code,
    dispose: () => hosting.close(),
  });
}

/** Joins the game with this code. Rejects with a `ConnectError` if it cannot be reached. */
export async function joinOnline(code: string, name: string): Promise<OnlineSession> {
  const channel = await connectToHost(code);
  return new OnlineSession({ channel, name });
}
