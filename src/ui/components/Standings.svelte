<script lang="ts">
  import { standings } from '../../engine/standings';
  import type { GameState } from '../../engine/types';
  import { t } from '../../i18n';

  let { state }: { state: GameState } = $props();
</script>

<ol class="standings">
  {#each standings(state) as entry (entry.playerId)}
    <li class:leader={entry.rank === 1}>
      {t('play.rank', { rank: entry.rank, name: entry.playerId, score: entry.score })}
    </li>
  {/each}
</ol>

<style>
  .standings {
    margin: 0 0 1rem;
    padding-left: 0;
    list-style: none;
  }

  .leader {
    font-weight: bold;
  }
</style>
