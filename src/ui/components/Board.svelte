<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity';
  import { placedTiles } from '../../engine/board';
  import type { Board } from '../../engine/types';
  import { t } from '../../i18n';
  import {
    initialViewport,
    moveCenter,
    panBy,
    pinch,
    zoomAt,
    type Point,
    type Size,
    type Viewport,
  } from '../model/viewport';
  import { tileLabel } from '../tiles/label';
  import TileGlyph from './TileGlyph.svelte';

  let { board, mapSize }: { board: Board; mapSize: number } = $props();

  const KEY_STEP_CELLS = 3;
  const BUTTON_ZOOM = 1.25;

  let container: HTMLDivElement | undefined = $state();
  let width = $state(800);
  let height = $state(600);
  const size: Size = $derived({ width, height });

  // The board has at most a few hundred tiles, so all of them are drawn; only the map
  // rectangle stands for the empty cells (no full grid is ever drawn).
  const tiles = $derived(placedTiles(board));
  // svelte-ignore state_referenced_locally
  let view: Viewport = $state(
    initialViewport(
      placedTiles(board).map((p) => p.coord),
      mapSize,
    ),
  );

  const transform = $derived(
    `translate(${width / 2 - view.cx * view.scale} ${height / 2 - view.cy * view.scale}) scale(${view.scale})`,
  );

  // --- Pointer Events: drag with one pointer, pinch with two -------------------------------

  const pointers = new SvelteMap<number, Point>();

  function localPoint(event: { clientX: number; clientY: number }): Point {
    const rect = container?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  }

  function onpointerdown(event: PointerEvent): void {
    container?.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, localPoint(event));
  }

  function onpointermove(event: PointerEvent): void {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const next = localPoint(event);
    if (pointers.size === 1) {
      view = panBy(view, next.x - previous.x, next.y - previous.y, mapSize);
    } else if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
      if (other) view = pinch(view, size, [previous, other], [next, other], mapSize);
    }
    pointers.set(event.pointerId, next);
  }

  function onpointerend(event: PointerEvent): void {
    pointers.delete(event.pointerId);
  }

  // --- Wheel: needs a non-passive listener to prevent the page from scrolling ----------------

  $effect(() => {
    const element = container;
    if (!element) return;
    const onwheel = (event: WheelEvent): void => {
      event.preventDefault();
      const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      view = zoomAt(view, size, localPoint(event), Math.exp(-pixels * 0.0015), mapSize);
    };
    element.addEventListener('wheel', onwheel, { passive: false });
    return () => element.removeEventListener('wheel', onwheel);
  });

  // --- Keyboard and buttons ---------------------------------------------------------------

  function zoomFromCenter(factor: number): void {
    view = zoomAt(view, size, { x: width / 2, y: height / 2 }, factor, mapSize);
  }

  function recenter(): void {
    view = initialViewport(
      tiles.map((p) => p.coord),
      mapSize,
    );
  }

  function onkeydown(event: KeyboardEvent): void {
    const handled = {
      ArrowLeft: () => (view = moveCenter(view, -KEY_STEP_CELLS, 0, mapSize)),
      ArrowRight: () => (view = moveCenter(view, KEY_STEP_CELLS, 0, mapSize)),
      ArrowUp: () => (view = moveCenter(view, 0, -KEY_STEP_CELLS, mapSize)),
      ArrowDown: () => (view = moveCenter(view, 0, KEY_STEP_CELLS, mapSize)),
      '+': () => zoomFromCenter(BUTTON_ZOOM),
      '=': () => zoomFromCenter(BUTTON_ZOOM),
      '-': () => zoomFromCenter(1 / BUTTON_ZOOM),
      Home: recenter,
    }[event.key];
    if (!handled) return;
    event.preventDefault();
    handled();
  }
</script>

<!-- The board is a custom pan/zoom widget: it must take keyboard focus and pointer input. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="board"
  bind:this={container}
  bind:clientWidth={width}
  bind:clientHeight={height}
  role="application"
  aria-label={t('board.label')}
  tabindex="0"
  {onpointerdown}
  {onpointermove}
  onpointerup={onpointerend}
  onpointercancel={onpointerend}
  {onkeydown}
>
  <svg {width} {height} aria-hidden="false">
    <g {transform}>
      <rect class="map" x="0" y="0" width={mapSize} height={mapSize} />
      {#each tiles as { coord, tile } (`${coord.x},${coord.y}`)}
        <g
          transform={`translate(${coord.x} ${coord.y}) scale(0.01)`}
          role="img"
          aria-label={tileLabel(tile)}
        >
          <TileGlyph {tile} />
        </g>
      {/each}
    </g>
  </svg>

  <div class="controls">
    <button
      type="button"
      onclick={() => zoomFromCenter(BUTTON_ZOOM)}
      aria-label={t('board.zoomIn')}
    >
      +
    </button>
    <button
      type="button"
      onclick={() => zoomFromCenter(1 / BUTTON_ZOOM)}
      aria-label={t('board.zoomOut')}
    >
      −
    </button>
    <button type="button" onclick={recenter} aria-label={t('board.recenter')}>⌖</button>
  </div>
</div>

<style>
  .board {
    position: relative;
    width: 100%;
    height: 70vh;
    min-height: 320px;
    overflow: hidden;
    background: #d8dee9;
    cursor: grab;
    touch-action: none;
    user-select: none;
  }

  .board:active {
    cursor: grabbing;
  }

  .board:focus-visible {
    outline: 3px solid #2563eb;
    outline-offset: -3px;
  }

  svg {
    display: block;
  }

  .map {
    fill: #f6f7fb;
    stroke: #8793a8;
    stroke-width: 0.05;
  }

  .controls {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .controls button {
    width: 36px;
    height: 36px;
    font-size: 1.2rem;
    cursor: pointer;
  }
</style>
