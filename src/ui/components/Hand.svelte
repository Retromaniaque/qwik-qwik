<script lang="ts">
  import type { Tile } from '../../engine/types';
  import { t } from '../../i18n';
  import { tileLabel } from '../tiles/label';
  import TileView from './TileView.svelte';

  let {
    tiles,
    selectedIndices,
    owner,
    onselect,
  }: {
    tiles: readonly Tile[];
    selectedIndices: readonly number[];
    owner: string;
    onselect: (index: number) => void;
  } = $props();
</script>

<ul class="hand" aria-label={t('play.hand', { name: owner })}>
  {#each tiles as tile, index (index)}
    <li>
      <button
        type="button"
        class:selected={selectedIndices.includes(index)}
        aria-pressed={selectedIndices.includes(index)}
        aria-label={tileLabel(tile)}
        onclick={() => onselect(index)}
      >
        <TileView {tile} size={56} />
      </button>
    </li>
  {/each}
</ul>

<style>
  .hand {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  button {
    display: block;
    padding: 2px;
    border: 3px solid transparent;
    border-radius: 14px;
    background: none;
    cursor: pointer;
  }

  button:focus-visible {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }

  button.selected {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
</style>
