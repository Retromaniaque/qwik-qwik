<script lang="ts">
  import type { Tile } from '../../engine/types';
  import { tileLabel } from '../tiles/label';
  import TileGlyph from './TileGlyph.svelte';

  let { tile, size = 56 }: { tile: Tile; size?: number } = $props();
</script>

<svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={tileLabel(tile)}>
  <TileGlyph {tile} />
</svg>
