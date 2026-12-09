import { z } from 'zod';
import { CODE_LENGTH } from '../../net/gameCode';
import { nameSchema, tokenSchema } from '../../net/protocol';
import { parseHostSnapshot, type HostSnapshot } from '../../net/snapshot';

/** The part of `localStorage` that is used, so tests can give a plain in-memory object. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const HOST_KEY = 'qwikqwik.host';
const SEAT_KEY = 'qwikqwik.seat';

/** A game this browser runs: its code and everything needed to carry it on. */
export interface HostRecord {
  readonly code: string;
  readonly snapshot: HostSnapshot;
}

/** A seat this browser holds in somebody else's game. */
export interface SeatRecord {
  readonly code: string;
  readonly name: string;
  readonly token: string;
}

const seatSchema = z.strictObject({
  code: z.string().length(CODE_LENGTH),
  name: nameSchema,
  token: tokenSchema,
});

const hostRecordSchema = z.strictObject({
  code: z.string().length(CODE_LENGTH),
  snapshot: z.unknown(),
});

/** The browser's storage, or nothing when it is unavailable (private mode, blocked). */
export function browserStore(): KeyValueStore | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function write(store: KeyValueStore | undefined, key: string, value: unknown): void {
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or refused: the game goes on, it just cannot be resumed later.
  }
}

function read(store: KeyValueStore | undefined, key: string): unknown {
  try {
    const text = store?.getItem(key);
    return text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

function remove(store: KeyValueStore | undefined, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    // Nothing to do.
  }
}

export function saveHostRecord(record: HostRecord, store = browserStore()): void {
  write(store, HOST_KEY, record);
}

/** The saved game of this host, if there is a valid one. A damaged save is dropped. */
export function loadHostRecord(store = browserStore()): HostRecord | undefined {
  const raw = read(store, HOST_KEY);
  if (raw === undefined) return undefined;
  const shape = hostRecordSchema.safeParse(raw);
  const snapshot = shape.success ? parseHostSnapshot(shape.data.snapshot) : undefined;
  if (!shape.success || !snapshot?.ok) {
    remove(store, HOST_KEY);
    return undefined;
  }
  return { code: shape.data.code, snapshot: snapshot.message };
}

export function clearHostRecord(store = browserStore()): void {
  remove(store, HOST_KEY);
}

export function saveSeatRecord(record: SeatRecord, store = browserStore()): void {
  write(store, SEAT_KEY, record);
}

export function loadSeatRecord(store = browserStore()): SeatRecord | undefined {
  const raw = read(store, SEAT_KEY);
  if (raw === undefined) return undefined;
  const parsed = seatSchema.safeParse(raw);
  if (!parsed.success) {
    remove(store, SEAT_KEY);
    return undefined;
  }
  return parsed.data;
}

export function clearSeatRecord(store = browserStore()): void {
  remove(store, SEAT_KEY);
}
