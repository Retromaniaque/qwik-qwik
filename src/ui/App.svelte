<script lang="ts">
  import type { GameConfig } from '../engine/config';
  import { createGame } from '../engine/game';
  import { t } from '../i18n';
  import { devGameFor } from './dev';
  import { errorMessage } from './errors';
  import { DEFAULT_SETTINGS, type HostSettings } from '../engine/settings';
  import BoardDemo from './screens/BoardDemo.svelte';
  import Gallery from './screens/Gallery.svelte';
  import Play from './screens/Play.svelte';
  import Setup from './screens/Setup.svelte';
  import { GameStore } from './store/game.svelte';

  type Screen = 'setup' | 'play' | 'gallery' | 'board-demo';

  // Development pages, reachable only in dev mode:
  // /#gallery (tiles), /#board (a filled board), /#almost (empty bag), /#end (finished game).
  const devGame = import.meta.env.DEV ? devGameFor(location.hash) : undefined;

  function startScreen(): Screen {
    if (devGame) return 'play';
    if (import.meta.env.DEV && location.hash === '#gallery') return 'gallery';
    if (import.meta.env.DEV && location.hash === '#board') return 'board-demo';
    return 'setup';
  }

  let screen: Screen = $state(startScreen());
  let game: GameStore | undefined = $state.raw(devGame ? new GameStore(devGame) : undefined);
  let lastNames: string[] = $state(devGame ? devGame.players.map((p) => p.id) : []);
  let lastSettings: HostSettings = $state(
    devGame
      ? {
          copies: devGame.config.copies,
          handSize: devGame.config.handSize,
          mapSize: devGame.config.mapSize,
        }
      : DEFAULT_SETTINGS,
  );
  let setupError: string | undefined = $state();

  function startGame(names: string[], config: GameConfig): void {
    // The seed is chosen here, outside the engine, which never calls Math.random().
    const seed = Math.floor(Math.random() * 2 ** 31);
    const created = createGame(config, names, seed);
    if (!created.ok) {
      setupError = errorMessage(created.error.code);
      return;
    }
    setupError = undefined;
    lastNames = names;
    lastSettings = { copies: config.copies, handSize: config.handSize, mapSize: config.mapSize };
    game = new GameStore(created.value);
    screen = 'play';
  }

  function newGame(): void {
    game = undefined;
    screen = 'setup';
  }
</script>

<main>
  <h1>{t('app.title')}</h1>
  {#if screen === 'setup'}
    <Setup
      onstart={startGame}
      initialNames={lastNames}
      initialSettings={lastSettings}
      error={setupError}
    />
  {:else if screen === 'play' && game}
    <Play
      {game}
      onnewgame={newGame}
      handover={{ hidden: game.handHidden, onreveal: () => game?.revealHand() }}
    />
  {:else if screen === 'gallery'}
    <Gallery />
  {:else if screen === 'board-demo'}
    <BoardDemo />
  {/if}
</main>
