<script lang="ts">
  import type { GameConfig } from '../engine/config';
  import { createGame } from '../engine/game';
  import { t } from '../i18n';
  import { devGameFor } from './dev';
  import { errorMessage } from './errors';
  import { DEFAULT_SETTINGS, type HostSettings } from '../engine/settings';
  import { codeFromHash } from '../net/gameCode';
  import { ConnectError } from '../net/peerSession';
  import ThemeSwitch from './components/ThemeSwitch.svelte';
  import BoardDemo from './screens/BoardDemo.svelte';
  import Gallery from './screens/Gallery.svelte';
  import Home from './screens/Home.svelte';
  import Online from './screens/Online.svelte';
  import Play from './screens/Play.svelte';
  import Setup from './screens/Setup.svelte';
  import { GameStore } from './store/game.svelte';
  import type { OnlineSession } from './store/online.svelte';
  import { hostOnline, joinOnline } from './store/onlineConnect';
  import { clearHostRecord, clearSeatRecord, loadHostRecord, loadSeatRecord } from './store/saved';

  type Screen = 'home' | 'setup' | 'play' | 'online' | 'gallery' | 'board-demo';

  // Development pages, reachable only in dev mode:
  // /#gallery (tiles), /#board (a filled board), /#almost (empty bag), /#end (finished game).
  const devGame = import.meta.env.DEV ? devGameFor(location.hash) : undefined;

  function startScreen(): Screen {
    if (devGame) return 'play';
    if (import.meta.env.DEV && location.hash === '#gallery') return 'gallery';
    if (import.meta.env.DEV && location.hash === '#board') return 'board-demo';
    return 'home';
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

  // An invitation link ends with #CODE.
  const inviteCode = codeFromHash(location.hash) ?? '';
  let online: OnlineSession | undefined = $state.raw();
  let reconnectTries = $state(0);

  /** The game this browser could carry on: one it hosts, or a seat it holds. */
  function findSavedGame(): { code: string } | undefined {
    const hosted = loadHostRecord();
    if (hosted) return { code: hosted.code };
    const seat = loadSeatRecord();
    return seat ? { code: seat.code } : undefined;
  }
  let saved: { code: string } | undefined = $state(findSavedGame());
  let connecting = $state(false);
  let homeError: string | undefined = $state();

  function connectMessage(error: unknown): string {
    return t(`home.errors.${error instanceof ConnectError ? error.code : 'NETWORK'}`);
  }

  async function connect(open: () => Promise<OnlineSession>): Promise<void> {
    if (connecting) return;
    connecting = true;
    homeError = undefined;
    try {
      online = await open();
      screen = 'online';
    } catch (error) {
      homeError = connectMessage(error);
    } finally {
      connecting = false;
    }
  }

  function resume(): void {
    const hosted = loadHostRecord();
    const seat = loadSeatRecord();
    if (hosted) {
      const name = hosted.snapshot.seats.find((player) => player.isHost)?.name ?? '';
      void connect(() => hostOnline(name, hosted));
    } else if (seat) {
      void connect(() => joinOnline(seat.code, seat.name, seat.token));
    }
  }

  function forget(): void {
    clearHostRecord();
    clearSeatRecord();
    saved = undefined;
  }

  /** A player who types the code of a game they already sat in gets their seat back. */
  function join(code: string, name: string): void {
    const seat = loadSeatRecord();
    const token = seat?.code === code ? seat.token : undefined;
    void connect(() => joinOnline(code, name, token));
  }

  const RECONNECT_ATTEMPTS = 20;

  async function reconnectNow(): Promise<void> {
    const seat = loadSeatRecord();
    if (!seat || connecting) return;
    try {
      online = await joinOnline(seat.code, seat.name, seat.token);
      reconnectTries = 0;
    } catch {
      reconnectTries += 1;
    }
  }

  // A player whose link dropped tries to get their seat back by themselves, for a while.
  $effect(() => {
    const session = online;
    if (!session || session.isHost || session.hasLeft) return;
    if (session.state.status !== 'closed' || reconnectTries >= RECONNECT_ATTEMPTS) return;
    const timer = setTimeout(() => void reconnectNow(), reconnectTries === 0 ? 1000 : 3000);
    return () => clearTimeout(timer);
  });

  function manualReconnect(): void {
    reconnectTries = 0;
    void reconnectNow();
  }

  /** Leaving ends the host's game; a guest keeps their seat unless the game is over for them. */
  function leaveOnline(): void {
    const session = online;
    if (session?.isHost) {
      clearHostRecord();
    } else if (session) {
      const { status, view, rejection } = session.state;
      if (status !== 'playing' || view?.phase === 'finished' || rejection) clearSeatRecord();
    }
    online = undefined;
    reconnectTries = 0;
    saved = findSavedGame();
    screen = 'home';
  }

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

  /** The game screen fits the window instead of scrolling. */
  const inGame = $derived(
    (screen === 'play' && game !== undefined) ||
      (screen === 'online' && online?.state.status === 'playing'),
  );
</script>

<ThemeSwitch />

<main class:in-game={inGame}>
  {#if !inGame}<h1>{t('app.title')}</h1>{/if}
  {#if screen === 'home'}
    <Home
      initialCode={inviteCode}
      busy={connecting}
      error={homeError}
      onsingle={() => (screen = 'setup')}
      onhost={(name) => connect(() => hostOnline(name))}
      onjoin={join}
      {saved}
      onresume={resume}
      onforget={forget}
    />
  {:else if screen === 'online' && online}
    <Online
      session={online}
      onleave={leaveOnline}
      reconnecting={reconnectTries < RECONNECT_ATTEMPTS}
      onreconnect={manualReconnect}
    />
  {:else if screen === 'setup'}
    <Setup
      onstart={startGame}
      initialNames={lastNames}
      initialSettings={lastSettings}
      error={setupError}
      onback={() => (screen = 'home')}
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

<style>
  /* The default 8px body margin would make the full-height game screen overflow. */
  :global(body:has(main.in-game)) {
    margin: 0;
  }

  main.in-game {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    height: 100dvh;
    padding: 0.5rem;
    overflow: auto;
  }

  /* Leave button and host controls under the game: keep them to one slim line. */
  main.in-game > :global(p),
  main.in-game > :global(details) {
    flex: none;
    margin: 0.25rem 0 0;
  }
</style>
