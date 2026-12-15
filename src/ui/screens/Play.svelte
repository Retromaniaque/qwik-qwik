<script lang="ts">
  import { t } from '../../i18n';
  import Board from '../components/Board.svelte';
  import Hand from '../components/Hand.svelte';
  import PlayerDot from '../components/PlayerDot.svelte';
  import Standings from '../components/Standings.svelte';
  import { errorMessage } from '../errors';
  import type { TurnStore } from '../store/turn.svelte';

  let {
    game,
    onnewgame,
    exitLabel = t('play.newGame'),
    handover,
  }: {
    game: TurnStore;
    onnewgame: () => void;
    /** Text of the button shown when the game is over. */
    exitLabel?: string;
    /** Single-screen mode only: hides the hand between turns. */
    handover?: { readonly hidden: boolean; readonly onreveal: () => void };
  } = $props();

  const waiting = $derived(
    game.canAct ? undefined : t('play.waiting', { name: game.nameOf(game.currentId) }),
  );

  const preview = $derived.by(() => {
    if (waiting) return waiting;
    const evaluation = game.evaluation;
    if (evaluation.status === 'valid')
      return t('play.preview.valid', { points: evaluation.points });
    if (evaluation.status === 'invalid') return errorMessage(evaluation.code);
    return t('play.preview.empty');
  });

  const exchangePreview = $derived.by(() => {
    if (waiting) return waiting;
    const evaluation = game.exchangeEvaluation;
    if (evaluation.status === 'valid')
      return t('play.exchange.count', { count: game.exchangeTiles.length });
    if (evaluation.status === 'invalid') return errorMessage(evaluation.code);
    return t('play.exchange.hint');
  });

  const result = $derived.by(() => {
    const names = game.view.winners.map((id) => game.nameOf(id));
    const key = names.length > 1 ? 'play.tie' : 'play.winner';
    return t(key, { names: names.join(', ') });
  });
</script>

<section class="play">
  <header>
    <div class="status">
      {#if game.view.phase === 'finished'}
        <h2>{t('play.finished')}</h2>
        <p class="result">{result}</p>
      {:else}
        <h2 class:your-turn={game.canAct && game.isOnline}>
          <PlayerDot color={game.colorOf(game.currentId)} />
          {game.canAct && game.isOnline
            ? t('play.yourTurn')
            : t('play.turnOf', { name: game.nameOf(game.currentId) })}
        </h2>
        <p>{t('play.bag', { count: game.view.bagCount })}</p>
      {/if}
    </div>
    <h3 class="visually-hidden">{t('play.scores')}</h3>
    <Standings
      players={game.view.players}
      nameOf={(id) => game.nameOf(id)}
      colorOf={(id) => game.colorOf(id)}
    />
  </header>

  <Board
    board={game.view.board}
    mapSize={game.view.config.mapSize}
    pending={game.pending}
    hints={game.hints}
    marks={game.lastMoves}
    oncellclick={(cell) => game.clickCell(cell)}
  />

  {#if game.view.phase === 'finished'}
    <div class="panel">
      <button type="button" class="primary" onclick={onnewgame}>{exitLabel}</button>
    </div>
  {:else if handover?.hidden}
    <div class="panel handover" role="status">
      <p class="handover-title">
        {t('play.handover.title', { name: game.nameOf(game.currentId) })}
      </p>
      <p>{t('play.handover.note')}</p>
      <button type="button" class="primary" onclick={handover.onreveal}>
        {t('play.handover.reveal', { name: game.nameOf(game.currentId) })}
      </button>
    </div>
  {:else}
    <div class="panel">
      <Hand
        tiles={game.remaining}
        selectedIndices={game.selectedIndices}
        owner={game.nameOf(game.view.you)}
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

  {#if game.notice}
    <p class="error" role="alert">{errorMessage(game.notice)}</p>
  {/if}
</section>

<style>
  /* The whole game screen fits the window: header on top, board in the middle, hand below. */
  .play {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: 0.5rem;
    min-height: 0;
  }

  header {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 1.5rem;
    /* Room for the theme switch, fixed in the top right corner. */
    padding-right: 5rem;
  }

  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 1rem;
  }

  header h2,
  header p {
    margin: 0;
  }

  header h2 {
    font-size: 1.15rem;
  }

  header h2.your-turn {
    color: var(--ok);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .panel {
    flex: none;
    margin: 0;
  }

  .preview {
    margin: 0.5rem 0;
  }

  .error {
    flex: none;
    margin: 0;
  }

  .handover {
    padding: 1rem;
    border: 2px solid var(--accent);
    border-radius: 12px;
    background: var(--accent-faint);
  }

  .handover-title {
    margin-top: 0;
    font-size: 1.25rem;
    font-weight: bold;
  }

  .result {
    font-size: 1.25rem;
    font-weight: bold;
  }

  .preview {
    min-height: 1.5em;
  }

  .error {
    color: var(--error);
  }

  .preview.invalid {
    color: var(--error);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .actions button,
  .primary {
    padding: 0.5rem 1rem;
    cursor: pointer;
  }

  .actions button:disabled {
    cursor: not-allowed;
  }
</style>
