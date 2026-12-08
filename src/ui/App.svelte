<script lang="ts">
  import { t } from '../i18n';
  import BoardDemo from './screens/BoardDemo.svelte';
  import Gallery from './screens/Gallery.svelte';
  import Setup from './screens/Setup.svelte';

  type Screen = 'setup' | 'gallery' | 'board-demo';

  // Development pages, reachable only in dev mode: /#gallery and /#board.
  function startScreen(): Screen {
    if (import.meta.env.DEV && location.hash === '#gallery') return 'gallery';
    if (import.meta.env.DEV && location.hash === '#board') return 'board-demo';
    return 'setup';
  }

  let screen: Screen = $state(startScreen());
</script>

<main>
  <h1>{t('app.title')}</h1>
  {#if screen === 'setup'}
    <Setup />
  {:else if screen === 'gallery'}
    <Gallery />
  {:else if screen === 'board-demo'}
    <BoardDemo />
  {/if}
</main>
