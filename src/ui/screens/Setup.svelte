<script lang="ts">
  import { CONFIG_LIMITS, type GameConfig } from '../../engine/config';
  import { t } from '../../i18n';
  import { checkSettings, DEFAULT_SETTINGS, type HostSettings } from '../../engine/settings';
  import SettingsFields from '../components/SettingsFields.svelte';
  import { resizeNames, validateNames } from '../model/setup';

  let {
    onstart,
    initialNames = [],
    initialSettings = DEFAULT_SETTINGS,
    error,
    onback,
  }: {
    onstart: (names: string[], config: GameConfig) => void;
    /** Names from the previous game, to start again with the same players. */
    initialNames?: readonly string[];
    /** Host settings from the previous game. */
    initialSettings?: HostSettings;
    error?: string;
    onback?: () => void;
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
  // Updated by the settings fields. The engine says whether they allow a game.
  // svelte-ignore state_referenced_locally
  let settings: HostSettings = $state.raw(initialSettings);
  const settingsCheck = $derived(checkSettings(settings, names.length));
  let formError: string | undefined = $state();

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

    <SettingsFields
      {settings}
      playerCount={names.length}
      onchange={(changed) => (settings = changed)}
    />

    <button type="submit" disabled={!settingsCheck.ok}>{t('setup.start')}</button>
    {#if onback}
      <button type="button" onclick={onback}>{t('setup.back')}</button>
    {/if}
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

  .error {
    color: var(--error);
  }
</style>
