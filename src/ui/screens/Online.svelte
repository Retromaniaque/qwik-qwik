<script lang="ts">
  import { t } from '../../i18n';
  import { errorMessage } from '../errors';
  import type { OnlineSession } from '../store/online.svelte';
  import Lobby from './Lobby.svelte';
  import OnlinePlay from './OnlinePlay.svelte';

  let { session, onleave }: { session: OnlineSession; onleave: () => void } = $props();

  const status = $derived(session.state.status);

  function leave(): void {
    if (session.isHost && status === 'playing' && !confirm(t('online.confirmLeaveHost'))) return;
    session.leave();
    onleave();
  }
</script>

{#if status === 'lobby'}
  <Lobby {session} />
{:else if status === 'playing'}
  <OnlinePlay {session} onexit={leave} />
{:else if status === 'connecting'}
  {#if session.state.rejection}
    <p class="error" role="alert">{errorMessage(session.state.rejection)}</p>
  {:else}
    <p role="status">{t('online.connecting')}</p>
  {/if}
{:else if status === 'kicked'}
  <p role="alert">{t('online.kicked')}</p>
{:else}
  <p role="alert">{t('online.closed')}</p>
{/if}

<p>
  <button type="button" onclick={leave}>
    {status === 'lobby' || status === 'playing' ? t('online.leave') : t('online.backHome')}
  </button>
</p>

<style>
  button {
    padding: 0.5rem 1rem;
    cursor: pointer;
  }

  .error {
    color: #b91c1c;
  }
</style>
