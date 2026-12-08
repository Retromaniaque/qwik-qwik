<script lang="ts">
  import type { Tile } from '../../engine/types';
  import { colorOf, TILE_BACKGROUND } from '../tiles/colors';
  import { shapeOf } from '../tiles/shapes';
  import { tileLabel } from '../tiles/label';

  let { tile, size = 56 }: { tile: Tile; size?: number } = $props();

  const color = $derived(colorOf(tile.color).hex);
  const path = $derived(shapeOf(tile.shape).path);
</script>

<svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={tileLabel(tile)}>
  <rect x="2" y="2" width="96" height="96" rx="14" fill={TILE_BACKGROUND} />
  <path d={path} fill={color} stroke={color} stroke-width="6" stroke-linejoin="round" />
</svg>
