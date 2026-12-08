<script lang="ts">
  import { t } from '../i18n';
  import Setup from './screens/Setup.svelte';

  type Screen = 'setup';
  let screen: Screen = $state('setup');
</script>

<main>
  <h1>{t('app.title')}</h1>
  {#if screen === 'setup'}
    <Setup />
  {/if}
</main>
