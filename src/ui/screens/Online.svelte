<script lang="ts">
  import { t } from '../../i18n';
  import { errorMessage } from '../errors';
  import type { OnlineSession } from '../store/online.svelte';
  import Lobby from './Lobby.svelte';
  import OnlinePlay from './OnlinePlay.svelte';

  let {
    session,
    onleave,
    reconnecting = false,
    onreconnect,
  }: {
    session: OnlineSession;
    onleave: () => void;
    /** The page is trying to get this player's seat back by itself. */
    reconnecting?: boolean;
    onreconnect?: () => void;
  } = $props();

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
  {#if reconnecting}
    <p role="status">{t('online.reconnecting')}</p>
  {:else if onreconnect && !session.isHost}
    <p><button type="button" onclick={onreconnect}>{t('online.reconnect')}</button></p>
  {/if}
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
    color: var(--error);
  }
</style>
