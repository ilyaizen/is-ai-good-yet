<script lang="ts">
  import { devicePixelRatio } from "svelte/reactivity/window";
  import { v12Effects } from "$lib/state/v12-effects.svelte";

  const filterId = $props.id();
  const dpr = $derived(devicePixelRatio.current ?? 1);
  // Whole device pixels keep neighboring raster lines even at fractional browser zoom.
  const row = $derived(Math.max(1, Math.round(dpr)) / dpr);
</script>

{#if v12Effects.crt}
  <svg class="crt-defs" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <filter id={filterId} color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%">
        <!-- Keep green registered and most of each outer beam in place so small type stays sharp. -->
        <feColorMatrix in="SourceGraphic" values=".72 0 0 0 0  0 1 0 0 0  0 0 .72 0 0  0 0 0 1 0" result="core" />
        <feOffset in="SourceGraphic" dx="-1" result="left" />
        <feColorMatrix in="left" values=".28 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feOffset in="SourceGraphic" dx="1" result="right" />
        <feColorMatrix in="right" values="0 0 0 0 0  0 0 0 0 0  0 0 .28 0 0  0 0 0 1 0" result="blue" />
        <feComposite in="red" in2="blue" operator="arithmetic" k2="1" k3="1" result="fringe" />
        <feComposite in="core" in2="fringe" operator="arithmetic" k2="1" k3="1" />
      </filter>
    </defs>
  </svg>
  <div class="crt-layer crt-raster" aria-hidden="true" style:--row={`${row}px`}></div>
  <div class="crt-layer crt-glass" aria-hidden="true" style:--registration={`url(#${filterId})`}></div>
{/if}

<style>
  .crt-defs {
    position: absolute;
    pointer-events: none;
  }

  .crt-layer {
    position: fixed;
    inset: 0;
    z-index: 55;
    pointer-events: none;
  }

  .crt-raster {
    background: repeating-linear-gradient(
      to bottom,
      var(--palette-gray-950) 0 var(--row),
      var(--palette-gray-400) var(--row) calc(2 * var(--row))
    );
    mix-blend-mode: hard-light;
    opacity: 0.19;
  }

  /* farthest-corner makes 100% land exactly on the corners (edge midpoints sit at ~71%), so the
     roll-off is invisible in the middle and eased toward full vignette only at the corners. */
  .crt-glass {
    background: radial-gradient(
      ellipse farthest-corner at 50% 50%,
      transparent 58%,
      color-mix(in oklch, var(--phosphor-vignette) 6%, transparent) 72%,
      color-mix(in oklch, var(--phosphor-vignette) 22%, transparent) 82%,
      color-mix(in oklch, var(--phosphor-vignette) 55%, transparent) 92%,
      var(--phosphor-vignette) 100%
    );
    box-shadow: inset 0 0 clamp(1rem, 4vmin, 3rem) color-mix(in oklch, var(--phosphor-vignette) 40%, transparent);
  }

  /* Small screens keep the physical raster, not the extra full-screen color pass. */
  @media (min-width: 48rem) and (prefers-reduced-motion: no-preference) {
    .crt-glass {
      backdrop-filter: var(--registration) saturate(1.08) contrast(1.06) brightness(1.02);
    }
  }

  /* The backdrop filter re-runs over the whole viewport on every chart repaint while scrubbing. */
  :global(html.ph-scrubbing) .crt-glass {
    backdrop-filter: none;
  }

  :global(html.fx-off) .crt-layer {
    display: none;
  }

  @media print, (forced-colors: active), (prefers-contrast: more) {
    .crt-layer {
      display: none;
    }
  }
</style>
