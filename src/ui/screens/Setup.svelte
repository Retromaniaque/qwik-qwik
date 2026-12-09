<script lang="ts">
  import { CONFIG_LIMITS, type GameConfig } from '../../engine/config';
  import { t } from '../../i18n';
  import { errorMessage } from '../errors';
  import {
    checkSettings,
    DEFAULT_SETTINGS,
    isMapSmall,
    tileSummary,
    type HostSettings,
  } from '../model/lobbySettings';
  import { resizeNames, validateNames } from '../model/setup';

  let {
    onstart,
    initialNames = [],
    initialSettings = DEFAULT_SETTINGS,
    error,
  }: {
    onstart: (names: string[], config: GameConfig) => void;
    /** Names from the previous game, to start again with the same players. */
    initialNames?: readonly string[];
    /** Host settings from the previous game. */
    initialSettings?: HostSettings;
    error?: string;
  } = $props();

  const MAX_NAME_LENGTH = 20;
  const playerCounts = Array.from(
    { length: CONFIG_LIMITS.players.max - CONFIG_LIMITS.players.min + 1 },
    (_, index) => CONFIG_LIMITS.players.min + index,
  );
  const defaultName = (position: number): string => t('setup.defaultName', { n: position });

  // The props only give the starting values: the form owns its state afterwards.
  // svelte-ignore state_referenced_locally
  let names: string[] = $state(
    resizeNames(initialNames, initialNames.length || CONFIG_LIMITS.players.min, defaultName),
  );
  const nameIndices = $derived(names.map((_, index) => index));
  // svelte-ignore state_referenced_locally
  let copies: number | null = $state(initialSettings.copies);
  // svelte-ignore state_referenced_locally
  let handSize: number | null = $state(initialSettings.handSize);
  // svelte-ignore state_referenced_locally
  let mapSize: number | null = $state(initialSettings.mapSize);
  let formError: string | undefined = $state();

  // An empty number field is null: it becomes NaN so that the engine refuses it.
  const settings: HostSettings = $derived({
    copies: copies ?? Number.NaN,
    handSize: handSize ?? Number.NaN,
    mapSize: mapSize ?? Number.NaN,
  });
  const settingsCheck = $derived(checkSettings(settings, names.length));
  const summary = $derived(tileSummary(settings, names.length));
  const mapWarning = $derived(settingsCheck.ok && isMapSmall(settings));
  const settingsError = $derived.by(() => {
    if (settingsCheck.ok) return undefined;
    if (settingsCheck.code === 'NOT_ENOUGH_TILES') {
      return t('setup.notEnoughTiles', {
        total: summary.total,
        needed: summary.needed,
        hand: settings.handSize,
        players: names.length,
      });
    }
    return errorMessage(settingsCheck.code);
  });

  function setPlayerCount(count: number): void {
    names = resizeNames(names, count, defaultName);
  }

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    const checked = validateNames(names);
    if (!checked.ok) {
      formError = t(`setup.errors.${checked.error}`);
      return;
    }
    if (!settingsCheck.ok) return;
    formError = undefined;
    onstart(checked.names, settingsCheck.config);
  }
</script>

<section>
  <h2>{t('setup.title')}</h2>

  <form onsubmit={submit}>
    <p>
      <label>
        {t('setup.playerCount')}
        <select
          value={names.length}
          onchange={(event) => setPlayerCount(Number(event.currentTarget.value))}
        >
          {#each playerCounts as count (count)}
            <option value={count}>{count}</option>
          {/each}
        </select>
      </label>
    </p>

    <ul class="names">
      {#each nameIndices as index (index)}
        <li>
          <label>
            {t('setup.playerName', { n: index + 1 })}
            <input type="text" maxlength={MAX_NAME_LENGTH} bind:value={names[index]} />
          </label>
        </li>
      {/each}
    </ul>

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
      {#if settingsError}
        <p class="error" role="alert">{settingsError}</p>
      {/if}
      {#if mapWarning}
        <p class="warning" role="status">{t('setup.settings.mapSmall')}</p>
      {/if}
    </fieldset>

    <button type="submit" disabled={!settingsCheck.ok}>{t('setup.start')}</button>
  </form>

  {#if formError ?? error}
    <p class="error" role="alert">{formError ?? error}</p>
  {/if}
</section>

<style>
  .names {
    margin: 0 0 1rem;
    padding: 0;
    list-style: none;
  }

  .names li {
    margin-bottom: 0.5rem;
  }

  label input {
    margin-left: 0.5rem;
  }

  button {
    padding: 0.5rem 1rem;
    cursor: pointer;
  }

  button:disabled {
    cursor: not-allowed;
  }

  .settings {
    margin: 0 0 1rem;
  }

  .settings input[type='number'] {
    width: 5rem;
  }

  .summary {
    color: #475569;
  }

  .warning {
    color: #92400e;
  }

  .error {
    color: #b91c1c;
  }
</style>
