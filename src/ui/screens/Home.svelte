<script lang="ts">
  import { t } from '../../i18n';
  import { MAX_NAME_LENGTH } from '../../net/protocol';
  import { normalizeCode } from '../../net/gameCode';

  let {
    initialCode = '',
    busy = false,
    error,
    onsingle,
    onhost,
    onjoin,
    saved,
    onresume,
    onforget,
  }: {
    /** Code from an invitation link, if any. */
    initialCode?: string;
    /** A connection is being set up. */
    busy?: boolean;
    error?: string;
    onsingle: () => void;
    onhost: (name: string) => void;
    onjoin: (code: string, name: string) => void;
    /** A game this browser can carry on (after a reload, for example). */
    saved?: { readonly code: string };
    onresume?: () => void;
    onforget?: () => void;
  } = $props();

  let name = $state('');
  // svelte-ignore state_referenced_locally
  let code = $state(initialCode);
  let formError: string | undefined = $state();

  function checkedName(): string | undefined {
    const trimmed = name.trim();
    if (trimmed === '') {
      formError = t('home.errors.NAME_EMPTY');
      return undefined;
    }
    formError = undefined;
    return trimmed;
  }

  function host(): void {
    const checked = checkedName();
    if (checked) onhost(checked);
  }

  function join(event: SubmitEvent): void {
    event.preventDefault();
    const checked = checkedName();
    if (!checked) return;
    const normalized = normalizeCode(code);
    if (!normalized) {
      formError = t('home.errors.INVALID_CODE');
      return;
    }
    onjoin(normalized, checked);
  }
</script>

<section>
  <h2>{t('home.title')}</h2>

  {#if saved}
    <p class="saved">
      <button type="button" class="primary" onclick={onresume} disabled={busy}>
        {t('home.resume', { code: saved.code })}
      </button>
      <button type="button" onclick={onforget} disabled={busy}>{t('home.forget')}</button>
    </p>
  {/if}

  <p>
    <button type="button" class="primary" onclick={onsingle}>{t('home.single')}</button>
  </p>

  <form onsubmit={join}>
    <fieldset>
      <legend>{t('home.online')}</legend>
      {#if initialCode}
        <p class="invited">{t('home.invited', { code: initialCode })}</p>
      {/if}
      <p>
        <label>
          {t('home.name')}
          <input type="text" maxlength={MAX_NAME_LENGTH} bind:value={name} disabled={busy} />
        </label>
      </p>
      <p>
        <button type="button" onclick={host} disabled={busy}>{t('home.create')}</button>
      </p>
      <p>
        <label>
          {t('home.code')}
          <input
            type="text"
            class="code"
            maxlength="4"
            autocapitalize="characters"
            autocomplete="off"
            bind:value={code}
            disabled={busy}
          />
        </label>
        <button type="submit" disabled={busy}>{t('home.join')}</button>
      </p>
      {#if busy}
        <p role="status">{t('home.connecting')}</p>
      {/if}
    </fieldset>
  </form>

  {#if formError ?? error}
    <p class="error" role="alert">{formError ?? error}</p>
  {/if}
</section>

<style>
  label input {
    margin-left: 0.5rem;
  }

  .code {
    width: 5rem;
    text-transform: uppercase;
  }

  button {
    padding: 0.5rem 1rem;
    cursor: pointer;
  }

  button:disabled {
    cursor: not-allowed;
  }

  .invited {
    font-weight: bold;
  }

  .error {
    color: var(--error);
  }
</style>
