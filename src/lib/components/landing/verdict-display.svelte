<script lang="ts">
  import { onMount } from "svelte"
  import NumberFlow from "@number-flow/svelte"
  import type { WeeklySnapshot } from "$lib/server/db"
  import type { getStaticVerdictScore } from "$lib/static-data"
  import { v12Effects } from "$lib/state/v12-effects.svelte"
  import PhosphorMark from "./phosphor-mark.svelte"
  import {
    answerFor,
    formatInt,
    formatMediumDate,
    NO_CEILING,
    YES_FLOOR,
    type VerdictBand,
  } from "./phosphor-data"

  let {
    current,
    snapshot = null,
    exportedAt = null,
    tone = null,
    onReplay,
    replayDisabled = false,
    onBackToNow,
  }: {
    current: ReturnType<typeof getStaticVerdictScore>
    snapshot?: WeeklySnapshot | null
    exportedAt?: string | null
    tone?: VerdictBand | null
    onReplay?: () => void
    replayDisabled?: boolean
    onBackToNow?: () => void
  } = $props()

  // NumberFlow's Svelte 5 hydration path mismatches SSR markup. Keep the server and
  // first client render as plain text, then swap to NumberFlow after mount.
  let mounted = $state(false)
  onMount(() => {
    mounted = true
  })

  const score = $derived(snapshot ? snapshot.verdictScore : current.finalScore)
  const answer = $derived(answerFor(score))
  const verdictWord = $derived(answer.charAt(0) + answer.slice(1).toLowerCase())
  const positiveCount = $derived(snapshot ? snapshot.positiveCount : current.positiveCount)
  const neutralCount = $derived(snapshot ? snapshot.neutralCount : current.neutralCount)
  const negativeCount = $derived(snapshot ? snapshot.negativeCount : current.negativeCount)
  const totalCount = $derived(positiveCount + neutralCount + negativeCount)
  const positiveContribution = $derived(snapshot ? snapshot.positiveContribution : current.positiveContribution)
  const neutralContribution = $derived(snapshot ? snapshot.neutralContribution : current.neutralContribution)
  const negativeContribution = $derived(snapshot ? snapshot.negativeContribution : current.negativeContribution)

  const descriptionLead = "Points-weighted positive-vs-negative share of Hacker News sentiment across "
  const descriptionTail = $derived(
    ` articles in the rolling ${current.monthsAnalyzed}-month window. Not a poll of developers.`
  )
  const descriptionText = $derived(`${descriptionLead}${formatInt(totalCount)}${descriptionTail}`)

  const numberFormat = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const
  const compactFormat = { notation: "compact", signDisplay: "always", maximumFractionDigits: 1 } as const
  const compactFormatter = new Intl.NumberFormat("en-US", compactFormat)
  const timing = { duration: 260, easing: "cubic-bezier(0, 0.7, 0.1, 1)" } as const

  function contributionText(value: number): string {
    return compactFormatter.format(value)
  }

  function focusAndScroll(id: string): void {
    const target = document.getElementById(id)
    if (!target) return
    if (target instanceof HTMLDetailsElement) target.open = true
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1")
    target.focus({ preventScroll: true })
    target.scrollIntoView({ behavior: v12Effects.motionOK ? "smooth" : "auto", block: "start" })
  }
</script>

<div class="vd" class:vd-history={snapshot}>
  <div class="vd-main">
    <p class="vd-label" aria-hidden="true">
      <span class="vd-chev">&gt;</span>
      <span class="vd-answer-label"><span class="vd-answer-text">Answer:</span></span>
      <span class="vd-caret"></span>
    </p>

    <h1 id="ph-verdict-heading" class="vd-verdict scr-display" class:vd-verdict-na={!current.totalAnalyzed}>
      {#if current.totalAnalyzed}
        <span class="vd-verdict-word">{verdictWord}.</span>
      {:else}
        Unavailable.
      {/if}
    </h1>

    {#if current.totalAnalyzed}
      <p class="vd-desc">
        <span class="vd-desc-sizer" aria-hidden="true">{descriptionText}</span>
        <span class="vd-desc-live"
          >{descriptionLead}{#if mounted}<NumberFlow
              value={totalCount}
              transformTiming={timing}
              spinTiming={timing}
              animated={v12Effects.motionOK}
              respectMotionPreference
            />{:else}{formatInt(totalCount)}{/if}{descriptionTail}</span
        >
      </p>

      <div class="vd-totals" role="group" aria-label="Sentiment totals">
        <span class="vd-totals-k">Totals:</span>
        <div class="vd-total vd-total-pos" title="Positive contribution">
          <strong>
            {#if mounted}
              <NumberFlow
                value={positiveContribution}
                format={compactFormat}
                transformTiming={timing} spinTiming={timing}
                animated={v12Effects.motionOK}
                respectMotionPreference
              />
            {:else}
              {contributionText(positiveContribution)}
            {/if}
          </strong>
          <span>
            ({#if mounted}
              <NumberFlow value={positiveCount} transformTiming={timing} spinTiming={timing} animated={v12Effects.motionOK} respectMotionPreference />
            {:else}
              {formatInt(positiveCount)}
            {/if}
            GOOD)
          </span>
        </div>
        <div class="vd-total vd-total-neu" title="Neutral contribution">
          <strong>
            {#if mounted}
              <NumberFlow
                value={neutralContribution}
                format={compactFormat}
                transformTiming={timing} spinTiming={timing}
                animated={v12Effects.motionOK}
                respectMotionPreference
              />
            {:else}
              {contributionText(neutralContribution)}
            {/if}
          </strong>
          <span>
            ({#if mounted}
              <NumberFlow value={neutralCount} transformTiming={timing} spinTiming={timing} animated={v12Effects.motionOK} respectMotionPreference />
            {:else}
              {formatInt(neutralCount)}
            {/if}
            NEUTRAL)
          </span>
        </div>
        <div class="vd-total vd-total-neg" title="Negative contribution">
          <strong>
            {#if mounted}
              <NumberFlow
                value={negativeContribution}
                format={compactFormat}
                transformTiming={timing} spinTiming={timing}
                animated={v12Effects.motionOK}
                respectMotionPreference
              />
            {:else}
              {contributionText(negativeContribution)}
            {/if}
          </strong>
          <span>
            ({#if mounted}
              <NumberFlow value={negativeCount} transformTiming={timing} spinTiming={timing} animated={v12Effects.motionOK} respectMotionPreference />
            {:else}
              {formatInt(negativeCount)}
            {/if}
            BAD)
          </span>
        </div>
      </div>

      <div class="vd-actions" role="group" aria-label="Verdict actions">
        <button type="button" class="scr-btn" onclick={() => focusAndScroll("articles-table")}>Articles</button>
        <button type="button" class="scr-btn" onclick={() => focusAndScroll("weekly")}>History</button>
        <button type="button" class="scr-btn" onclick={() => focusAndScroll("ph-method")}>About</button>
        {#if onReplay}
          <button
            type="button"
            class="scr-btn vd-replay"
            disabled={replayDisabled || !v12Effects.fx}
            onclick={onReplay}
          >Replay intro</button>
        {/if}
      </div>
    {/if}
  </div>

  <div class="vd-side">
    <div class="vd-mark" aria-hidden="true"><PhosphorMark mood={tone ?? "neutral"} /></div>

    {#if current.totalAnalyzed}
      <div class="vd-gauge" role="group" aria-label={snapshot ? "Historical verdict score" : "Current verdict score"}>
        <p class="vd-kicker scr-label">
          {#if snapshot}Week of {formatMediumDate(snapshot.weekStart)}{:else}Current verdict score{/if}
        </p>
        <p class="vd-score">
          <strong>
            {#if mounted}
              <NumberFlow value={score} format={numberFormat} transformTiming={timing} spinTiming={timing} animated={v12Effects.motionOK} respectMotionPreference />
            {:else}
              {score.toFixed(1)}
            {/if}
          </strong><span>/100</span>
        </p>

        <div class="vd-meter" aria-hidden="true">
          <div class="vd-meter-track">
            <div class="vd-meter-bar">
              <span class="vd-mz-no" style:width={`${NO_CEILING}%`}></span>
              <span class="vd-mz-mid" style:width={`${YES_FLOOR - NO_CEILING}%`}></span>
              <span class="vd-mz-yes"></span>
              <span class="vd-meter-fill" style:width={`${Math.min(100, Math.max(0, score))}%`}></span>
            </div>
            <span class="vd-meter-cue" style:left={`${NO_CEILING}%`}></span>
            <span class="vd-meter-cue" style:left={`${YES_FLOOR}%`}></span>
            <span class="vd-meter-needle" style:left={`${Math.min(100, Math.max(0, score))}%`}></span>
          </div>
          <div class="vd-meter-scale">
            <span class="vd-sc-0">0</span>
            <span class="vd-sc-bound" style:left={`${NO_CEILING}%`}>{NO_CEILING}</span>
            <span class="vd-sc-bound" style:left={`${YES_FLOOR}%`}>{YES_FLOOR}</span>
            <span class="vd-sc-100">100</span>
          </div>
        </div>

        <p class="vd-thresholds">Yes ≥ {YES_FLOOR} · No &lt; {NO_CEILING}</p>
      </div>

      <div class="vd-record">
        {#if snapshot && onBackToNow}
          <button type="button" class="scr-btn vd-back" onclick={onBackToNow}>← Back to now</button>
          <kbd class="scr-key">Esc</kbd>
        {:else if exportedAt}
          <p class="vd-updated">Updated {exportedAt.slice(0, 10)}</p>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .vd {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: clamp(1.25rem, 3vw, 2.25rem);
    min-width: 0;
  }

  .vd-main {
    min-width: 0;
    display: grid;
    gap: 0.85rem;
  }

  /* The answer line restores the old V1 typed-label beat with CSS so SSR stays stable. */
  .vd-label {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 1.5rem;
    font-family: var(--font-mono);
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--td-ink);
  }

  .vd-chev {
    color: var(--td-accent);
    font-weight: 700;
  }

  .vd-answer-label {
    display: inline-block;
    overflow: hidden;
    white-space: nowrap;
    width: 7ch;
    vertical-align: bottom;
  }

  .vd-answer-text {
    display: inline-block;
    width: 7ch;
    animation: vd-type 520ms steps(7, end) both;
  }

  .vd-caret {
    display: inline-block;
    width: 0.55ch;
    height: 1.05em;
    background: var(--td-accent);
    animation: vd-blink 1.1s steps(1) forwards;
  }

  .vd-verdict {
    margin: 0;
    min-height: 1.15em;
    font-size: clamp(2.25rem, 7vw, 4.5rem);
    line-height: 1;
    overflow-wrap: anywhere;
    color: var(--td-verdict, var(--td-ink-bright));
    text-shadow: 0 0 0.42em var(--td-verdict-glow, var(--td-glow));
    font-family: var(--td-display);
    animation: vd-rise 420ms var(--ease-swift) both;
    animation-delay: 140ms;
  }

  .vd-verdict-na {
    font-size: clamp(1.4rem, 4vw, 2.4rem);
    color: var(--td-muted);
    text-shadow: none;
  }

  .vd-desc {
    margin: 0;
    max-width: 70ch;
    display: grid;
    min-height: 1.5em;
    color: var(--td-ink);
    font-family: var(--font-sans);
    font-size: 0.95rem;
    line-height: 1.55;
    animation: vd-rise 420ms var(--ease-swift) both;
    animation-delay: 210ms;
  }

  .vd-desc > * {
    grid-area: 1 / 1;
  }

  .vd-desc-sizer {
    visibility: hidden;
  }

  .vd-desc-live {
    display: block;
  }

  .vd-totals {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.45rem 0.65rem;
    animation: vd-rise 420ms var(--ease-swift) both;
    animation-delay: 280ms;
  }

  .vd-totals-k {
    flex: none;
    color: var(--td-muted);
    font-family: var(--font-mono);
    font-size: var(--ph-caption, 0.8125rem);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .vd-total {
    display: inline-flex;
    align-items: baseline;
    gap: 0.35rem;
    padding: 0.18rem 0.5rem;
    border: 1px solid currentColor;
    font-family: var(--font-mono);
    font-size: var(--ph-caption, 0.8125rem);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .vd-total strong {
    font-weight: 700;
  }

  .vd-total-pos {
    color: var(--td-pos-ink, var(--td-pos));
    border-color: var(--td-pos);
    background: var(--td-pos-wash);
  }

  .vd-total-neu {
    color: var(--td-neu-ink, var(--td-neu));
    border-color: var(--td-neu);
    border-style: dashed;
    background: var(--td-neu-wash);
  }

  .vd-total-neg {
    color: var(--td-neg-ink, var(--td-neg));
    border-color: var(--td-neg);
    background: repeating-linear-gradient(-45deg, var(--td-neg-wash) 0 1px, transparent 1px 4px);
  }

  .vd-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding-top: 0.35rem;
    animation: vd-rise 420ms var(--ease-swift) both;
    animation-delay: 420ms;
  }

  .vd-actions .scr-btn {
    min-height: 2.35rem;
    padding: 0 0.85rem;
    font-size: 0.72rem;
  }

  .vd-actions .vd-replay {
    margin-left: auto;
  }

  .vd-side {
    min-width: 0;
    display: grid;
    align-content: start;
    gap: 0.85rem;
  }

  .vd-mark {
    width: clamp(3.4rem, 10vw, 5rem);
    color: var(--td-verdict, var(--td-accent));
    filter: drop-shadow(0 0 0.55rem var(--td-verdict-glow, var(--td-glow)));
  }

  .vd-gauge {
    display: grid;
    gap: 0.55rem;
    animation: vd-rise 420ms var(--ease-swift) both;
    animation-delay: 210ms;
  }

  .vd-kicker {
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .vd-score {
    margin: 0;
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    line-height: 1;
    white-space: nowrap;
  }

  .vd-score strong {
    font-family: var(--td-display, var(--font-mono));
    font-size: clamp(2.75rem, 10vw, 4rem);
    font-weight: 400;
    letter-spacing: 0.02em;
    color: var(--td-verdict-ink, var(--td-verdict, var(--td-ink-bright)));
    text-shadow: 0 0 0.4em var(--td-verdict-glow, var(--td-glow));
  }

  .vd-score span {
    font-family: var(--font-mono);
    color: var(--td-muted);
    font-size: 0.9rem;
  }

  .vd-meter {
    display: grid;
    gap: 0.45rem;
    padding-top: 0.3rem;
  }

  .vd-meter-track {
    position: relative;
    height: 1.1rem;
    margin-bottom: 0.3rem;
  }

  .vd-meter-bar {
    position: absolute;
    inset: 0;
    display: flex;
    -webkit-mask: linear-gradient(
      90deg,
      transparent 1px,
      #000 1px,
      #000 calc(100% - 1px),
      transparent calc(100% - 1px)
    )
      0 0 / 5% 100% repeat-x;
    mask: linear-gradient(90deg, transparent 1px, #000 1px, #000 calc(100% - 1px), transparent calc(100% - 1px)) 0 0 /
      5% 100% repeat-x;
  }

  .vd-mz-no {
    background: var(--td-neg-soft);
  }

  .vd-mz-mid {
    background: var(--td-neu-soft);
  }

  .vd-mz-yes {
    flex: 1;
    background: var(--td-pos-soft);
  }

  .vd-meter-fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--td-verdict, var(--td-pos));
  }

  .vd-meter-cue {
    position: absolute;
    top: 100%;
    width: 1px;
    height: 0.3rem;
    background: var(--td-frame);
  }

  .vd-meter-needle {
    position: absolute;
    top: -0.3rem;
    bottom: -0.3rem;
    width: 2px;
    margin-left: -1px;
    background: var(--td-ink-bright);
    box-shadow: 0 0 0.5rem var(--td-glow);
  }

  .vd-meter-scale {
    position: relative;
    height: 1rem;
    font-family: var(--font-mono);
    font-size: 0.7rem;
    line-height: 1;
    color: var(--td-muted);
  }

  .vd-meter-scale span {
    position: absolute;
    top: 0;
  }

  .vd-sc-0 {
    left: 0;
  }

  .vd-sc-100 {
    right: 0;
  }

  .vd-sc-bound {
    transform: translateX(-50%);
  }

  .vd-thresholds {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.75rem;
    color: var(--td-muted);
  }

  .vd-record {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.9rem;
    /* Reserve the Back-to-now button height so selecting a week never shifts the page. */
    min-height: calc(2.75rem + 0.75rem + 1px);
    padding-top: 0.75rem;
    border-top: 1px dashed var(--td-rule);
  }

  .vd-updated {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.75rem;
    color: var(--td-muted);
  }

  .vd-back {
    min-height: 2.75rem;
  }

  @media (max-width: 30rem) {
    .vd-totals {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0.35rem;
    }

    .vd-totals-k {
      margin-bottom: 0.1rem;
    }

    .vd-total {
      justify-content: space-between;
    }
  }

  @media (min-width: 62rem) {
    .vd {
      grid-template-columns: minmax(0, 1.4fr) minmax(17rem, 0.6fr);
      align-items: start;
      gap: clamp(1.75rem, 4vw, 3.5rem);
    }

    .vd-side {
      padding-inline-start: clamp(1.25rem, 2.5vw, 2rem);
      border-inline-start: 1px solid var(--td-rule-soft);
    }
  }

  @keyframes vd-type {
    from {
      width: 0;
    }
    to {
      width: 7ch;
    }
  }

  @keyframes vd-blink {
    0%,
    35% {
      opacity: 1;
    }
    36%,
    60% {
      opacity: 0;
    }
    61%,
    80% {
      opacity: 1;
    }
    81%,
    100% {
      opacity: 0;
    }
  }

  @keyframes vd-rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  /* Pause the entrance while the veil is still covering the page, then play on reveal. */
  :global(html.v12-veil-pending) .vd-main > *,
  :global(html.v12-veil-pending) .vd-side > * {
    animation-play-state: paused;
  }

  :global(html.fx-off) .vd-actions .scr-btn {
    transition: none;
  }

  :global(html.fx-off) .vd-verdict,
  :global(html.fx-off) .vd-score strong,
  :global(html.fx-off) .vd-mark {
    text-shadow: none;
    filter: none;
  }

  :global(html.fx-off) .vd-answer-text,
  :global(html.fx-off) .vd-caret,
  :global(html.fx-off) .vd-verdict,
  :global(html.fx-off) .vd-desc,
  :global(html.fx-off) .vd-totals,
  :global(html.fx-off) .vd-actions,
  :global(html.fx-off) .vd-gauge {
    animation: none;
    opacity: 1;
    transform: none;
  }

  :global(html.fx-off) .vd-caret {
    opacity: 0.65;
  }

  @media (prefers-reduced-motion: reduce) {
    .vd-answer-text,
    .vd-caret,
    .vd-verdict,
    .vd-desc,
    .vd-totals,
    .vd-actions,
    .vd-gauge {
      animation: none;
      opacity: 1;
      transform: none;
    }

    .vd-caret {
      opacity: 0.65;
    }

    .vd-verdict,
    .vd-score strong {
      text-shadow: none;
    }

    .vd-mark {
      filter: none;
    }

    .vd-actions .scr-btn {
      transition: none;
    }
  }

  @media print, (forced-colors: active), (prefers-contrast: more) {
    .vd-verdict,
    .vd-score strong {
      text-shadow: none;
    }

    .vd-mark {
      filter: none;
    }
  }

  @media print {
    .vd-actions {
      display: none;
    }
  }

  @media (forced-colors: active) {
    .vd-total,
    .vd-actions .scr-btn {
      border: 1px solid CanvasText;
    }
  }
</style>
