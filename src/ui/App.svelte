<script lang="ts">
  import { DEFAULT_CONFIG } from '../engine/config';
  import { createGame } from '../engine/game';
  import { t } from '../i18n';
  import { errorMessage } from './errors';
  import BoardDemo from './screens/BoardDemo.svelte';
  import Gallery from './screens/Gallery.svelte';
  import Play from './screens/Play.svelte';
  import Setup from './screens/Setup.svelte';
  import { GameStore } from './store/game.svelte';

  type Screen = 'setup' | 'play' | 'gallery' | 'board-demo';

  // Development pages, reachable only in dev mode: /#gallery and /#board.
  function startScreen(): Screen {
    if (import.meta.env.DEV && location.hash === '#gallery') return 'gallery';
    if (import.meta.env.DEV && location.hash === '#board') return 'board-demo';
    return 'setup';
  }

  let screen: Screen = $state(startScreen());
  let game: GameStore | undefined = $state.raw();
  let setupError: string | undefined = $state();

  function startGame(names: string[]): void {
    // The seed is chosen here, outside the engine, which never calls Math.random().
    const seed = Math.floor(Math.random() * 2 ** 31);
    const created = createGame(DEFAULT_CONFIG, names, seed);
    if (!created.ok) {
      setupError = errorMessage(created.error.code);
      return;
    }
    game = new GameStore(created.value);
    screen = 'play';
  }
</script>

<main>
  <h1>{t('app.title')}</h1>
  {#if screen === 'setup'}
    <Setup onstart={startGame} error={setupError} />
  {:else if screen === 'play' && game}
    <Play {game} />
  {:else if screen === 'gallery'}
    <Gallery />
  {:else if screen === 'board-demo'}
    <BoardDemo />
  {/if}
</main>
