<script lang="ts">
  import type { InfluentialArticle } from "$lib/server/db"
  import type { ArticleDetails, ArticleDetailsResponse } from "$lib/types/article-details"
  import { cueHover, cueSheet } from "$lib/audio/v12-sound"
  import { bandScore, formatInt, formatIsoDate, hostnameOf, sentimentBand } from "./phosphor-data"

  let {
    article,
    onClose,
    onStep,
    hasPrevious,
    hasNext,
  }: {
    article: InfluentialArticle | null
    onClose: () => void
    onStep: (offset: number) => void
    hasPrevious: boolean
    hasNext: boolean
  } = $props()

  let dialog = $state<HTMLDialogElement>()
  let details = $state<ArticleDetails | null>(null)
  let failed = $state(false)
  let backdropPointerDown = false
  const articleId = $derived(article?.hn_id)
  const isOpen = $derived(articleId !== undefined)

  $effect(() => {
    if (!dialog) return
    if (isOpen && !dialog.open) {
      dialog.showModal()
      cueSheet(true)
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  })

  // Lock the page behind the modal on every engine; native <dialog> does not stop wheel scrolling.
  $effect(() => {
    if (!isOpen) return
    const scrollbar = window.innerWidth - document.documentElement.clientWidth
    document.documentElement.classList.add("ph-dialog-open")
    document.documentElement.style.setProperty("--ph-dialog-pad", `${Math.max(0, scrollbar)}px`)
    return () => {
      document.documentElement.classList.remove("ph-dialog-open")
      document.documentElement.style.removeProperty("--ph-dialog-pad")
    }
  })

  $effect(() => {
    const currentId = articleId
    details = null
    failed = false
    if (currentId === undefined) return
    const controller = new AbortController()
    void fetch(`/api/article-details/${currentId}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Details unavailable")
        const payload: ArticleDetailsResponse = await response.json()
        if (!controller.signal.aborted) {
          details = payload.article
          failed = !payload.article
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) failed = true
      })
    return () => controller.abort()
  })

  function close(): void {
    cueSheet(false)
    onClose()
  }

  function isBackdropPoint(event: MouseEvent | PointerEvent): boolean {
    if (!dialog) return false
    const rect = dialog.getBoundingClientRect()
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom
  }

  function onBackdropPointerDown(event: PointerEvent): void {
    backdropPointerDown = event.button === 0 && event.target === dialog && isBackdropPoint(event)
  }

  function onBackdropClick(event: MouseEvent): void {
    const shouldClose = backdropPointerDown && event.target === dialog && isBackdropPoint(event)
    backdropPointerDown = false
    if (shouldClose) close()
  }

  function step(offset: number): void {
    if ((offset < 0 && !hasPrevious) || (offset > 0 && !hasNext)) return
    cueHover((article?.sentiment_score ?? 0) * 50)
    onStep(offset)
    const body = dialog?.querySelector(".dlg-body")
    if (body) body.scrollTop = 0
  }

  function focusableItems(): HTMLElement[] {
    if (!dialog) return []
    return Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => element.getClientRects().length > 0)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const key = event.key.toLowerCase()
    if (key === "j" || key === "k") {
      event.preventDefault()
      step(key === "j" ? 1 : -1)
      return
    }
    if (event.key !== "Tab") return
    const items = focusableItems()
    if (!items.length) {
      event.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === first || !dialog?.contains(active))) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (active === last || !dialog?.contains(active))) {
      event.preventDefault()
      first.focus()
    }
  }

  function onWheel(event: WheelEvent): void {
    const body = dialog?.querySelector(".dlg-body")
    if (event.target instanceof Node && body?.contains(event.target)) return
    event.preventDefault()
  }
</script>

<dialog
  bind:this={dialog}
  class="dlg"
  aria-labelledby="dlg-title"
  oncancel={(event) => {
    event.preventDefault()
    close()
  }}
  onpointerdown={onBackdropPointerDown}
  onpointercancel={() => (backdropPointerDown = false)}
  onclick={onBackdropClick}
  onkeydown={onKeydown}
  onwheel={onWheel}
>
  <header class="dlg-head">
    <p class="dlg-bar scr-bar">Story <code>hn/{article?.hn_id ?? "—"}</code></p>
    <div class="dlg-actions">
      <button type="button" class="scr-btn" disabled={!hasPrevious} onclick={() => step(-1)} aria-label="Previous story (K)">Previous <kbd class="scr-key">K</kbd></button>
      <button type="button" class="scr-btn" disabled={!hasNext} onclick={() => step(1)} aria-label="Next story (J)">Next <kbd class="scr-key">J</kbd></button>
      <button type="button" class="scr-btn" onclick={close} aria-label="Close details (Escape)">Close <kbd class="scr-key">Esc</kbd></button>
    </div>
    <div class="scr-hatch" aria-hidden="true"></div>
  </header>

  {#if article}
    {@const band = sentimentBand(article.sentiment_score)}
    {@const domain = hostnameOf(article.url)}
    <div class="dlg-body">
      <h2 id="dlg-title">{article.hn_title}</h2>
      <h3 class="scr-label">Readings</h3>
      <dl class="dlg-meta">
        <div>
          <dt>Sentiment</dt>
          <dd class={`band-${band}`}>{bandScore(article.sentiment_score)} ({article.sentiment_label})</dd>
        </div>
        <div><dt>HN points</dt><dd>{formatInt(article.hn_score)}</dd></div>
        <div><dt>Comments</dt><dd>{formatInt(article.hn_comments)}</dd></div>
      </dl>

      <h3 class="scr-label">Context</h3>
      <dl class="dlg-meta">
        <div><dt>Posted (UTC)</dt><dd>{formatIsoDate(article)}</dd></div>
        <div><dt>Source</dt><dd>{domain || "news.ycombinator.com"}</dd></div>
        <div><dt>Topic</dt><dd>{article.topic || "—"}</dd></div>
      </dl>

      {#if article.summary}
        <h3 class="scr-label">Summary</h3>
        <p class="dlg-summary">{article.summary}</p>
      {/if}

      <h3 class="scr-label">Article excerpts</h3>
      {#if failed}
        <p class="dlg-note" role="status">Excerpts are unavailable. You can still open the HN thread below.</p>
      {:else if !details}
        <p class="dlg-note" role="status">Loading excerpts…</p>
      {:else if details.analysis?.quotes?.length}
        <ul class="dlg-quotes">
          {#each details.analysis.quotes as quote, index (index)}
            <li><p>{quote}</p></li>
          {/each}
        </ul>
      {:else}
        <p class="dlg-note">No excerpts were saved for this story.</p>
      {/if}

      <div class="dlg-links">
        <a
          class="scr-btn scr-btn-primary"
          href={`https://news.ycombinator.com/item?id=${article.hn_id}`}
          target="_blank"
          rel="noreferrer"
        >
          Open HN thread
        </a>
        {#if article.url}
          <a class="scr-btn" href={article.url} target="_blank" rel="noreferrer">Open source article</a>
        {/if}
      </div>
    </div>
  {/if}
</dialog>

<style>
  .dlg {
    inset: 0 0 0 auto;
    margin: 0;
    width: min(100%, 36rem);
    max-width: 100%;
    height: 100dvh;
    max-height: 100dvh;
    background: var(--td-surface);
    color: var(--td-ink);
    border: 0;
    border-inline-start: 1px solid var(--td-frame);
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums;
  }

  .dlg[open] {
    display: flex;
    flex-direction: column;
    animation: dlg-slide-in 320ms var(--ease-swift) both;
  }

  .dlg::backdrop {
    background: var(--td-scrim);
  }

  .dlg-head {
    flex: none;
    border-bottom: 1px solid var(--td-rule);
    background: var(--td-raised);
  }

  /* .scr-bar owns the inverse title strip. */
  .dlg-bar {
    margin: 0;
    font-family: var(--font-mono);
  }

  .dlg-bar code {
    font: inherit;
  }

  .dlg-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.65rem 1.1rem;
  }

  .dlg-actions button {
    flex: 1 1 auto;
    padding: 0 0.75rem;
    letter-spacing: 0.08em;
    font-family: var(--font-mono);
  }

  /* The inverse hover fill is the accent color, so the accent key (and faint brackets) must follow the button color there. */
  .dlg-actions button:is(:hover, :focus-visible, :disabled) .scr-key,
  .dlg-actions button:is(:hover, :focus-visible, :disabled) .scr-key::before,
  .dlg-actions button:is(:hover, :focus-visible, :disabled) .scr-key::after {
    color: inherit;
  }

  .dlg-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 1.25rem 1.25rem 2rem;
    /* Long titles, domains and excerpt URLs must wrap inside a 320px sheet. */
    overflow-wrap: anywhere;
  }

  h2 {
    margin: 0 0 1rem;
    font-size: clamp(1.25rem, 2.5vw, 1.625rem);
    line-height: 1.3;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--td-ink);
    font-family: var(--font-sans);
  }

  .dlg-meta {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-top: 1px solid var(--td-rule-soft);
    border-left: 1px solid var(--td-rule-soft);
    font-family: var(--font-mono);
  }

  .dlg-meta div {
    padding: 0.55rem 0.65rem;
    border-right: 1px solid var(--td-rule-soft);
    border-bottom: 1px solid var(--td-rule-soft);
    min-width: 0;
  }

  .dlg-meta dt {
    font-size: var(--ph-caption);
    color: var(--td-muted);
  }

  .dlg-meta dd {
    margin: 0.2rem 0 0;
    font-size: 0.875rem;
    color: var(--td-ink);
  }

  .dlg-meta dd.band-pos {
    color: var(--td-pos-ink, var(--td-pos));
  }
  .dlg-meta dd.band-neu {
    color: var(--td-neu-ink, var(--td-neu));
  }
  .dlg-meta dd.band-neg {
    color: var(--td-neg-ink, var(--td-neg));
  }

  /* .scr-label owns the type; this only spaces the groups. */
  h3 {
    margin: 1.4rem 0 0.5rem;
  }

  .dlg-summary,
  .dlg-quotes p {
    margin: 0;
    font-family: var(--font-sans);
    font-size: 1rem;
    line-height: 1.65;
    color: var(--td-ink);
  }

  .dlg-note {
    margin: 0;
    padding: 0.75rem;
    border: 1px dashed var(--td-rule);
    font-size: 0.875rem;
    color: var(--td-muted);
    font-family: var(--font-sans);
  }

  .dlg-quotes {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }

  .dlg-quotes li {
    border-inline-start: 2px solid var(--td-accent);
    padding: 0.45rem 0.75rem;
    background: var(--td-ground);
  }


  .dlg-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid var(--td-rule-soft);
  }

  .dlg-links a {
    flex: 1 1 10rem;
    text-decoration: none;
  }

  @keyframes dlg-slide-in {
    from {
      transform: translateX(100%);
    }
  }

  @keyframes dlg-slide-up {
    from {
      transform: translateY(100%);
    }
  }

  @media (max-width: 640px) {
    .dlg {
      inset: auto 0 0 0;
      width: 100%;
      height: auto;
      max-height: 88dvh;
      border-inline-start: 0;
      border-top: 1px solid var(--td-frame);
    }

    .dlg[open] {
      animation-name: dlg-slide-up;
    }
  }

  /* Phone widths: readings become label/value rows. */
  @media (max-width: 30rem) {
    .dlg-meta {
      grid-template-columns: minmax(0, 1fr);
    }

    .dlg-meta div {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.75rem;
    }

    .dlg-meta dd {
      margin: 0;
      text-align: end;
    }
  }

  :global(html.fx-off) .dlg[open],
  :global(html.fx-off) .dlg .scr-btn {
    animation: none;
    transition: none;
  }

  /* .scr-btn already drops its own transition here. */
  @media (prefers-reduced-motion: reduce) {
    .dlg[open] {
      animation: none;
    }
  }
</style>
