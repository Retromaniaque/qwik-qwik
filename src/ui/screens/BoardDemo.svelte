<script lang="ts">
  import { DEFAULT_CONFIG } from '../../engine/config';
  import { playRandomGame } from '../../engine/randomPlayer';
  import { t } from '../../i18n';
  import Board from '../components/Board.svelte';

  // Development page (#board): a board filled by random play, to try panning and zooming.
  const game = playRandomGame(DEFAULT_CONFIG, ['a', 'b', 'c'], 7, 90);
</script>

<section>
  <h2>{t('demo.boardTitle')}</h2>
  <div class="frame"><Board board={game.board} mapSize={game.config.mapSize} /></div>
</section>

<style>
  .frame {
    display: flex;
    flex-direction: column;
    height: 70vh;
  }
</style>
