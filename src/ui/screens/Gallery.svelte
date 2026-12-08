<script lang="ts">
  import { t } from '../../i18n';
  import TileView from '../components/TileView.svelte';
  import { COLORS } from '../tiles/colors';
  import { SHAPES } from '../tiles/shapes';

  const colorIndices = COLORS.map((_, index) => index);
  const shapeIndices = SHAPES.map((_, index) => index);

  // Development page (#gallery): every tile, plus the palette as seen with color blindness.
  // The filters apply the same matrices as tiles/colorVision.ts (Machado et al. 2009).
  const visions = [
    { id: 'normal', matrix: null },
    {
      id: 'protanopia',
      matrix: '0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0',
    },
    {
      id: 'deuteranopia',
      matrix: '0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0',
    },
    {
      id: 'tritanopia',
      matrix: '1.256 -0.077 -0.179 0 0  -0.078 0.931 0.148 0 0  0.005 0.691 0.304 0 0  0 0 0 1 0',
    },
  ] as const;
</script>

<section>
  <h2>{t('gallery.title')}</h2>

  <svg width="0" height="0" aria-hidden="true" style="position: absolute">
    {#each visions as vision (vision.id)}
      {#if vision.matrix}
        <filter id={`vision-${vision.id}`}>
          <feColorMatrix type="matrix" values={vision.matrix} />
        </filter>
      {/if}
    {/each}
  </svg>

  {#each visions as vision (vision.id)}
    <h3>{t(`gallery.vision.${vision.id}`)}</h3>
    <div class="grid" style:filter={vision.matrix ? `url(#vision-${vision.id})` : 'none'}>
      {#each colorIndices as color (color)}
        {#each shapeIndices as shape (shape)}
          <TileView tile={{ color, shape }} size={48} />
        {/each}
      {/each}
    </div>
  {/each}
</section>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(6, 48px);
    gap: 6px;
    margin-bottom: 1.5rem;
  }
</style>
