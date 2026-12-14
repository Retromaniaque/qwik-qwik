import { z } from 'zod';
import { CONFIG_LIMITS } from '../engine/config';
import type { Action } from '../engine/types';
import type { ErrorCode } from '../engine/result';
import type { GameView } from '../engine/view';

/** Bumped whenever a message changes in a way older peers cannot understand. */
export const PROTOCOL_VERSION = 1;

export const MAX_NAME_LENGTH = 20;

/** Every engine error code. The type check below fails if one is missing from this list. */
const ENGINE_ERROR_CODES = [
  'INVALID_TILE_SET',
  'COPIES_OUT_OF_RANGE',
  'HAND_SIZE_OUT_OF_RANGE',
  'MAP_SIZE_INVALID',
  'PLAYER_COUNT_OUT_OF_RANGE',
  'NOT_ENOUGH_TILES',
  'DUPLICATE_PLAYER',
  'UNKNOWN_PLAYER',
  'NOT_YOUR_TURN',
  'GAME_OVER',
  'EMPTY_ACTION',
  'TILE_NOT_IN_HAND',
  'NOT_ALIGNED',
  'NOT_CONTIGUOUS',
  'CELL_OCCUPIED',
  'OUT_OF_BOUNDS',
  'INVALID_LINE',
  'NOT_ENOUGH_IN_BAG',
] as const satisfies readonly ErrorCode[];

type MissingEngineCodes = Exclude<ErrorCode, (typeof ENGINE_ERROR_CODES)[number]>;
const allEngineCodesListed: MissingEngineCodes extends never ? true : never = true;
void allEngineCodesListed;

/** Refusals that come from the network layer rather than from the game rules. */
const NET_ERROR_CODES = [
  'NAME_TAKEN',
  'NAME_INVALID',
  'GAME_FULL',
  'GAME_ALREADY_STARTED',
  'BAD_TOKEN',
  'NOT_IN_GAME',
  'NOT_HOST',
  'GAME_NOT_STARTED',
  'NOT_DISCONNECTED',
  'CANNOT_KICK_HOST',
] as const;

export type NetErrorCode = (typeof NET_ERROR_CODES)[number];
export type RejectCode = ErrorCode | NetErrorCode;

const rejectCodeSchema = z.enum([...ENGINE_ERROR_CODES, ...NET_ERROR_CODES]);

const MAX_COORD = CONFIG_LIMITS.mapSize.max - 1;
const MAX_TILE_INDEX = 15;
export const MAX_TILES_PER_ACTION = CONFIG_LIMITS.handSize.max;

export const tileSchema = z.strictObject({
  color: z.number().int().min(0).max(MAX_TILE_INDEX),
  shape: z.number().int().min(0).max(MAX_TILE_INDEX),
});

export const coordSchema = z.strictObject({
  x: z.number().int().min(0).max(MAX_COORD),
  y: z.number().int().min(0).max(MAX_COORD),
});

const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('place'),
    tiles: z
      .array(z.strictObject({ coord: coordSchema, tile: tileSchema }))
      .max(MAX_TILES_PER_ACTION),
  }),
  z.strictObject({
    type: z.literal('exchange'),
    tiles: z.array(tileSchema).max(MAX_TILES_PER_ACTION),
  }),
]);

export const nameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH);
export const tokenSchema = z.string().min(8).max(64);
export const playerIdSchema = z.string().min(1).max(32);
const versionSchema = z.literal(PROTOCOL_VERSION);

export const settingsSchema = z.strictObject({
  copies: z.number().int(),
  handSize: z.number().int(),
  mapSize: z.number().int(),
});

/** Who is in the game. Names are for display; ids are what the engine uses. */
const rosterSchema = z
  .array(
    z.strictObject({
      id: playerIdSchema,
      name: nameSchema,
      connected: z.boolean(),
      isHost: z.boolean(),
    }),
  )
  .max(CONFIG_LIMITS.players.max);

export const configSchema = z.strictObject({
  colors: z.number().int(),
  shapes: z.number().int(),
  copies: z.number().int(),
  handSize: z.number().int(),
  mapSize: z.number().int(),
  qwirkleBonus: z.number().int(),
  lastTileBonus: z.number().int(),
});

const viewSchema = z.strictObject({
  config: configSchema,
  board: z.record(z.string().regex(/^\d+,\d+$/), tileSchema),
  players: z.array(
    z.strictObject({
      id: playerIdSchema,
      score: z.number().int(),
      handCount: z.number().int().min(0),
      lastMove: z.array(coordSchema).max(MAX_TILES_PER_ACTION),
    }),
  ),
  bagCount: z.number().int().min(0),
  currentPlayerIndex: z.number().int().min(0),
  phase: z.enum(['playing', 'finished']),
  winners: z.array(playerIdSchema),
  you: playerIdSchema,
  hand: z.array(tileSchema),
});

/** Messages a client sends to the host: intentions only, never a game state. */
export const clientMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({
    v: versionSchema,
    type: z.literal('join'),
    name: nameSchema,
    /** Secret token of a previous visit, to take the same seat back. */
    token: tokenSchema.optional(),
  }),
  z.strictObject({ v: versionSchema, type: z.literal('intent'), action: actionSchema }),
]);

/** Messages the host sends to a client. */
export const hostMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({
    v: versionSchema,
    type: z.literal('welcome'),
    playerId: playerIdSchema,
    token: tokenSchema,
  }),
  z.strictObject({
    v: versionSchema,
    type: z.literal('lobby'),
    you: playerIdSchema,
    roster: rosterSchema,
    settings: settingsSchema,
  }),
  z.strictObject({
    v: versionSchema,
    type: z.literal('view'),
    view: viewSchema,
    roster: rosterSchema,
  }),
  z.strictObject({ v: versionSchema, type: z.literal('rejected'), code: rejectCodeSchema }),
  z.strictObject({ v: versionSchema, type: z.literal('kicked') }),
]);

export type ClientMessage =
  | {
      readonly v: typeof PROTOCOL_VERSION;
      readonly type: 'join';
      readonly name: string;
      readonly token?: string | undefined;
    }
  | { readonly v: typeof PROTOCOL_VERSION; readonly type: 'intent'; readonly action: Action };

export interface RosterEntry {
  readonly id: string;
  readonly name: string;
  readonly connected: boolean;
  readonly isHost: boolean;
}

export type HostMessage =
  | {
      readonly v: typeof PROTOCOL_VERSION;
      readonly type: 'welcome';
      readonly playerId: string;
      readonly token: string;
    }
  | {
      readonly v: typeof PROTOCOL_VERSION;
      readonly type: 'lobby';
      readonly you: string;
      readonly roster: readonly RosterEntry[];
      readonly settings: z.infer<typeof settingsSchema>;
    }
  | {
      readonly v: typeof PROTOCOL_VERSION;
      readonly type: 'view';
      readonly view: GameView;
      readonly roster: readonly RosterEntry[];
    }
  | { readonly v: typeof PROTOCOL_VERSION; readonly type: 'rejected'; readonly code: RejectCode }
  | { readonly v: typeof PROTOCOL_VERSION; readonly type: 'kicked' };

export type ParseResult<T> =
  { readonly ok: true; readonly message: T } | { readonly ok: false; readonly reason: string };

function parseWith<T>(schema: z.ZodType, raw: unknown): ParseResult<T> {
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, message: parsed.data as T };
  const issue = parsed.error.issues[0];
  const where = issue && issue.path.length > 0 ? ` at ${issue.path.join('.')}` : '';
  return { ok: false, reason: `${issue?.message ?? 'invalid message'}${where}` };
}

/** Validates a message received by the host. An invalid one must be ignored and logged. */
export function parseClientMessage(raw: unknown): ParseResult<ClientMessage> {
  return parseWith<ClientMessage>(clientMessageSchema, raw);
}

/** Validates a message received by a client. An invalid one must be ignored and logged. */
export function parseHostMessage(raw: unknown): ParseResult<HostMessage> {
  return parseWith<HostMessage>(hostMessageSchema, raw);
}
