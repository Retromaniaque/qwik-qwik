import { z } from 'zod';
import { CONFIG_LIMITS } from '../engine/config';
import type { HostSettings } from '../engine/settings';
import type { GameState, PlayerId } from '../engine/types';
import {
  configSchema,
  coordSchema,
  MAX_TILES_PER_ACTION,
  nameSchema,
  playerIdSchema,
  settingsSchema,
  tileSchema,
  tokenSchema,
  type ParseResult,
} from './protocol';

/** Bumped when the saved format changes; older saves are then ignored. */
export const SNAPSHOT_VERSION = 1;

/** A seat as saved: the connection is not part of it, every player starts disconnected. */
export interface SeatRecord {
  readonly id: PlayerId;
  readonly name: string;
  readonly token: string;
  readonly isHost: boolean;
}

/**
 * Everything the host needs to carry on a started game after a reload: the whole game state
 * (so every hand), the seats with their secret tokens, and the settings. It stays in the
 * host's browser and is never sent to anybody.
 */
export interface HostSnapshot {
  readonly v: typeof SNAPSHOT_VERSION;
  readonly settings: HostSettings;
  readonly seatCounter: number;
  readonly seats: readonly SeatRecord[];
  readonly game: GameState;
}

const gameSchema = z.strictObject({
  config: configSchema,
  players: z.array(
    z.strictObject({
      id: playerIdSchema,
      hand: z.array(tileSchema),
      score: z.number().int(),
      // Saves made before this field existed have no last move to show.
      lastMove: z.array(coordSchema).max(MAX_TILES_PER_ACTION).default([]),
    }),
  ),
  board: z.record(z.string().regex(/^\d+,\d+$/), tileSchema),
  bag: z.array(tileSchema),
  currentPlayerIndex: z.number().int().min(0),
  phase: z.enum(['playing', 'finished']),
  rngState: z.number(),
});

const snapshotSchema = z.strictObject({
  v: z.literal(SNAPSHOT_VERSION),
  settings: settingsSchema,
  seatCounter: z.number().int().min(0),
  seats: z
    .array(
      z.strictObject({
        id: playerIdSchema,
        name: nameSchema,
        token: tokenSchema,
        isHost: z.boolean(),
      }),
    )
    .max(CONFIG_LIMITS.players.max),
  game: gameSchema,
});

/** Validates a saved game read from storage. A damaged or outdated save is refused. */
export function parseHostSnapshot(raw: unknown): ParseResult<HostSnapshot> {
  const parsed = snapshotSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue && issue.path.length > 0 ? ` at ${issue.path.join('.')}` : '';
    return { ok: false, reason: `${issue?.message ?? 'invalid save'}${where}` };
  }
  const snapshot = parsed.data as HostSnapshot;
  const seatIds = snapshot.seats.map((seat) => seat.id);
  const gameIds = snapshot.game.players.map((player) => player.id);
  const sameSeats =
    seatIds.length === gameIds.length &&
    seatIds.every((id, index) => id === gameIds[index]) &&
    new Set(seatIds).size === seatIds.length;
  if (!sameSeats) return { ok: false, reason: 'seats do not match the players of the game' };
  if (snapshot.game.currentPlayerIndex >= snapshot.game.players.length) {
    return { ok: false, reason: 'current player out of range' };
  }
  return { ok: true, message: snapshot };
}
