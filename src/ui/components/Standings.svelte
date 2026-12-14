<script lang="ts">
  import { standings } from '../../engine/standings';
  import type { PlayerId } from '../../engine/types';
  import { t } from '../../i18n';

  let {
    players,
    nameOf = (id) => id,
  }: {
    players: readonly { readonly id: PlayerId; readonly score: number }[];
    /** Display name of a player (the id by default). */
    nameOf?: (id: PlayerId) => string;
  } = $props();
</script>

<ol class="standings">
  {#each standings({ players }) as entry (entry.playerId)}
    <li class:leader={entry.rank === 1}>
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

  .leader {
    font-weight: bold;
  }
</style>
