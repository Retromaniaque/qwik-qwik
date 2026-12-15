<script lang="ts">
  import { t } from '../../i18n';
  import { errorMessage } from '../errors';
  import type { OnlineSession } from '../store/online.svelte';

  let { session }: { session: OnlineSession } = $props();

  const view = $derived(session.state.view);
  const currentId = $derived(view?.players[view.currentPlayerIndex]?.id);
  const current = $derived(session.state.roster.find((player) => player.id === currentId));
  const others = $derived(session.state.roster.filter((player) => !player.isHost));
  let problem: string | undefined = $state();

  function report(result: { ok: true } | { ok: false; code: Parameters<typeof errorMessage>[0] }) {
    problem = result.ok ? undefined : errorMessage(result.code);
  }

  function kick(id: string, name: string): void {
    if (confirm(t('hostControls.confirmKick', { name }))) report(session.kick(id));
  }

  function end(): void {
    if (confirm(t('hostControls.confirmEnd'))) report(session.endGame());
  }
</script>

<details class="controls">
  <summary>{t('hostControls.title')}</summary>

  <ul>
    {#each others as player (player.id)}
      <li>
        <button type="button" onclick={() => kick(player.id, player.name)}>
          {t('hostControls.kick', { name: player.name })}
        </button>
      </li>
    {/each}
  </ul>

  <p>
    <button
      type="button"
      onclick={() => report(session.skipDisconnectedTurn())}
      disabled={!current || current.connected}
    >
      {t('hostControls.skip', { name: current?.name ?? '' })}
    </button>
    <small>{t('hostControls.skipHint')}</small>
  </p>

  <p><button type="button" onclick={end}>{t('hostControls.end')}</button></p>

  {#if problem}<p class="error" role="alert">{problem}</p>{/if}
</details>

<style>
  .controls {
    margin: 1rem 0;
  }

  ul {
    padding-left: 1.2rem;
  }

  button {
    padding: 0.35rem 0.8rem;
    cursor: pointer;
  }

  button:disabled {
    cursor: not-allowed;
  }

  .error {
    color: var(--error);
  }
</style>
