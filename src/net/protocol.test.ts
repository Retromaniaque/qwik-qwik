import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../engine/config';
import { createGame } from '../engine/game';
import { viewFor } from '../engine/view';
import { PROTOCOL_VERSION as V, parseClientMessage, parseHostMessage } from './protocol';

const tile = { color: 1, shape: 2 };
const roster = [{ id: 'p1', name: 'Ann', connected: true, isHost: true }];

function sampleView() {
  const game = createGame(DEFAULT_CONFIG, ['p1', 'p2'], 7);
  if (!game.ok) throw new Error('game not created');
  const view = viewFor(game.value, 'p1');
  if (!view.ok) throw new Error('no view');
  return view.value;
}

describe('parseClientMessage', () => {
  it('accepts a join, with or without a token', () => {
    expect(parseClientMessage({ v: V, type: 'join', name: 'Ann' }).ok).toBe(true);
    expect(parseClientMessage({ v: V, type: 'join', name: 'Ann', token: 'abcdefgh1234' }).ok).toBe(
      true,
    );
  });

  it('accepts place and exchange intentions', () => {
    const place = { type: 'place', tiles: [{ coord: { x: 3, y: 4 }, tile }] };
    expect(parseClientMessage({ v: V, type: 'intent', action: place }).ok).toBe(true);
    const exchange = { type: 'exchange', tiles: [tile] };
    expect(parseClientMessage({ v: V, type: 'intent', action: exchange }).ok).toBe(true);
  });

  it('rejects anything that is not an object with the right version and type', () => {
    for (const raw of [null, 42, 'join', [], {}, { type: 'join', name: 'Ann' }]) {
      expect(parseClientMessage(raw).ok).toBe(false);
    }
    expect(parseClientMessage({ v: V + 1, type: 'join', name: 'Ann' }).ok).toBe(false);
    expect(parseClientMessage({ v: V, type: 'launch' }).ok).toBe(false);
  });

  it('rejects an invalid name', () => {
    expect(parseClientMessage({ v: V, type: 'join', name: '' }).ok).toBe(false);
    expect(parseClientMessage({ v: V, type: 'join', name: '   ' }).ok).toBe(false);
    expect(parseClientMessage({ v: V, type: 'join', name: 'x'.repeat(21) }).ok).toBe(false);
  });

  it('rejects a game state or any extra field sent by a client', () => {
    expect(parseClientMessage({ v: V, type: 'join', name: 'Ann', score: 999 }).ok).toBe(false);
    expect(
      parseClientMessage({ v: V, type: 'intent', action: { type: 'place', tiles: [] }, state: {} })
        .ok,
    ).toBe(false);
  });

  it('rejects out-of-range coordinates and tiles, and oversized tile lists', () => {
    const at = (x: number, y: number) => ({
      type: 'place',
      tiles: [{ coord: { x, y }, tile }],
    });
    expect(parseClientMessage({ v: V, type: 'intent', action: at(-1, 0) }).ok).toBe(false);
    expect(parseClientMessage({ v: V, type: 'intent', action: at(128, 0) }).ok).toBe(false);
    expect(parseClientMessage({ v: V, type: 'intent', action: at(1.5, 0) }).ok).toBe(false);
    const badTile = { type: 'exchange', tiles: [{ color: -1, shape: 0 }] };
    expect(parseClientMessage({ v: V, type: 'intent', action: badTile }).ok).toBe(false);
    const tooMany = { type: 'exchange', tiles: Array.from({ length: 9 }, () => tile) };
    expect(parseClientMessage({ v: V, type: 'intent', action: tooMany }).ok).toBe(false);
  });

  it('explains why a message was refused', () => {
    const result = parseClientMessage({ v: V, type: 'join', name: '' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('name');
  });
});

describe('parseHostMessage', () => {
  it('accepts every host message', () => {
    const settings = { copies: 3, handSize: 6, mapSize: 60 };
    const messages = [
      { v: V, type: 'welcome', playerId: 'p1', token: 'abcdefgh1234' },
      { v: V, type: 'lobby', you: 'p1', roster, settings },
      { v: V, type: 'view', view: sampleView(), roster },
      { v: V, type: 'rejected', code: 'NOT_YOUR_TURN' },
      { v: V, type: 'rejected', code: 'NAME_TAKEN' },
      { v: V, type: 'kicked' },
    ];
    for (const message of messages) {
      expect(parseHostMessage(message).ok, JSON.stringify(message).slice(0, 60)).toBe(true);
    }
  });

  it('keeps a view intact after a JSON round trip', () => {
    const view = sampleView();
    const raw: unknown = JSON.parse(JSON.stringify({ v: V, type: 'view', view, roster }));
    const parsed = parseHostMessage(raw);
    expect(parsed.ok && parsed.message.type === 'view' ? parsed.message.view : undefined).toEqual(
      view,
    );
  });

  it('rejects an unknown error code or a wrong version', () => {
    expect(parseHostMessage({ v: V, type: 'rejected', code: 'WHATEVER' }).ok).toBe(false);
    expect(parseHostMessage({ v: 0, type: 'kicked' }).ok).toBe(false);
  });

  it('rejects a view with a malformed board key or extra fields', () => {
    const view = sampleView();
    const badBoard = { ...view, board: { 'a,b': tile } };
    expect(parseHostMessage({ v: V, type: 'view', view: badBoard, roster }).ok).toBe(false);
    const leaky = { ...view, bag: [tile] };
    expect(parseHostMessage({ v: V, type: 'view', view: leaky, roster }).ok).toBe(false);
  });
});
