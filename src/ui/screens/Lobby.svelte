<script lang="ts">
  import { checkSettings, DEFAULT_SETTINGS, type HostSettings } from '../../engine/settings';
  import { t } from '../../i18n';
  import { inviteLink } from '../../net/gameCode';
  import SettingsFields from '../components/SettingsFields.svelte';
  import { errorMessage } from '../errors';
  import type { OnlineSession } from '../store/online.svelte';

  let { session }: { session: OnlineSession } = $props();

  const news = $derived(session.state);
  const link = $derived(session.code ? inviteLink(location.href, session.code) : undefined);
  // svelte-ignore state_referenced_locally
  let settings: HostSettings = $state.raw(session.host?.hostSettings ?? DEFAULT_SETTINGS);
  const check = $derived(checkSettings(settings, news.roster.length));
  let startError: string | undefined = $state();
  let copied = $state(false);

  function changeSettings(changed: HostSettings): void {
    settings = changed;
    const current = session.host?.hostSettings;
    const same =
      current?.copies === changed.copies &&
      current.handSize === changed.handSize &&
      current.mapSize === changed.mapSize;
    if (!same) session.setSettings(changed);
  }

  function kick(id: string, name: string): void {
    if (!confirm(t('hostControls.confirmKick', { name }))) return;
    const result = session.kick(id);
    startError = result.ok ? undefined : errorMessage(result.code);
  }

  function start(): void {
    const result = session.start();
    startError = result.ok ? undefined : errorMessage(result.code);
  }

  async function copyLink(): Promise<void> {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      copied = false;
    }
  }
</script>

<section>
  <h2>{t('online.lobby.title')}</h2>

  {#if session.code && link}
    <p>{t('online.lobby.code', { code: session.code })}</p>
    <p>
      <label>
        {t('online.lobby.link')}
        <input
          type="text"
          readonly
          value={link}
          onfocus={(event) => event.currentTarget.select()}
        />
      </label>
      <button type="button" onclick={copyLink}>{t('online.lobby.copy')}</button>
      {#if copied}<span role="status">{t('online.lobby.copied')}</span>{/if}
    </p>
  {/if}

  <h3>{t('online.lobby.players', { count: news.roster.length })}</h3>
  <ul class="roster">
    {#each news.roster as player (player.id)}
      <li class:offline={!player.connected}>
        {player.name}
        {#if player.id === news.playerId}<em>{t('online.lobby.you')}</em>{/if}
        {#if player.isHost}<em>{t('online.lobby.host')}</em>{/if}
        {#if !player.connected}<em>{t('online.lobby.disconnected')}</em>{/if}
        {#if session.isHost && !player.isHost}
          <button type="button" class="small" onclick={() => kick(player.id, player.name)}>
            {t('hostControls.kick', { name: player.name })}
          </button>
        {/if}
      </li>
    {/each}
  </ul>

  {#if session.isHost}
    <SettingsFields {settings} playerCount={news.roster.length} onchange={changeSettings} />
    <button type="button" class="primary" onclick={start} disabled={!check.ok}>
      {t('online.lobby.start')}
    </button>
    {#if startError}<p class="error" role="alert">{startError}</p>{/if}
  {:else}
    {#if news.settings}
      <p>{t('online.lobby.settings', { ...news.settings })}</p>
    {/if}
    <p role="status">{t('online.lobby.waitingHost')}</p>
  {/if}
</section>

<style>
  .roster {
    padding-left: 1.2rem;
  }

  .offline {
    color: var(--muted);
  }

  em {
    margin-left: 0.4rem;
    font-size: 0.9em;
  }

  input[readonly] {
    width: 22rem;
    max-width: 100%;
    margin-left: 0.5rem;
  }

  button {
    padding: 0.5rem 1rem;
    cursor: pointer;
  }

  button.small {
    margin-left: 0.5rem;
    padding: 0.15rem 0.5rem;
  }

  button:disabled {
    cursor: not-allowed;
  }

  .error {
    color: var(--error);
  }
</style>
