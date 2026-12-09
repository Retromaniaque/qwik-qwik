import { describe, expect, it } from 'vitest';
import { createMemoryChannelPair } from '../../net/channel';
import { Host } from '../../net/host';
import { PROTOCOL_VERSION as V } from '../../net/protocol';
import {
  clearHostRecord,
  clearSeatRecord,
  loadHostRecord,
  loadSeatRecord,
  saveHostRecord,
  saveSeatRecord,
  type KeyValueStore,
} from './saved';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

function aSnapshot() {
  const host = new Host({ newSeed: () => 3, newToken: () => `tok-${Math.random()}-xxxxxxxx` });
  for (const [name, local] of [
    ['Ann', true],
    ['Bob', false],
  ] as const) {
    const [hostEnd, clientEnd] = createMemoryChannelPair();
    if (local) host.addLocalConnection(hostEnd);
    else host.addConnection(hostEnd);
    clientEnd.send({ v: V, type: 'join', name });
  }
  host.start();
  const snapshot = host.snapshot();
  if (!snapshot) throw new Error('no snapshot');
  return snapshot;
}

describe('seat record', () => {
  const record = { code: 'K7QM', name: 'Bob', token: 'abcdefgh1234' };

  it('is saved, loaded and cleared', () => {
    const store = memoryStore();
    expect(loadSeatRecord(store)).toBeUndefined();
    saveSeatRecord(record, store);
    expect(loadSeatRecord(store)).toEqual(record);
    clearSeatRecord(store);
    expect(loadSeatRecord(store)).toBeUndefined();
  });

  it('drops a damaged record', () => {
    const store = memoryStore();
    store.setItem('qwikqwik.seat', '{not json');
    expect(loadSeatRecord(store)).toBeUndefined();
    store.setItem('qwikqwik.seat', JSON.stringify({ code: 'K7QM' }));
    expect(loadSeatRecord(store)).toBeUndefined();
    expect(store.data.size).toBe(0);
  });
});

describe('host record', () => {
  it('is saved and loaded as it was', () => {
    const store = memoryStore();
    const snapshot = aSnapshot();
    saveHostRecord({ code: 'K7QM', snapshot }, store);
    expect(loadHostRecord(store)).toEqual({ code: 'K7QM', snapshot });
    clearHostRecord(store);
    expect(loadHostRecord(store)).toBeUndefined();
  });

  it('drops a record whose game was tampered with', () => {
    const store = memoryStore();
    const snapshot = aSnapshot();
    saveHostRecord({ code: 'K7QM', snapshot: { ...snapshot, v: 99 } as never }, store);
    expect(loadHostRecord(store)).toBeUndefined();
    expect(store.data.size).toBe(0);
  });

  it('does nothing when the storage is unavailable or throws', () => {
    expect(() =>
      saveSeatRecord({ code: 'K7QM', name: 'A', token: 'abcdefgh1234' }, undefined),
    ).not.toThrow();
    expect(loadSeatRecord(undefined)).toBeUndefined();
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => saveHostRecord({ code: 'K7QM', snapshot: aSnapshot() }, broken)).not.toThrow();
    expect(loadHostRecord(broken)).toBeUndefined();
  });
});
