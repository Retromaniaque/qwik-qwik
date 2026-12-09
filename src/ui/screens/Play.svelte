<script lang="ts">
  import { standings, winners } from '../../engine/standings';
  import { t } from '../../i18n';
  import Board from '../components/Board.svelte';
  import Hand from '../components/Hand.svelte';
  import { errorMessage } from '../errors';
  import type { GameStore } from '../store/game.svelte';

  let { game }: { game: GameStore } = $props();

  const preview = $derived.by(() => {
    const evaluation = game.evaluation;
    if (evaluation.status === 'valid')
      return t('play.preview.valid', { points: evaluation.points });
    if (evaluation.status === 'invalid') return errorMessage(evaluation.code);
    return t('play.preview.empty');
  });

  const exchangePreview = $derived.by(() => {
    const evaluation = game.exchangeEvaluation;
    if (evaluation.status === 'valid')
      return t('play.exchange.count', { count: game.exchangeTiles.length });
    if (evaluation.status === 'invalid') return errorMessage(evaluation.code);
    return t('play.exchange.hint');
  });
</script>

<section class="play">
  <header>
    {#if game.state.phase === 'finished'}
      <h2>{t('play.finished')}</h2>
      <p>{t('play.winners', { names: winners(game.state).join(', ') })}</p>
    {:else}
      <h2>{t('play.turnOf', { name: game.current.id })}</h2>
      <p>{t('play.bag', { count: game.state.bag.length })}</p>
    {/if}
  </header>

  <Board
    board={game.state.board}
    mapSize={game.state.config.mapSize}
    pending={game.pending}
    hints={game.hints}
    oncellclick={(cell) => game.clickCell(cell)}
  />

  {#if game.state.phase === 'playing'}
    <div class="panel">
      <Hand
        tiles={game.remaining}
        selectedIndices={game.selectedIndices}
        owner={game.current.id}
        onselect={(index) => game.selectTile(index)}
      />

      {#if game.mode === 'exchange'}
        <p
          class="preview"
          class:invalid={game.exchangeEvaluation.status === 'invalid'}
          aria-live="polite"
        >
          {exchangePreview}
        </p>

        <div class="actions">
          <button
            type="button"
            onclick={() => game.confirmExchange()}
            disabled={game.exchangeEvaluation.status !== 'valid'}
          >
            {t('play.exchange.confirm')}
          </button>
          <button type="button" onclick={() => game.cancelExchange()}>
            {t('play.exchange.cancel')}
          </button>
        </div>
      {:else}
        <p class="preview" class:invalid={game.evaluation.status === 'invalid'} aria-live="polite">
          {preview}
        </p>

        <div class="actions">
          <button
            type="button"
            onclick={() => game.commit()}
            disabled={game.evaluation.status !== 'valid'}
          >
            {t('play.validate')}
          </button>
          <button type="button" onclick={() => game.undoAll()} disabled={game.pending.length === 0}>
            {t('play.undoAll')}
          </button>
          <button
            type="button"
            onclick={() => game.startExchange()}
            disabled={!game.canStartExchange}
          >
            {t('play.exchange.start')}
          </button>
        </div>
      {/if}
    </div>
  {/if}

  <h3>{t('play.scores')}</h3>
  <ol class="scores">
    {#each standings(game.state) as entry (entry.playerId)}
      <li>{t('play.scoreLine', { name: entry.playerId, score: entry.score })}</li>
    {/each}
  </ol>
</section>

<style>
  .panel {
    margin: 1rem 0;
  }

  .preview {
    min-height: 1.5em;
  }

  .preview.invalid {
    color: #b91c1c;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .actions button {
    padding: 0.5rem 1rem;
    cursor: pointer;
  }

  .actions button:disabled {
    cursor: not-allowed;
  }
</style>
