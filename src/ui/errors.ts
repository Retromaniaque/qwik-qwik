import { t } from '../i18n';
import type { ErrorCode } from '../engine/result';

/**
 * Player-facing text for an engine error code. Written as a template literal so that the
 * compiler fails if an `ErrorCode` has no matching entry under `errors` in the language files.
 */
export function errorMessage(code: ErrorCode): string {
  return t(`errors.${code}`);
}
