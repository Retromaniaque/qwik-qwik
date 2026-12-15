<script lang="ts">
  import { standings } from '../../engine/standings';
  import type { PlayerId } from '../../engine/types';
  import { t } from '../../i18n';
  import PlayerDot from './PlayerDot.svelte';

  let {
    players,
    nameOf = (id) => id,
    colorOf,
  }: {
    players: readonly { readonly id: PlayerId; readonly score: number }[];
    /** Display name of a player (the id by default). */
    nameOf?: (id: PlayerId) => string;
    /** Color of a player, shown as a dot before their line. */
    colorOf?: (id: PlayerId) => string;
  } = $props();
</script>

<ol class="standings">
  {#each standings({ players }) as entry (entry.playerId)}
    <li
      class:leader={entry.rank === 1}
      class:gold={entry.rank === 1}
      class:silver={entry.rank === 2}
      class:bronze={entry.rank === 3}
    >
      {#if colorOf}<PlayerDot color={colorOf(entry.playerId)} />{/if}
      {t('play.rank', { rank: entry.rank, name: nameOf(entry.playerId), score: entry.score })}
    </li>
  {/each}
</ol>

<style>
  .standings {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0;
    padding-left: 0;
    list-style: none;
  }

  li {
    padding: 0.1rem 0.6rem;
    border: 1px solid transparent;
    border-radius: 0.5rem;
  }

  .leader {
    font-weight: bold;
  }

  /* Medals: the rank number is in the text too, so the color is not the only cue. Players
     tied on score share the rank, and so the medal. From 4th place on there is no color. */
  .gold,
  .silver,
  .bronze {
    color: #1b1f2a;
  }

  .gold {
    background: #f5c542;
    border-color: #b8901a;
  }

  .silver {
    background: #d3d8e0;
    border-color: #8b94a3;
  }

  .bronze {
    background: #d99a62;
    border-color: #9c6128;
  }
</style>
