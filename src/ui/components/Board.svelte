<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity';
  import { isInBounds, placedTiles } from '../../engine/board';
  import type { Board, Coord, PlacedTile } from '../../engine/types';
  import { t } from '../../i18n';
  import {
    cellAt,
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

  let {
    board,
    mapSize,
    pending = [],
    hints = [],
    marks = [],
    oncellclick,
  }: {
    board: Board;
    mapSize: number;
    /** Tiles laid down this turn but not confirmed yet. */
    pending?: readonly PlacedTile[];
    /** Cells to highlight (suggestions only). */
    hints?: readonly Coord[];
    /** Tiles to ring in a color: the last move of each player. */
    marks?: readonly { readonly coord: Coord; readonly color: string }[];
    /** A click (not a drag) on a cell of the map. */
    oncellclick?: (coord: Coord) => void;
  } = $props();

  const KEY_STEP_CELLS = 3;
  const BUTTON_ZOOM = 1.25;
  /** A pointer that moves less than this many pixels is clicking, not dragging. */
  const DRAG_THRESHOLD = 6;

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

  // State of the current gesture, to tell a click from a drag or a pinch.
  let gestureStart: Point | undefined;
  let dragging = false;
  let multiTouch = false;

  function onpointerdown(event: PointerEvent): void {
    // Buttons keep their own clicks: capturing the pointer would redirect them to the board.
    if (event.target instanceof Element && event.target.closest('.controls')) return;
    container?.setPointerCapture(event.pointerId);
    const point = localPoint(event);
    if (pointers.size === 0) {
      gestureStart = point;
      dragging = false;
      multiTouch = false;
    } else {
      multiTouch = true;
    }
    pointers.set(event.pointerId, point);
  }

  function onpointermove(event: PointerEvent): void {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const next = localPoint(event);
    if (pointers.size === 1) {
      if (!dragging && gestureStart) {
        dragging = Math.hypot(next.x - gestureStart.x, next.y - gestureStart.y) > DRAG_THRESHOLD;
      }
      if (dragging) view = panBy(view, next.x - previous.x, next.y - previous.y, mapSize);
    } else if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
      if (other) view = pinch(view, size, [previous, other], [next, other], mapSize);
    }
    pointers.set(event.pointerId, next);
  }

  function onpointerup(event: PointerEvent): void {
    const isClick = pointers.size === 1 && !dragging && !multiTouch;
    pointers.delete(event.pointerId);
    if (!isClick || !oncellclick) return;
    const cell = cellAt(view, size, localPoint(event));
    if (isInBounds(mapSize, cell)) oncellclick(cell);
  }

  function onpointercancel(event: PointerEvent): void {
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
  {onpointerup}
  {onpointercancel}
  {onkeydown}
>
  <svg {width} {height} aria-hidden="false">
    <g {transform}>
      <rect class="map" x="0" y="0" width={mapSize} height={mapSize} />
      {#each hints as cell (`${cell.x},${cell.y}`)}
        <rect
          class="hint"
          x={cell.x + 0.06}
          y={cell.y + 0.06}
          width="0.88"
          height="0.88"
          rx="0.14"
        />
      {/each}
      {#each tiles as { coord, tile } (`${coord.x},${coord.y}`)}
        <g
          transform={`translate(${coord.x} ${coord.y}) scale(0.01)`}
          role="img"
          aria-label={tileLabel(tile)}
        >
          <TileGlyph {tile} />
        </g>
      {/each}
      {#each marks as { coord, color } (`${coord.x},${coord.y}`)}
        <g transform={`translate(${coord.x} ${coord.y}) scale(0.01)`} aria-hidden="true">
          <rect class="mark" x="6" y="6" width="88" height="88" rx="10" stroke={color} />
        </g>
      {/each}
      {#each pending as { coord, tile } (`${coord.x},${coord.y}`)}
        <g
          transform={`translate(${coord.x} ${coord.y}) scale(0.01)`}
          role="img"
          aria-label={tileLabel(tile)}
        >
          <TileGlyph {tile} />
          <rect class="pending" x="2" y="2" width="96" height="96" rx="14" />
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
    /* Fills the space its parent (a flex column) leaves free. */
    flex: 1 1 0;
    min-height: 200px;
    overflow: hidden;
    background: var(--board-bg);
    cursor: grab;
    touch-action: none;
    user-select: none;
  }

  .board:active {
    cursor: grabbing;
  }

  .board:focus-visible {
    outline: 3px solid var(--accent);
    outline-offset: -3px;
  }

  svg {
    display: block;
  }

  .hint {
    fill: var(--hint-fill);
    stroke: var(--hint);
    stroke-width: 0.04;
    stroke-dasharray: 0.12 0.08;
    pointer-events: none;
  }

  /* A tile laid down this turn but not confirmed yet: blue dashed outline. */
  .pending {
    fill: none;
    stroke: var(--accent);
    stroke-width: 6;
    stroke-dasharray: 14 8;
  }

  /* Ring of the last move of a player, inside the tile edge so it always stands on the dark face. */
  .mark {
    fill: none;
    stroke-width: 9;
    pointer-events: none;
  }

  .map {
    fill: var(--map-fill);
    stroke: var(--map-stroke);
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
