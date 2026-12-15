<script lang="ts">
  import { CONFIG_LIMITS } from '../../engine/config';
  import { checkSettings, isMapSmall, tileSummary, type HostSettings } from '../../engine/settings';
  import { t } from '../../i18n';
  import { errorMessage } from '../errors';

  let {
    settings: initial,
    playerCount,
    onchange,
  }: {
    /** Starting values: the fields own their state afterwards. */
    settings: HostSettings;
    playerCount: number;
    onchange: (settings: HostSettings) => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let copies: number | null = $state(initial.copies);
  // svelte-ignore state_referenced_locally
  let handSize: number | null = $state(initial.handSize);
  // svelte-ignore state_referenced_locally
  let mapSize: number | null = $state(initial.mapSize);

  // An empty number field is null: it becomes NaN so that the engine refuses it.
  const settings: HostSettings = $derived({
    copies: copies ?? Number.NaN,
    handSize: handSize ?? Number.NaN,
    mapSize: mapSize ?? Number.NaN,
  });
  const check = $derived(checkSettings(settings, playerCount));
  const summary = $derived(tileSummary(settings, playerCount));
  const mapWarning = $derived(check.ok && isMapSmall(settings));
  const problem = $derived.by(() => {
    if (check.ok) return undefined;
    if (check.code === 'NOT_ENOUGH_TILES') {
      return t('setup.notEnoughTiles', {
        total: summary.total,
        needed: summary.needed,
        hand: settings.handSize,
        players: playerCount,
      });
    }
    return errorMessage(check.code);
  });

  $effect(() => {
    onchange(settings);
  });
</script>

<fieldset class="settings">
  <legend>{t('setup.settings.title')}</legend>
  <p>
    <label>
      {t('setup.settings.copies')}
      <input
        type="number"
        min={CONFIG_LIMITS.copies.min}
        max={CONFIG_LIMITS.copies.max}
        step="1"
        bind:value={copies}
      />
    </label>
  </p>
  <p>
    <label>
      {t('setup.settings.handSize')}
      <input
        type="number"
        min={CONFIG_LIMITS.handSize.min}
        max={CONFIG_LIMITS.handSize.max}
        step="1"
        bind:value={handSize}
      />
    </label>
  </p>
  <p>
    <label>
      {t('setup.settings.mapSize')}
      <input
        type="number"
        min={CONFIG_LIMITS.mapSize.min}
        max={CONFIG_LIMITS.mapSize.max}
        step="2"
        bind:value={mapSize}
      />
    </label>
  </p>
  <p class="summary">{t('setup.settings.summary', summary)}</p>
  {#if problem}
    <p class="error" role="alert">{problem}</p>
  {/if}
  {#if mapWarning}
    <p class="warning" role="status">{t('setup.settings.mapSmall')}</p>
  {/if}
</fieldset>

<style>
  .settings {
    margin: 0 0 1rem;
  }

  label input {
    margin-left: 0.5rem;
  }

  .settings input[type='number'] {
    width: 5rem;
  }

  .summary {
    color: var(--muted);
  }

  .error {
    color: var(--error);
  }

  .warning {
    color: var(--warning);
  }
</style>
