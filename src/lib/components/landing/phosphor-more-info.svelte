<script lang="ts">
  import themes from "$lib/data/themes.json"
  import type { PageData } from "../../../routes/$types"

  let { quotes }: { quotes: PageData["detailQuotes"] } = $props()

  const groups = [
    { key: "positive", label: "The good" },
    { key: "neutral", label: "The mixed" },
    { key: "negative", label: "The bad" },
  ] as const
</script>

<section id="details" class="ph-details scr-panel" aria-labelledby="ph-details-heading">
  <h2 id="ph-details-heading" class="scr-bar">Key themes</h2>
  <p class="summary">
    Some developers say AI helps small teams ship faster. Others point to time spent reviewing code, unreliable results,
    lost skills and uncertain costs. These are recurring arguments, not a poll of all developers.
  </p>

  <div class="themes">
    {#each groups as group (group.key)}
      {@const quote = quotes.find((item) => item.sentiment === group.key)}
      <section class="theme {group.key}" aria-label={group.label}>
        <h3 class="scr-label">{group.label}</h3>
        {#if quote}
          <blockquote>
            <p><q>{quote.text}</q></p>
            <a href={`https://news.ycombinator.com/item?id=${quote.hnId}`}>Read the HN discussion</a>
          </blockquote>
        {/if}
        <ul>
          {#each themes[group.key].slice(0, 3) as theme (theme.title)}
            <li>
              <details>
                <summary>{theme.title}</summary>
                <p>{theme.description}</p>
              </details>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
</section>

<style>
  .ph-details {
    --pad: clamp(0.9rem, 2.2vw, 1.25rem);
    container-type: inline-size;
    scroll-margin-top: 6rem;
  }

  /* .scr-bar owns the inverse title strip; only the heading margin is reset here. */
  h2 {
    margin: 0;
  }

  .summary {
    max-width: 66ch;
    margin: 0;
    padding: var(--pad);
    color: var(--td-muted);
  }

  .summary,
  blockquote p,
  details p {
    font-family: var(--font-sans);
    font-size: 1rem;
    line-height: 1.65;
  }

  .themes {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .theme {
    min-width: 0;
    padding: var(--pad);
    border-top: 1px solid var(--td-rule-soft);
    overflow-wrap: anywhere;
  }

  /* Tone words use the semantic ink tokens so small text holds AA in both themes. */
  .positive { --theme-tone: var(--td-pos); --theme-ink: var(--td-pos-ink, var(--td-pos)); }
  .neutral { --theme-tone: var(--td-neu); --theme-ink: var(--td-neu-ink, var(--td-neu)); }
  .negative { --theme-tone: var(--td-neg); --theme-ink: var(--td-neg-ink, var(--td-neg)); }

  h3 {
    margin: 0 0 0.75rem;
    color: var(--theme-ink);
  }

  blockquote {
    margin: 0 0 0.75rem;
    padding-inline-start: 0.75rem;
    border-inline-start: 2px solid var(--theme-tone);
    color: var(--td-ink);
  }

  blockquote p { margin: 0 0 0.3rem; }

  /* Block padding keeps this standalone link a comfortable touch target. */
  a {
    display: inline-block;
    padding-block: 0.4rem;
    color: var(--td-accent);
    font-size: var(--ph-caption);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  ul { margin: 0; padding: 0; list-style: none; }

  details { border-top: 1px solid var(--td-rule-soft); }

  summary {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 2.75rem;
    padding-block: 0.35rem;
    list-style: none;
    cursor: pointer;
    color: var(--td-ink);
    font-family: var(--font-mono);
    font-size: 0.875rem;
  }

  summary::-webkit-details-marker { display: none; }

  /* The "/ ''" form keeps the glyph out of the accessible name where supported. */
  summary::before {
    content: "+";
    content: "+" / "";
    flex: none;
    width: 1ch;
    color: var(--td-accent);
  }

  details[open] summary::before {
    content: "−";
    content: "−" / "";
  }

  summary:hover { color: var(--td-accent); }

  details p { margin: 0 0 0.75rem; color: var(--td-muted); }

  :is(summary, a):focus-visible {
    outline: 2px solid var(--td-accent);
    outline-offset: 2px;
  }

  @container (min-width: 52rem) {
    .themes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .theme + .theme { border-inline-start: 1px solid var(--td-rule-soft); }
  }
</style>
