import { describe, expect, it } from 'vitest';
import { createMemoryChannelPair } from '../../net/channel';
import { Host } from '../../net/host';
import { OnlineSession, OnlineStore } from './online.svelte';

function makeHost(): Host {
  let tokens = 0;
  return new Host({
    newSeed: () => 11,
    newToken: () => `token-${String((tokens += 1)).padStart(4, '0')}-secret`,
  });
}

function join(host: Host, name: string, isLocal = false): OnlineSession {
  const [hostEnd, clientEnd] = createMemoryChannelPair();
  if (isLocal) host.addLocalConnection(hostEnd);
  else host.addConnection(hostEnd);
  return new OnlineSession({ channel: clientEnd, name, host: isLocal ? host : undefined });
}

function startedGame(): { host: Host; sessions: OnlineSession[]; stores: OnlineStore[] } {
  const host = makeHost();
  const sessions = [join(host, 'Ann', true), join(host, 'Bob')];
  expect(host.start()).toEqual({ ok: true });
  const stores = sessions.map((session) => new OnlineStore(session));
  for (const store of stores) store.refresh();
  return { host, sessions, stores };
}

function split(stores: OnlineStore[]): { mine: OnlineStore; theirs: OnlineStore } {
  const mine = stores.find((store) => store.canAct);
  const theirs = stores.find((store) => !store.canAct);
  if (!mine || !theirs) throw new Error('expected one player to move');
  return { mine, theirs };
}

describe('OnlineSession', () => {
  it('knows the lobby, the names and who is the host', () => {
    const host = makeHost();
    const ann = join(host, 'Ann', true);
    const bob = join(host, 'Bob');
    expect(ann.isHost).toBe(true);
    expect(bob.isHost).toBe(false);
    expect(bob.state.status).toBe('lobby');
    expect(bob.state.roster.map((p) => p.name)).toEqual(['Ann', 'Bob']);
    expect(bob.nameOf('p1')).toBe('Ann');
    expect(bob.nameOf('p9')).toBe('p9');
  });

  it('lets only the host start and change the settings', () => {
    const host = makeHost();
    const ann = join(host, 'Ann', true);
    const bob = join(host, 'Bob');
    expect(bob.start()).toEqual({ ok: false, code: 'NOT_HOST' });
    ann.setSettings({ copies: 2, handSize: 5, mapSize: 40 });
    expect(bob.state.settings).toEqual({ copies: 2, handSize: 5, mapSize: 40 });
    expect(ann.start()).toEqual({ ok: true });
    expect(bob.state.status).toBe('playing');
    expect(bob.state.view?.hand).toHaveLength(5);
  });

  it('gives the host controls to the host only', () => {
    const host = makeHost();
    const ann = join(host, 'Ann', true);
    const bob = join(host, 'Bob');
    const cleo = join(host, 'Cleo');
    ann.start();
    expect(bob.kick('p3')).toEqual({ ok: false, code: 'NOT_HOST' });
    expect(bob.endGame()).toEqual({ ok: false, code: 'NOT_HOST' });
    expect(bob.skipDisconnectedTurn()).toEqual({ ok: false, code: 'NOT_HOST' });

    expect(ann.kick('p3')).toEqual({ ok: true });
    expect(cleo.state.status).toBe('kicked');
    expect(bob.state.view?.players).toHaveLength(2);
    expect(ann.endGame()).toEqual({ ok: true });
    expect(bob.state.view?.phase).toBe('finished');
  });

  it('runs the dispose callback when leaving', () => {
    const [, clientEnd] = createMemoryChannelPair();
    let disposed = 0;
    const session = new OnlineSession({
      channel: clientEnd,
      name: 'Ann',
      dispose: () => (disposed += 1),
    });
    session.leave();
    expect(disposed).toBe(1);
    expect(session.state.status).toBe('closed');
  });
});

describe('OnlineStore', () => {
  it('lets only the player whose turn it is act', () => {
    const { stores } = startedGame();
    const { mine, theirs } = split(stores);
    expect(mine.canAct).toBe(true);
    expect(theirs.canAct).toBe(false);
    expect(theirs.canStartExchange).toBe(false);
    theirs.selectTile(0);
    expect(theirs.selectedIndex).toBeUndefined();
    mine.selectTile(0);
    expect(mine.selectedIndex).toBe(0);
  });

  it('names the players from the roster', () => {
    const { stores } = startedGame();
    const { mine, theirs } = split(stores);
    expect([mine.nameOf(mine.view.you), theirs.nameOf(theirs.view.you)].sort()).toEqual([
      'Ann',
      'Bob',
    ]);
    expect(mine.isOnline).toBe(true);
  });

  it('exchanges tiles through the host and passes the turn', () => {
    const { stores } = startedGame();
    const { mine, theirs } = split(stores);
    const bagBefore = mine.view.bagCount;
    mine.startExchange();
    mine.selectTile(0);
    expect(mine.exchangeEvaluation.status).toBe('valid');
    expect(mine.confirmExchange()).toBe(true);

    mine.refresh();
    theirs.refresh();
    expect(mine.canAct).toBe(false);
    expect(theirs.canAct).toBe(true);
    expect(mine.mode).toBe('place');
    expect(mine.view.hand).toHaveLength(6);
    expect(theirs.view.bagCount).toBe(bagBefore);
  });

  it('plays a tile on the board and both players see it', () => {
    const { stores } = startedGame();
    const { mine, theirs } = split(stores);
    const { mapSize } = mine.view.config;
    mine.selectTile(0);
    mine.clickCell({ x: mapSize / 2, y: mapSize / 2 });
    expect(mine.evaluation.status).toBe('valid');
    expect(mine.commit()).toBe(true);

    mine.refresh();
    theirs.refresh();
    expect(Object.keys(theirs.view.board)).toHaveLength(1);
    expect(mine.pending).toEqual([]);
    expect(mine.view.hand).toHaveLength(6);
    expect(mine.view.players.find((p) => p.id === mine.view.you)?.score).toBe(1);
  });

  it('keeps the move being built when only the roster changes', () => {
    const host = makeHost();
    const sessions = [join(host, 'Ann', true), join(host, 'Bob'), join(host, 'Cleo')];
    host.start();
    const stores = sessions.map((session) => new OnlineStore(session));
    for (const store of stores) store.refresh();
    const mine = stores.find((store) => store.canAct);
    if (!mine) throw new Error('nobody to move');
    mine.selectTile(0);
    mine.clickCell({ x: 3, y: 3 });
    expect(mine.pending).toHaveLength(1);

    const leaver = sessions.find((s) => s !== mine['session'] && !s.isHost);
    leaver?.leave();
    mine.refresh();
    expect(mine.pending).toHaveLength(1);
  });

  it('shows the refusal of the host', () => {
    const { stores } = startedGame();
    const { theirs } = split(stores);
    theirs['session'].sendIntent({ type: 'exchange', tiles: [] });
    expect(theirs.notice).toBe('NOT_YOUR_TURN');
  });
});
