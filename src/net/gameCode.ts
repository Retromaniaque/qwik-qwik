/** Letters and digits that are hard to confuse when read aloud or typed (no 0/O, 1/I/L). */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 4;
/** Prefix of every peer id, to avoid collisions on the shared public signalling service. */
export const PEER_ID_PREFIX = 'qwikqwik-';

/** A new random game code such as `K7QM`. `random` returns a number in [0, 1). */
export function generateCode(random: () => number): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    const index = Math.min(ALPHABET.length - 1, Math.floor(random() * ALPHABET.length));
    code += ALPHABET.charAt(index);
  }
  return code;
}

/** Cleans what a player typed or pasted: upper case, no spaces. Returns undefined if invalid. */
export function normalizeCode(input: string): string | undefined {
  const code = input.trim().toUpperCase();
  const valid = code.length === CODE_LENGTH && [...code].every((char) => ALPHABET.includes(char));
  return valid ? code : undefined;
}

export function peerIdFromCode(code: string): string {
  return `${PEER_ID_PREFIX}${code}`;
}

/** Invitation link: the game address followed by `#CODE`. */
export function inviteLink(gameUrl: string, code: string): string {
  const base = gameUrl.split('#')[0] ?? gameUrl;
  return `${base}#${code}`;
}

/** The code in an address fragment such as `#K7QM`, if there is a valid one. */
export function codeFromHash(hash: string): string | undefined {
  return normalizeCode(hash.startsWith('#') ? hash.slice(1) : hash);
}
