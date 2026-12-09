import { t } from '../i18n';
import type { RejectCode } from '../net/protocol';

/**
 * Player-facing text for an engine or network error code. Written as a template literal so that the
 * compiler fails if a code has no matching entry under `errors` in the language files.
 */
export function errorMessage(code: RejectCode): string {
  return t(`errors.${code}`);
}
