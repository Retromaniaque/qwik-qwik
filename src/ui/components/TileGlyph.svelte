<svelte:options namespace="svg" />

<script lang="ts">
  import type { Tile } from '../../engine/types';
  import { colorOf, TILE_BACKGROUND } from '../tiles/colors';
  import { shapeOf } from '../tiles/shapes';

  // The drawing of a tile in a 100 x 100 box, to be placed inside an <svg>.
  let { tile }: { tile: Tile } = $props();

  const color = $derived(colorOf(tile.color).hex);
  const path = $derived(shapeOf(tile.shape).path);
</script>

<rect x="2" y="2" width="96" height="96" rx="14" fill={TILE_BACKGROUND} />
<path d={path} fill={color} stroke={color} stroke-width="6" stroke-linejoin="round" />
