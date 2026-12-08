import { t } from '../../i18n';
import type { Tile } from '../../engine/types';
import { colorOf } from './colors';
import { shapeOf } from './shapes';

/** Spoken/readable name of a tile, e.g. "étoile jaune". */
export function tileLabel(tile: Tile): string {
  return t('tile.label', {
    shape: t(`tile.shapes.${shapeOf(tile.shape).id}`),
    color: t(`tile.colors.${colorOf(tile.color).id}`),
  });
}
