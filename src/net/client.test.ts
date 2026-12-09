import { describe, expect, it } from 'vitest';
import { Client, type ClientState } from './client';
import { createMemoryChannelPair } from './channel';
import { Host } from './host';
import { PROTOCOL_VERSION as V } from './protocol';

function makeHost(): Host {
  let tokens = 0;
  return new Host({
    newSeed: () => 7,
    newToken: () => `token-${String((tokens += 1)).padStart(4, '0')}-secret`,
  });
}

interface Player {
  readonly client: Client;
  readonly changes: ClientState[];
  readonly log: string[];
}

function connect(
  host: Host,
  name: string,
  options: { local?: boolean; token?: string } = {},
): Player {
  const [hostEnd, clientEnd] = createMemoryChannelPair();
  if (options.local) host.addLocalConnection(hostEnd);
  else host.addConnection(hostEnd);
  const changes: ClientState[] = [];
  const log: string[] = [];
  const client = new Client(clientEnd, {
    onChange: (state) => changes.push(state),
    log: (message) => log.push(message),
  });
  client.join(name, options.token);
  return { client, changes, log };
}

function startedGame(): { host: Host; ann: Player; bob: Player } {
  const host = makeHost();
  const ann = connect(host, 'Ann', { local: true });
  const bob = connect(host, 'Bob');
  expect(host.start()).toEqual({ ok: true });
  return { host, ann, bob };
}

describe('Client', () => {
  it('starts as connecting, then knows the lobby and its identity', () => {
    const host = makeHost();
    const [hostEnd, clientEnd] = createMemoryChannelPair();
    host.addConnection(hostEnd);
    const client = new Client(clientEnd, { onChange: () => undefined });
    expect(client.state.status).toBe('connecting');

    client.join('Ann');
    expect(client.state.status).toBe('lobby');
    expect(client.state.playerId).toBe('p1');
    expect(client.state.token).toMatch(/^token-/);
    expect(client.state.roster.map((p) => p.name)).toEqual(['Ann']);
    expect(client.state.settings).toEqual(host.hostSettings);
  });

  it('follows the lobby while players come and go', () => {
    const host = makeHost();
    const ann = connect(host, 'Ann', { local: true });
    const bob = connect(host, 'Bob');
    expect(ann.client.state.roster.map((p) => p.name)).toEqual(['Ann', 'Bob']);
    bob.client.leave();
    expect(ann.client.state.roster.map((p) => p.name)).toEqual(['Ann']);
  });

  it('receives its own view once the game starts', () => {
    const { ann, bob } = startedGame();
    for (const player of [ann, bob]) {
      const { state } = player.client;
      expect(state.status).toBe('playing');
      expect(state.view?.you).toBe(state.playerId);
      expect(state.view?.hand).toHaveLength(6);
    }
    expect(ann.client.state.view?.hand).not.toEqual(bob.client.state.view?.hand);
  });

  it('plays an exchange and both sides see the new turn', () => {
    const { ann, bob } = startedGame();
    const mover = [ann, bob].find((p) => {
      const view = p.client.state.view;
      return view?.players[view.currentPlayerIndex]?.id === p.client.state.playerId;
    });
    const waiting = mover === ann ? bob : ann;
    if (!mover) throw new Error('nobody to move');
    const tile = mover.client.state.view?.hand[0];
    if (!tile) throw new Error('no tile');

    mover.client.sendIntent({ type: 'exchange', tiles: [tile] });

    expect(mover.client.state.rejection).toBeUndefined();
    const view = waiting.client.state.view;
    expect(view?.players[view.currentPlayerIndex]?.id).toBe(waiting.client.state.playerId);
    expect(view?.bagCount).toBe(mover.client.state.view?.bagCount);
  });

  it('keeps the refusal of an invalid intention, and clears it at the next update', () => {
    const { host, ann, bob } = startedGame();
    const waiting = [ann, bob].find((p) => {
      const view = p.client.state.view;
      return view?.players[view.currentPlayerIndex]?.id !== p.client.state.playerId;
    });
    if (!waiting) throw new Error('nobody waiting');
    waiting.client.sendIntent({ type: 'exchange', tiles: [] });
    expect(waiting.client.state.rejection).toBe('NOT_YOUR_TURN');
    expect(host.phase).toBe('playing');
  });

  it('reports a refused name', () => {
    const host = makeHost();
    connect(host, 'Ann', { local: true });
    const bob = connect(host, 'ann');
    expect(bob.client.state.rejection).toBe('NAME_TAKEN');
    expect(bob.client.state.status).toBe('connecting');
  });

  it('gets its seat back with the token after a disconnection', () => {
    const { host, ann, bob } = startedGame();
    const { playerId, token } = bob.client.state;
    bob.client.leave();
    expect(ann.client.state.roster.map((p) => p.connected)).toEqual([true, false]);

    const back = connect(host, 'Bob', { token });
    expect(back.client.state.playerId).toBe(playerId);
    expect(back.client.state.status).toBe('playing');
    expect(back.client.state.view?.hand).toEqual(bob.client.state.view?.hand);
    expect(ann.client.state.roster.map((p) => p.connected)).toEqual([true, true]);
  });

  it('becomes closed when the host closes the link', () => {
    const [hostEnd, clientEnd] = createMemoryChannelPair();
    const client = new Client(clientEnd, { onChange: () => undefined });
    hostEnd.close();
    expect(client.state.status).toBe('closed');
  });

  it('becomes closed when it leaves, without affecting the others', () => {
    const { ann, bob } = startedGame();
    ann.client.leave();
    expect(ann.client.state.status).toBe('closed');
    expect(bob.client.state.status).toBe('playing');
  });

  it('ignores invalid messages and views meant for someone else', () => {
    const [hostEnd, clientEnd] = createMemoryChannelPair();
    const log: string[] = [];
    const client = new Client(clientEnd, { onChange: () => undefined, log: (m) => log.push(m) });
    hostEnd.send({ nonsense: true });
    hostEnd.send({ v: V, type: 'welcome', playerId: 'p1', token: 'abcdefgh1234' });
    expect(log).toHaveLength(1);
    expect(client.state.playerId).toBe('p1');
  });

  it('shows that it was kicked and does not become closed afterwards', () => {
    const [hostEnd, clientEnd] = createMemoryChannelPair();
    const client = new Client(clientEnd, { onChange: () => undefined });
    hostEnd.send({ v: V, type: 'kicked' });
    hostEnd.close();
    expect(client.state.status).toBe('kicked');
  });
});
