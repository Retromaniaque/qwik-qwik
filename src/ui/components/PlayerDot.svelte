<script lang="ts">
  let { color }: { color: string } = $props();
</script>

<!-- Decorative: the name next to it already says who the player is. -->
<span class="dot" style:background={color} aria-hidden="true"></span>

<style>
  .dot {
    display: inline-block;
    width: 0.75em;
    height: 0.75em;
    margin-right: 0.35em;
    border: 1px solid var(--dot-border);
    border-radius: 50%;
    vertical-align: baseline;
  }
</style>
