import { describe, expect, it } from 'vitest';
import { createMemoryChannelPair, type Channel } from './channel';
import { Host } from './host';
import { PROTOCOL_VERSION as V, parseHostMessage, type HostMessage } from './protocol';

interface TestClient {
  readonly channel: Channel;
  readonly inbox: HostMessage[];
  join(name: string, token?: string): void;
  send(message: unknown): void;
  last(): HostMessage | undefined;
  /** The player id and token received in the last `welcome`. */
  identity(): { playerId: string; token: string };
}

function makeHost(log: string[] = []): Host {
  let tokens = 0;
  return new Host({
    newSeed: () => 42,
    newToken: () => `token-${String((tokens += 1)).padStart(4, '0')}-secret`,
    log: (message) => log.push(message),
  });
}

function connect(host: Host, options: { local?: boolean } = {}): TestClient {
  const [hostEnd, clientEnd] = createMemoryChannelPair();
  if (options.local) host.addLocalConnection(hostEnd);
  else host.addConnection(hostEnd);
  const inbox: HostMessage[] = [];
  // Every message the host sends must be valid for the protocol.
  clientEnd.onMessage((raw) => {
    const parsed = parseHostMessage(raw);
    if (!parsed.ok) throw new Error(`Host sent an invalid message: ${parsed.reason}`);
    inbox.push(parsed.message);
  });
  return {
    channel: clientEnd,
    inbox,
    join: (name, token) =>
      clientEnd.send(token ? { v: V, type: 'join', name, token } : { v: V, type: 'join', name }),
    send: (message) => clientEnd.send(message),
    last: () => inbox[inbox.length - 1],
    identity: () => {
      const welcome = [...inbox].reverse().find((m) => m.type === 'welcome');
      if (welcome?.type !== 'welcome') throw new Error('no welcome received');
      return { playerId: welcome.playerId, token: welcome.token };
    },
  };
}

function joined(host: Host, names: string[]): TestClient[] {
  return names.map((name, index) => {
    const client = connect(host, { local: index === 0 });
    client.join(name);
    return client;
  });
}

function rejectedCodes(client: TestClient): string[] {
  return client.inbox.flatMap((m) => (m.type === 'rejected' ? [m.code] : []));
}

describe('lobby', () => {
  it('welcomes a player and shows the lobby to everybody', () => {
    const host = makeHost();
    const [ann, bob] = joined(host, ['Ann', 'Bob']) as [TestClient, TestClient];
    expect(ann.identity().playerId).toBe('p1');
    expect(bob.identity().playerId).toBe('p2');
    const lobby = ann.last();
    expect(lobby?.type).toBe('lobby');
    if (lobby?.type === 'lobby') {
      expect(lobby.roster.map((p) => p.name)).toEqual(['Ann', 'Bob']);
      expect(lobby.roster.map((p) => p.isHost)).toEqual([true, false]);
      expect(lobby.you).toBe('p1');
    }
    expect(bob.last()).toMatchObject({ type: 'lobby', you: 'p2' });
  });

  it('refuses a name already taken, whatever the case', () => {
    const host = makeHost();
    joined(host, ['Ann']);
    const other = connect(host);
    other.join(' ann ');
    expect(rejectedCodes(other)).toEqual(['NAME_TAKEN']);
    expect(host.roster()).toHaveLength(1);
  });

  it('refuses a ninth player', () => {
    const host = makeHost();
    joined(host, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    const extra = connect(host);
    extra.join('I');
    expect(rejectedCodes(extra)).toEqual(['GAME_FULL']);
  });

  it('removes a player who leaves before the start', () => {
    const host = makeHost();
    const [, bob, cleo] = joined(host, ['Ann', 'Bob', 'Cleo']) as [
      TestClient,
      TestClient,
      TestClient,
    ];
    bob.channel.close();
    expect(host.roster().map((p) => p.name)).toEqual(['Ann', 'Cleo']);
    expect(cleo.last()).toMatchObject({ type: 'lobby' });
  });

  it('sends the new settings to everybody', () => {
    const host = makeHost();
    const [ann] = joined(host, ['Ann']) as [TestClient];
    expect(host.setSettings({ copies: 2, handSize: 5, mapSize: 40 })).toBe(true);
    const lobby = ann.last();
    expect(lobby?.type === 'lobby' ? lobby.settings : undefined).toEqual({
      copies: 2,
      handSize: 5,
      mapSize: 40,
    });
  });

  it('does not accept settings that are not whole numbers', () => {
    const host = makeHost();
    const [ann] = joined(host, ['Ann']) as [TestClient];
    const before = host.hostSettings;
    expect(host.setSettings({ copies: Number.NaN, handSize: 6, mapSize: 60 })).toBe(false);
    expect(host.hostSettings).toBe(before);
    expect(ann.inbox.every((m) => m.type !== 'lobby' || Number.isInteger(m.settings.copies))).toBe(
      true,
    );
  });

  it('ignores invalid messages and logs them', () => {
    const log: string[] = [];
    const host = makeHost(log);
    const client = connect(host);
    client.send({ hello: 'world' });
    client.send({ v: V, type: 'join', name: '' });
    expect(client.inbox).toEqual([]);
    expect(log).toHaveLength(2);
    expect(host.roster()).toEqual([]);
  });

  it('refuses an intention before joining or before the start', () => {
    const host = makeHost();
    const stranger = connect(host);
    stranger.send({ v: V, type: 'intent', action: { type: 'exchange', tiles: [] } });
    expect(rejectedCodes(stranger)).toEqual(['NOT_IN_GAME']);
    const [ann] = joined(host, ['Ann']) as [TestClient];
    ann.send({ v: V, type: 'intent', action: { type: 'exchange', tiles: [] } });
    expect(rejectedCodes(ann)).toEqual(['GAME_NOT_STARTED']);
  });
});

describe('start', () => {
  it('needs at least two players', () => {
    const host = makeHost();
    joined(host, ['Ann']);
    expect(host.start()).toEqual({ ok: false, code: 'PLAYER_COUNT_OUT_OF_RANGE' });
    expect(host.phase).toBe('lobby');
  });

  it('needs enough tiles for every hand', () => {
    const host = makeHost();
    joined(host, ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    host.setSettings({ copies: 1, handSize: 6, mapSize: 60 });
    expect(host.start()).toEqual({ ok: false, code: 'NOT_ENOUGH_TILES' });
  });

  it('deals the game and gives each player only their own hand', () => {
    const host = makeHost();
    const clients = joined(host, ['Ann', 'Bob', 'Cleo']);
    expect(host.start()).toEqual({ ok: true });
    expect(host.phase).toBe('playing');
    const state = host.state;
    if (!state) throw new Error('no state');
    for (const client of clients) {
      const message = client.last();
      if (message?.type !== 'view') throw new Error('expected a view');
      const own = state.players.find((p) => p.id === client.identity().playerId);
      expect(message.view.you).toBe(own?.id);
      expect(message.view.hand).toEqual(own?.hand);
      expect(message.view.bagCount).toBe(state.bag.length);
      expect(message.view.players.map((p) => p.handCount)).toEqual([6, 6, 6]);
      // The only "hand" in the message is the player's own.
      expect(JSON.stringify(message).match(/"hand":/g)).toHaveLength(1);
      expect(JSON.stringify(message)).not.toContain('"bag"');
    }
  });

  it('refuses a new player once the game has started', () => {
    const host = makeHost();
    joined(host, ['Ann', 'Bob']);
    host.start();
    const late = connect(host);
    late.join('Cleo');
    expect(rejectedCodes(late)).toEqual(['GAME_ALREADY_STARTED']);
    expect(host.start()).toEqual({ ok: false, code: 'GAME_ALREADY_STARTED' });
    expect(host.setSettings({ copies: 2, handSize: 5, mapSize: 40 })).toBe(false);
  });
});

describe('playing', () => {
  function started(): { host: Host; clients: TestClient[] } {
    const host = makeHost();
    const clients = joined(host, ['Ann', 'Bob']);
    host.start();
    return { host, clients };
  }

  function playerToMove(
    host: Host,
    clients: TestClient[],
  ): { mover: TestClient; other: TestClient } {
    const state = host.state;
    if (!state) throw new Error('no state');
    const currentId = state.players[state.currentPlayerIndex]?.id;
    const mover = clients.find((c) => c.identity().playerId === currentId);
    const other = clients.find((c) => c !== mover);
    if (!mover || !other) throw new Error('no mover');
    return { mover, other };
  }

  it('refuses an intention from a player whose turn it is not', () => {
    const { host, clients } = started();
    const { other } = playerToMove(host, clients);
    const before = host.state;
    other.send({ v: V, type: 'intent', action: { type: 'exchange', tiles: [] } });
    expect(rejectedCodes(other)).toEqual(['NOT_YOUR_TURN']);
    expect(host.state).toBe(before);
  });

  it('refuses an invalid move without changing the game', () => {
    const { host, clients } = started();
    const { mover } = playerToMove(host, clients);
    const before = host.state;
    mover.send({ v: V, type: 'intent', action: { type: 'place', tiles: [] } });
    expect(rejectedCodes(mover)).toEqual(['EMPTY_ACTION']);
    expect(host.state).toBe(before);
  });

  it('applies a valid exchange and sends new views to everybody', () => {
    const { host, clients } = started();
    const { mover, other } = playerToMove(host, clients);
    const view = mover.last();
    if (view?.type !== 'view') throw new Error('expected a view');
    const tile = view.view.hand[0];
    mover.send({ v: V, type: 'intent', action: { type: 'exchange', tiles: [tile] } });

    expect(rejectedCodes(mover)).toEqual([]);
    const after = other.last();
    if (after?.type !== 'view') throw new Error('expected a view');
    expect(after.view.players[after.view.currentPlayerIndex]?.id).toBe(other.identity().playerId);
    expect(after.view.hand).toHaveLength(6);
  });

  it('keeps the seat of a disconnected player and gives it back with the token', () => {
    const { host, clients } = started();
    const [ann, bob] = clients as [TestClient, TestClient];
    const { playerId, token } = bob.identity();
    bob.channel.close();

    const afterLeave = ann.last();
    expect(afterLeave?.type === 'view' ? afterLeave.roster.map((p) => p.connected) : []).toEqual([
      true,
      false,
    ]);

    const back = connect(host);
    back.join('whatever name', token);
    expect(back.identity().playerId).toBe(playerId);
    const view = back.last();
    expect(view?.type === 'view' ? view.view.you : undefined).toBe(playerId);
    const afterReturn = ann.last();
    expect(afterReturn?.type === 'view' ? afterReturn.roster.map((p) => p.connected) : []).toEqual([
      true,
      true,
    ]);
  });

  it('refuses an unknown token once the game has started', () => {
    const { host } = started();
    const stranger = connect(host);
    stranger.join('Eve', 'not-a-real-token');
    expect(rejectedCodes(stranger)).toEqual(['BAD_TOKEN']);
  });

  it('replaces the old connection when the same token connects twice', () => {
    const { host, clients } = started();
    const bob = clients[1] as TestClient;
    const second = connect(host);
    second.join('Bob', bob.identity().token);
    expect(second.last()).toMatchObject({ type: 'view' });
    expect(host.roster().map((p) => p.connected)).toEqual([true, true]);
  });
});

describe('host controls', () => {
  function startedWith(names: string[]): { host: Host; clients: TestClient[] } {
    const host = makeHost();
    const clients = joined(host, names);
    expect(host.start()).toEqual({ ok: true });
    return { host, clients };
  }

  function currentId(host: Host): string {
    const state = host.state;
    if (!state) throw new Error('no state');
    return state.players[state.currentPlayerIndex]?.id ?? '';
  }

  function clientOf(clients: TestClient[], id: string): TestClient {
    const found = clients.find((c) => c.identity().playerId === id);
    if (!found) throw new Error(`no client for ${id}`);
    return found;
  }

  describe('skipDisconnectedTurn', () => {
    it('is refused before the start and while the current player is connected', () => {
      const lobby = makeHost();
      joined(lobby, ['Ann', 'Bob']);
      expect(lobby.skipDisconnectedTurn()).toEqual({ ok: false, code: 'GAME_NOT_STARTED' });

      const { host } = startedWith(['Ann', 'Bob']);
      expect(host.skipDisconnectedTurn()).toEqual({ ok: false, code: 'NOT_DISCONNECTED' });
    });

    it('passes the turn of a disconnected player and tells everybody', () => {
      const { host, clients } = startedWith(['Ann', 'Bob']);
      const stuck = currentId(host);
      clientOf(clients, stuck).channel.close();
      expect(host.skipDisconnectedTurn()).toEqual({ ok: true });
      expect(currentId(host)).not.toBe(stuck);
      const other = clients.find((c) => c.identity().playerId !== stuck);
      const view = other?.last();
      expect(view?.type === 'view' ? view.view.players[view.view.currentPlayerIndex]?.id : '').toBe(
        currentId(host),
      );
    });
  });

  describe('endGameNow', () => {
    it('finishes the game for everybody', () => {
      const { host, clients } = startedWith(['Ann', 'Bob']);
      expect(host.endGameNow()).toEqual({ ok: true });
      expect(host.state?.phase).toBe('finished');
      for (const client of clients) {
        const view = client.last();
        expect(view?.type === 'view' ? view.view.phase : '').toBe('finished');
      }
      expect(host.endGameNow()).toEqual({ ok: false, code: 'GAME_OVER' });
    });

    it('is refused in the lobby', () => {
      const host = makeHost();
      joined(host, ['Ann', 'Bob']);
      expect(host.endGameNow()).toEqual({ ok: false, code: 'GAME_NOT_STARTED' });
    });
  });

  describe('kick', () => {
    it('removes a player from the lobby and tells them', () => {
      const host = makeHost();
      const [ann, bob, cleo] = joined(host, ['Ann', 'Bob', 'Cleo']) as [
        TestClient,
        TestClient,
        TestClient,
      ];
      expect(host.kick(bob.identity().playerId)).toEqual({ ok: true });
      expect(host.roster().map((p) => p.name)).toEqual(['Ann', 'Cleo']);
      expect(bob.last()).toEqual({ v: V, type: 'kicked' });
      expect(ann.last()).toMatchObject({ type: 'lobby' });
      expect(cleo.last()).toMatchObject({ type: 'lobby' });
    });

    it('removes a player from a running game and returns their tiles to the bag', () => {
      const { host, clients } = startedWith(['Ann', 'Bob', 'Cleo']);
      const before = host.state;
      const leaving = clients[2] as TestClient;
      expect(host.kick(leaving.identity().playerId)).toEqual({ ok: true });
      const after = host.state;
      expect(after?.players).toHaveLength(2);
      expect(after?.bag).toHaveLength((before?.bag.length ?? 0) + 6);
      expect(leaving.last()).toEqual({ v: V, type: 'kicked' });
      const stay = clients[0]?.last();
      expect(stay?.type === 'view' ? stay.view.players.length : 0).toBe(2);
      expect(stay?.type === 'view' ? stay.roster.map((p) => p.name) : []).toEqual(['Ann', 'Bob']);
    });

    it('keeps the kicked player out, even with their token', () => {
      const { host, clients } = startedWith(['Ann', 'Bob', 'Cleo']);
      const leaving = clients[2] as TestClient;
      const { token } = leaving.identity();
      host.kick(leaving.identity().playerId);
      const back = connect(host);
      back.join('Cleo', token);
      expect(rejectedCodes(back)).toEqual(['BAD_TOKEN']);
    });

    it('refuses to exclude the host or an unknown player', () => {
      const { host, clients } = startedWith(['Ann', 'Bob']);
      expect(host.kick((clients[0] as TestClient).identity().playerId)).toEqual({
        ok: false,
        code: 'CANNOT_KICK_HOST',
      });
      expect(host.kick('p99')).toEqual({ ok: false, code: 'UNKNOWN_PLAYER' });
    });

    it('ends the game when only one player is left', () => {
      const { host, clients } = startedWith(['Ann', 'Bob']);
      host.kick((clients[1] as TestClient).identity().playerId);
      expect(host.state?.phase).toBe('finished');
      expect(host.state?.players).toHaveLength(1);
    });

    it('saves the game after a control', () => {
      const saved: unknown[] = [];
      const host = new Host({
        newSeed: () => 1,
        newToken: () => `token-${saved.length}-xxxxxxxx`,
        onPersist: (snapshot) => saved.push(snapshot),
      });
      joined(host, ['Ann', 'Bob', 'Cleo']);
      host.start();
      const count = saved.length;
      host.kick('p3');
      expect(saved).toHaveLength(count + 1);
    });
  });
});
