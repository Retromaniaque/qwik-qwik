<script lang="ts">
  import { t } from '../../i18n';

  let { onstart, error }: { onstart: (names: string[]) => void; error?: string } = $props();

  // Minimal setup for now: two players with default names. Player names and count come later.
  const names = [t('setup.defaultName', { n: 1 }), t('setup.defaultName', { n: 2 })];
</script>

<section>
  <h2>{t('setup.title')}</h2>
  <button type="button" onclick={() => onstart(names)}>{t('setup.start')}</button>
  {#if error}
    <p role="alert">{error}</p>
  {/if}
</section>
