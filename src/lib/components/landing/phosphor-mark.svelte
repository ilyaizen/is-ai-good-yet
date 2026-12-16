<script lang="ts" module>
  export type PhosphorMood = "neutral" | "yes" | "mid" | "no";
</script>

<script lang="ts">
  // 18x16 pixel grid, mirrored on x: column c reflects to 17 - c.
  // Bezel is an even-odd ring with stepped corners; the screen stays empty so the glass shows through.
  const BODY =
    "M2 0H16V1H17V2H18V11H17V12H16V13H2V12H1V11H0V2H1V1H2Z" +
    "M3 2H15V3H16V10H15V11H3V10H2V3H3Z" +
    "M7 13h4v1H7zM5 14h8v1H5zM3 15h12v1H3z";

  const FACES = {
    neutral: "M5 4h2v2H5zM11 4h2v2h-2zM7 8h4v1H7z",
    yes: "M6 4h1v1H6zM5 5h1v1H5zM7 5h1v1H7zM11 4h1v1h-1zM10 5h1v1h-1zM12 5h1v1h-1zM5 8h1v1H5zM6 9h6v1H6zM12 8h1v1h-1z",
    mid: "M5 5h2v1H5zM11 5h2v1h-2zM6 9h3v1H6zM9 8h3v1H9z",
    no: "M5 4h2v1H5zM6 5h2v1H6zM11 4h2v1h-2zM10 5h2v1h-2zM6 8h6v1H6zM5 9h1v1H5zM12 9h1v1h-1z"
  } as const satisfies Record<PhosphorMood, string>;

  let { mood = "neutral" }: { mood?: PhosphorMood } = $props();
</script>

<svg
  class="phosphor-mark"
  viewBox="0 0 18 16"
  fill="currentColor"
  shape-rendering="crispEdges"
  aria-hidden="true"
  focusable="false"
  data-mood={mood}
>
  <path d={BODY} fill-rule="evenodd" />
  <path d={FACES[mood]} />
</svg>

<style>
  /* Size comes from the parent's width; color from currentColor. */
  .phosphor-mark {
    display: block;
    width: 100%;
    height: auto;
    filter: drop-shadow(0 0 5px var(--td-glow));
  }

  @media print, (forced-colors: active), (prefers-contrast: more) {
    .phosphor-mark {
      filter: none;
    }
  }
</style>
