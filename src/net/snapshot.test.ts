import { describe, expect, it } from 'vitest';
import { createMemoryChannelPair } from './channel';
import { Host } from './host';
import { PROTOCOL_VERSION as V, parseHostMessage, type HostMessage } from './protocol';
import { parseHostSnapshot, type HostSnapshot } from './snapshot';

function makeHost(resume?: HostSnapshot, saved: HostSnapshot[] = []): Host {
  let tokens = 0;
  return new Host({
    newSeed: () => 5,
    newToken: () => `token-${String((tokens += 1)).padStart(4, '0')}-secret`,
    ...(resume ? { resume } : {}),
    onPersist: (snapshot) => saved.push(snapshot),
  });
}

function connect(host: Host, name: string, token?: string, local = false): HostMessage[] {
  const [hostEnd, clientEnd] = createMemoryChannelPair();
  if (local) host.addLocalConnection(hostEnd);
  else host.addConnection(hostEnd);
  const inbox: HostMessage[] = [];
  clientEnd.onMessage((raw) => {
    const parsed = parseHostMessage(raw);
    if (!parsed.ok) throw new Error(parsed.reason);
    inbox.push(parsed.message);
  });
  clientEnd.send(token ? { v: V, type: 'join', name, token } : { v: V, type: 'join', name });
  return inbox;
}

function startedHost(saved: HostSnapshot[] = []): Host {
  const host = makeHost(undefined, saved);
  connect(host, 'Ann', undefined, true);
  connect(host, 'Bob');
  expect(host.start()).toEqual({ ok: true });
  return host;
}

function json(snapshot: HostSnapshot): unknown {
  return JSON.parse(JSON.stringify(snapshot));
}

describe('Host snapshot', () => {
  it('has nothing to save in the lobby', () => {
    const host = makeHost();
    connect(host, 'Ann', undefined, true);
    expect(host.snapshot()).toBeUndefined();
  });

  it('is saved when the game starts and after every accepted move', () => {
    const saved: HostSnapshot[] = [];
    const host = startedHost(saved);
    expect(saved).toHaveLength(1);

    const state = host.state;
    if (!state) throw new Error('no state');
    const current = state.players[state.currentPlayerIndex];
    const tile = current?.hand[0];
    if (!current || !tile) throw new Error('no hand');
    // Play through a fresh connection that takes the current player's seat back.
    const seat = host.snapshot()?.seats.find((s) => s.id === current.id);
    const [hostEnd, clientEnd] = createMemoryChannelPair();
    host.addConnection(hostEnd);
    clientEnd.send({ v: V, type: 'join', name: 'x', token: seat?.token });
    clientEnd.send({ v: V, type: 'intent', action: { type: 'exchange', tiles: [tile] } });
    expect(saved).toHaveLength(2);
    // A refused move is not saved.
    clientEnd.send({ v: V, type: 'intent', action: { type: 'exchange', tiles: [tile] } });
    expect(saved).toHaveLength(2);
  });

  it('survives a JSON round trip and passes validation', () => {
    const snapshot = startedHost().snapshot();
    if (!snapshot) throw new Error('no snapshot');
    const parsed = parseHostSnapshot(json(snapshot));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok ? parsed.message : undefined).toEqual(snapshot);
  });

  it('lets a new host carry on the game, with the same hands, once players return', () => {
    const original = startedHost();
    const snapshot = original.snapshot();
    if (!snapshot) throw new Error('no snapshot');
    const parsed = parseHostSnapshot(json(snapshot));
    if (!parsed.ok) throw new Error(parsed.reason);

    const resumed = makeHost(parsed.message);
    expect(resumed.phase).toBe('playing');
    expect(resumed.roster().map((p) => p.connected)).toEqual([false, false]);

    const [ann, bob] = snapshot.seats;
    const annInbox = connect(resumed, 'Ann', ann?.token, true);
    const bobInbox = connect(resumed, 'Bob', bob?.token);
    for (const [inbox, seat] of [
      [annInbox, ann],
      [bobInbox, bob],
    ] as const) {
      const view = inbox.find((m) => m.type === 'view');
      expect(view?.type === 'view' ? view.view.you : undefined).toBe(seat?.id);
      const original = snapshot.game.players.find((p) => p.id === seat?.id);
      expect(view?.type === 'view' ? view.view.hand : undefined).toEqual(original?.hand);
    }
    expect(resumed.roster().map((p) => p.connected)).toEqual([true, true]);
    expect(resumed.roster().map((p) => p.isHost)).toEqual([true, false]);
  });

  it('keeps refusing strangers and new players after the resume', () => {
    const snapshot = startedHost().snapshot();
    if (!snapshot) throw new Error('no snapshot');
    const resumed = makeHost(snapshot);
    const inbox = connect(resumed, 'Eve', 'not-a-real-token');
    expect(inbox.find((m) => m.type === 'rejected')).toMatchObject({ code: 'BAD_TOKEN' });
    const newcomer = connect(resumed, 'Cleo');
    expect(newcomer.find((m) => m.type === 'rejected')).toMatchObject({
      code: 'GAME_ALREADY_STARTED',
    });
  });
});

describe('parseHostSnapshot', () => {
  function valid(): Record<string, unknown> {
    const snapshot = startedHost().snapshot();
    if (!snapshot) throw new Error('no snapshot');
    return json(snapshot) as Record<string, unknown>;
  }

  it('refuses anything that is not a save of the current version', () => {
    expect(parseHostSnapshot(null).ok).toBe(false);
    expect(parseHostSnapshot({}).ok).toBe(false);
    expect(parseHostSnapshot({ ...valid(), v: 99 }).ok).toBe(false);
    expect(parseHostSnapshot({ ...valid(), extra: 1 }).ok).toBe(false);
  });

  it('refuses seats that do not match the players of the game', () => {
    const save = valid();
    const seats = save.seats as { id: string }[];
    const swapped = { ...save, seats: [{ ...seats[0], id: 'p9' }, seats[1]] };
    expect(parseHostSnapshot(swapped).ok).toBe(false);
  });

  it('refuses a current player that does not exist', () => {
    const save = valid();
    const game = save.game as Record<string, unknown>;
    expect(parseHostSnapshot({ ...save, game: { ...game, currentPlayerIndex: 5 } }).ok).toBe(false);
  });
});
