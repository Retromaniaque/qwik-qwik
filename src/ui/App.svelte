<script lang="ts">
  import { t } from '../i18n';
  import Gallery from './screens/Gallery.svelte';
  import Setup from './screens/Setup.svelte';

  type Screen = 'setup' | 'gallery';

  // The tile gallery is a development page, reachable at /#gallery only in dev mode.
  const initialScreen: Screen =
    import.meta.env.DEV && location.hash === '#gallery' ? 'gallery' : 'setup';
  let screen: Screen = $state(initialScreen);
</script>

<main>
  <h1>{t('app.title')}</h1>
  {#if screen === 'setup'}
    <Setup />
  {:else if screen === 'gallery'}
    <Gallery />
  {/if}
</main>
