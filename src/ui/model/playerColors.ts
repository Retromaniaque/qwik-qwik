import type { Coord, PlayerId } from '../../engine/types';
import type { PublicPlayer } from '../../engine/view';

/**
 * One color per player, up to 8. They are bright and none of them is a tile color
 * (see tiles/colors.ts), so a marked tile is never mistaken for a tile of that color.
 */
export const PLAYER_COLORS = [
  '#FF3B3B', // red
  '#00D5F0', // cyan
  '#FF3DDB', // magenta
  '#FFE600', // yellow
  '#7CFC00', // lime
  '#9B6BFF', // violet
  '#FFFFFF', // white
  '#FF8A00', // orange
] as const;

/** Seats given by the host are `p1`, `p2`, ...: the number never changes when someone leaves. */
const SEAT_ID = /^p(\d+)$/;

/**
 * The color of a player. In network mode it follows the seat number, so it stays the same when
 * another player is removed; otherwise it follows the order of the players.
 */
export function playerColor(
  players: readonly Pick<PublicPlayer, 'id'>[],
  id: PlayerId,
  bySeat: boolean,
): string {
  const position = players.findIndex((player) => player.id === id);
  const seat = bySeat ? Number(SEAT_ID.exec(id)?.[1]) - 1 : Number.NaN;
  const index = Number.isInteger(seat) && seat >= 0 ? seat : Math.max(position, 0);
  return PLAYER_COLORS[index % PLAYER_COLORS.length] as string;
}

export interface LastMoveMark {
  readonly coord: Coord;
  readonly color: string;
}

/** The cells of every player's last move, each with the color of the player who laid them. */
export function lastMoveMarks(
  players: readonly PublicPlayer[],
  colorOf: (id: PlayerId) => string,
): LastMoveMark[] {
  return players.flatMap((player) =>
    player.lastMove.map((coord) => ({ coord, color: colorOf(player.id) })),
  );
}
