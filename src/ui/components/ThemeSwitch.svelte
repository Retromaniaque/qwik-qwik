<script lang="ts">
  import { t } from '../../i18n';
  import { theme } from '../store/theme.svelte';
</script>

<button
  type="button"
  role="switch"
  class="switch"
  aria-checked={theme.isDark}
  aria-label={t('theme.dark')}
  title={t('theme.dark')}
  onclick={() => theme.set(theme.isDark ? 'light' : 'dark')}
>
  <span class="icon" aria-hidden="true">☾</span>
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
</button>

<style>
  .switch {
    position: fixed;
    top: 0.5rem;
    right: 0.5rem;
    z-index: 10;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
  }

  .switch:focus-visible {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }

  .track {
    position: relative;
    width: 2rem;
    height: 1.1rem;
    border-radius: 999px;
    background: var(--muted);
  }

  .switch[aria-checked='true'] .track {
    background: var(--accent);
  }

  .thumb {
    position: absolute;
    top: 0.15rem;
    left: 0.15rem;
    width: 0.8rem;
    height: 0.8rem;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }

  .switch[aria-checked='true'] .thumb {
    transform: translateX(0.9rem);
  }

  @media (prefers-reduced-motion: reduce) {
    .thumb {
      transition: none;
    }
  }
</style>
