<script lang="ts">
  import { t } from '../../i18n';
  import { OnlineStore, type OnlineSession } from '../store/online.svelte';
  import HostControls from '../components/HostControls.svelte';
  import Play from './Play.svelte';

  let { session, onexit }: { session: OnlineSession; onexit: () => void } = $props();

  // svelte-ignore state_referenced_locally
  const store = new OnlineStore(session);

  // Each time the host sends news, forget the move being built if the game moved on.
  $effect(() => {
    void session.state.view;
    store.refresh();
  });
</script>

<Play game={store} onnewgame={onexit} exitLabel={t('online.backHome')} />

{#if session.isHost && store.view.phase === 'playing'}
  <HostControls {session} />
{/if}
