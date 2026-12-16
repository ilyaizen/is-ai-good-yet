<script lang="ts">
  import { tick } from "svelte"
  import type { PageData } from "../../../routes/$types"
  import type { InfluentialArticle } from "$lib/server/db"
  import { cueHover, cueScrub, cueToggle } from "$lib/audio/v12-sound"
  import {
    answerFor,
    articlesInWindow,
    bandScore,
    chartBounds,
    formatInt,
    formatIsoDate,
    formatMediumDate,
    formatMonthLabel,
    hostnameOf,
    monthTicks,
    NO_CEILING,
    sentimentBand,
    sortStories,
    verdictBandFor,
    weeklyRange,
    weekWindowEnds,
    YES_FLOOR,
    type StorySortKey,
  } from "./phosphor-data"
  import PhosphorFxBar from "./phosphor-fx-bar.svelte"
  import PhosphorStoryDialog from "./phosphor-story-dialog.svelte"
  import PhosphorMoreInfo from "./phosphor-more-info.svelte"
  import VerdictDisplay from "./verdict-display.svelte"
  import VisitorCounter from "$lib/components/visitor-counter.svelte"
  import { v12Effects } from "$lib/state/v12-effects.svelte"

  let {
    data,
    exportedAt = null,
    onReplay,
    replayDisabled = false,
    onDialogChange,
    playKey = 0,
  }: {
    data: PageData
    exportedAt: string | null
    onReplay: () => void
    replayDisabled?: boolean
    onDialogChange?: (open: boolean) => void
    playKey?: number
  } = $props()

  const ranges: ReadonlyArray<{ days: number | null; label: string }> = [
    { days: 90, label: "90 days" },
    { days: 365, label: "1 year" },
    { days: null, label: "All time" },
  ]

  const bandFilters: ReadonlyArray<{ key: "all" | "pos" | "neu" | "neg"; label: string }> = [
    { key: "all", label: "All" },
    { key: "pos", label: "Positive" },
    { key: "neu", label: "Neutral" },
    { key: "neg", label: "Negative" },
  ]

  const sortOptions: ReadonlyArray<{ key: StorySortKey; label: string }> = [
    { key: "hn_timestamp", label: "Newest first" },
    { key: "hn_score", label: "Most points" },
    { key: "hn_comments", label: "Most comments" },
    { key: "sentiment_score", label: "Most positive" },
  ]

  const PAGE_SIZE = 10

  let days = $state<number | null>(365)
  let selectedWeek = $state<number | null>(null)
  let plotWidth = $state(760)
  let plotHeight = $state(250)
  let dragging = $state(false)
  let methodOpen = $state(false)
  let hitEl = $state<HTMLDivElement>()
  let pagerEl = $state<HTMLElement>()
  let prevBtn = $state<HTMLButtonElement>()
  let nextBtn = $state<HTMLButtonElement>()

  let band = $state<"all" | "pos" | "neu" | "neg">("all")
  let query = $state("")
  let sortKey = $state<StorySortKey>("hn_timestamp")
  let pageIndex = $state(0)
  let inspectedId = $state<number | null>(null)

  const current = $derived(data.verdictScore)
  function verdictLabel(score: number): string {
    const answer = answerFor(score)
    return answer.charAt(0) + answer.slice(1).toLowerCase()
  }

  // Weekly chart series (strictly recorded weekly snapshots, never mixed with current export)
  const samples = $derived(weeklyRange(data.weeklySnapshots, days, exportedAt))
  const bounds = $derived(chartBounds(samples))
  const startMs = $derived(Date.parse(samples[0]?.weekStart ?? ""))
  const endMs = $derived(Date.parse(samples.at(-1)?.weekStart ?? ""))

  const points = $derived(
    samples.map((sample) => ({
      sample,
      x: xAt(Date.parse(sample.weekStart)),
      y: yAt(sample.verdictScore),
    }))
  )

  const xLabels = $derived(monthTicks(startMs, endMs, plotWidth, days))
  // Faint 5-point gridlines between the labelled ticks (chartBounds snaps top/bottom to multiples of 5).
  const minorTicks = $derived(
    Array.from({ length: Math.round((bounds.top - bounds.bottom) / 5) + 1 }, (_, i) => bounds.bottom + i * 5).filter(
      (tick) => !bounds.ticks.includes(tick)
    )
  )
  const inspectedPoint = $derived(selectedWeek === null ? null : (points[selectedWeek] ?? null))
  // Hero follows the scrubbed week; at rest it shows the live (time-decayed) verdict.
  const heroScore = $derived(inspectedPoint ? inspectedPoint.sample.verdictScore : current.finalScore)
  // Semantic tone (yes/mid/no) driving the verdict accent, glow, mark mood, and score color
  const verdictTone = $derived(current.totalAnalyzed ? verdictBandFor(heroScore) : null)

  // Sort the full eligible story set newest-first BEFORE slicing any page
  const search = $derived(query.trim().toLowerCase())
  const windowEnds = $derived(weekWindowEnds(data.topArticles))
  // Scrubbed week → only the stories inside the 12-month window that produced its score.
  const scopedStories = $derived.by(() => {
    if (!inspectedPoint) return data.topArticles
    const end =
      windowEnds.get(inspectedPoint.sample.week) ?? Date.parse(inspectedPoint.sample.weekStart) / 1000 + 7 * 86_400
    return articlesInWindow(data.topArticles, end)
  })
  const filteredStories = $derived.by(() => {
    const eligible = scopedStories.filter((story) => {
      if (band !== "all" && sentimentBand(story.sentiment_score) !== band) return false
      if (!search) return true
      return `${story.hn_title} ${story.topic ?? ""} ${story.url}`.toLowerCase().includes(search)
    })
    return sortStories(eligible, sortKey)
  })

  const visibleStories = $derived(filteredStories.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE))
  const inspectedIndex = $derived(filteredStories.findIndex((story) => story.hn_id === inspectedId))
  const inspectedStory = $derived(inspectedIndex >= 0 ? filteredStories[inspectedIndex] : null)

  const storyLead = $derived.by(() => {
    if (!filteredStories.length) return "No stories match the current filter."
    const allShown = filteredStories.length === scopedStories.length
    const count = allShown
      ? `${formatInt(filteredStories.length)} ${filteredStories.length === 1 ? "story" : "stories"}`
      : `${formatInt(filteredStories.length)} of ${formatInt(scopedStories.length)} ${scopedStories.length === 1 ? "story" : "stories"}`
    const windowLabel = `rolling ${current.monthsAnalyzed}-month window`
    if (inspectedPoint) {
      return `${count} in the ${windowLabel} behind the week of ${formatMediumDate(inspectedPoint.sample.weekStart)}. Select a headline to read the analysis.`
    }
    return `${count} in the full archive. The verdict uses the ${windowLabel}. Select a headline to read the analysis.`
  })

  // Worst-case line keeps the controls below from shifting while the scope sentence changes.
  const storyLeadSizer = $derived(
    `${formatInt(data.permanentRecord.totalArticles)} of ${formatInt(data.permanentRecord.totalArticles)} stories in the rolling ${current.monthsAnalyzed}-month window behind the week of September 30, 2026. Select a headline to read the analysis.`
  )

  $effect(() => {
    onDialogChange?.(inspectedId !== null)
  })

  // Lets CSS drop the full-viewport CRT backdrop-filter while dragging; it re-filters every repaint.
  $effect(() => {
    document.documentElement.classList.toggle("ph-scrubbing", dragging)
    return () => document.documentElement.classList.remove("ph-scrubbing")
  })

  function selectWeek(index: number | null): void {
    selectedWeek = index
    pageIndex = 0
  }

  function backToNow(): void {
    cueToggle()
    selectWeek(null)
    // The Back-to-now button unmounts with the Historical state; keep focus on the chart control.
    requestAnimationFrame(() => hitEl?.focus({ preventScroll: true }))
  }

  function onWindowKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape" || selectedWeek === null || inspectedId !== null) return
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return
    if (
      event.target instanceof HTMLElement &&
      event.target.closest("input, textarea, select, [contenteditable], dialog")
    ) {
      return
    }
    backToNow()
  }

  function xAt(time: number): number {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs === startMs) {
      return plotWidth / 2
    }
    return 8 + ((plotWidth - 16) * (time - startMs)) / (endMs - startMs)
  }

  function yAt(score: number): number {
    const span = Math.max(1, bounds.top - bounds.bottom)
    return 10 + ((plotHeight - 20) * (bounds.top - score)) / span
  }

  // Cached on pointerdown so pointermove doesn't force a layout read per event.
  let hitLeft = 0

  function pickNearest(clientX: number): void {
    if (!points.length) return
    const x = clientX - hitLeft
    const nearest = points.reduce(
      (best, point, index) => (Math.abs(point.x - x) < Math.abs((points[best]?.x ?? 0) - x) ? index : best),
      0
    )
    if (nearest !== selectedWeek) {
      selectWeek(nearest)
      cueScrub()
    }
  }

  // One active pointer at a time. Mouse scrubs immediately; touch/pen waits for horizontal intent
  // so a vertical swipe still scrolls the page (touch-action: pan-y) without changing the week.
  let pointerId: number | null = null
  let pointerStartX = 0
  let pointerStartY = 0
  let pointerMode: "pending" | "scrubbing" | null = null

  function capturePointer(target: HTMLElement, id: number): void {
    try {
      target.setPointerCapture(id)
    } catch {
      // Capture is a convenience; pointer events still bubble if it fails.
    }
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return
    if (pointerId !== null || !points.length) return
    pointerId = event.pointerId
    pointerStartX = event.clientX
    pointerStartY = event.clientY
    hitLeft = event.currentTarget.getBoundingClientRect().left
    if (event.pointerType === "mouse") {
      pointerMode = "scrubbing"
      dragging = true
      capturePointer(event.currentTarget, event.pointerId)
      pickNearest(event.clientX)
    } else {
      pointerMode = "pending"
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== pointerId || pointerMode === null) return
    if (pointerMode === "pending") {
      const dx = Math.abs(event.clientX - pointerStartX)
      const dy = Math.abs(event.clientY - pointerStartY)
      if (dx > 8 && dx > dy) {
        pointerMode = "scrubbing"
        dragging = true
        if (event.currentTarget instanceof HTMLElement) {
          capturePointer(event.currentTarget, event.pointerId)
        }
        pickNearest(event.clientX)
      }
      return
    }
    pickNearest(event.clientX)
  }

  function finishPointer(event: PointerEvent, cancelled: boolean): void {
    if (event.pointerId !== pointerId) return
    const pendingTap = !cancelled && event.type === "pointerup" && pointerMode === "pending"
    if (pendingTap && event.currentTarget instanceof HTMLElement) {
      hitLeft = event.currentTarget.getBoundingClientRect().left
    }
    const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
    pointerId = null
    pointerMode = null
    dragging = false
    if (pendingTap) pickNearest(event.clientX)
    if (target && target.hasPointerCapture(event.pointerId)) {
      target.releasePointerCapture(event.pointerId)
    }
  }

  function onPointerUp(event: PointerEvent): void {
    finishPointer(event, false)
  }

  function onPointerCancel(event: PointerEvent): void {
    finishPointer(event, true)
  }

  function onLostPointerCapture(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return
    pointerId = null
    pointerMode = null
    dragging = false
  }

  async function stepPage(delta: number, button: HTMLButtonElement): Promise<void> {
    const next = pageIndex + delta
    if (next < 0 || next * PAGE_SIZE >= filteredStories.length) return
    cueToggle()
    pageIndex = next
    await tick()
    // Disabling the clicked edge button drops focus to <body>; move focus to the enabled sibling.
    if (button.disabled) {
      const sibling = delta > 0 ? prevBtn : nextBtn
      sibling?.focus({ preventScroll: true })
    }
    pagerEl?.scrollIntoView({ block: "nearest" })
  }

  function onPreviousClick(event: MouseEvent): void {
    if (event.currentTarget instanceof HTMLButtonElement) void stepPage(-1, event.currentTarget)
  }

  function onNextClick(event: MouseEvent): void {
    if (event.currentTarget instanceof HTMLButtonElement) void stepPage(1, event.currentTarget)
  }

  function openStory(story: InfluentialArticle): void {
    inspectedId = story.hn_id
  }

  function stepStory(offset: number): void {
    const next = filteredStories[inspectedIndex + offset]
    if (next) inspectedId = next.hn_id
  }

  function inspectWeek(target: number): void {
    const clamped = Math.min(Math.max(target, 0), points.length - 1)
    if (clamped !== selectedWeek) {
      selectWeek(clamped)
      cueScrub()
    }
  }

  function onHitKeydown(event: KeyboardEvent): void {
    const last = points.length - 1
    const current = selectedWeek ?? last
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault()
      inspectWeek(current - 1)
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault()
      inspectWeek(current + 1)
    } else if (event.key === "Home") {
      event.preventDefault()
      inspectWeek(0)
    } else if (event.key === "End") {
      event.preventDefault()
      inspectWeek(last)
    }
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div class="dir-phosphor ph-page">
  <header class="ph-header">
    <div class="ph-wrap ph-header-row">
      <a class="ph-brand" href="#home">
        <span class="ph-sigil" aria-hidden="true">&gt;</span>
        <strong>is-ai-good-yet</strong>
        <span class="ph-scope">// Hacker News · AI coding tools</span>
      </a>
      <span class="ph-leader" aria-hidden="true"></span>
      <div class="ph-header-right">
        <nav class="ph-nav" aria-label="Page sections">
          <a class="ph-link" href="#weekly">Weekly</a>
          <a class="ph-link" href="#articles-table">Stories</a>
          <a class="ph-link" href="#details">Key themes</a>
          <a
            class="ph-link"
            href="#ph-method"
            onclick={() => {
              methodOpen = true
            }}>Methodology</a
          >
        </nav>
        <PhosphorFxBar {onReplay} {replayDisabled} />
      </div>
    </div>
  </header>

  <main class="ph-wrap ph-main">
    <!-- VERDICT: restored V1 display, live at rest and follows the scrubbed week in history -->
    <section
      id="home"
      tabindex="-1"
      class={`ph-panel ph-verdict-panel scr-panel${verdictTone ? ` ph-tone-${verdictTone}` : ""}`}
      aria-labelledby="ph-verdict-heading"
    >
      <p class="ph-strip scr-bar">
        <span>Verdict</span>
        <span class="ph-strip-fill" aria-hidden="true"></span>
        {#if current.totalAnalyzed}<span>{inspectedPoint ? "History" : "Live"}</span>{/if}
      </p>

      <div class="ph-panel-body">
        {#key playKey}
          <VerdictDisplay
            {current}
            snapshot={inspectedPoint?.sample ?? null}
            {exportedAt}
            tone={verdictTone}
            {onReplay}
            {replayDisabled}
            onBackToNow={backToNow}
          />
        {/key}
      </div>
    </section>

    <!-- WEEKLY HISTORY SCOPE -->
    <section id="weekly" tabindex="-1" class="ph-panel ph-scope-panel scr-panel" aria-labelledby="ph-scope-heading">
        <div class="ph-strip scr-bar">
          <h2 id="ph-scope-heading">Weekly sentiment</h2>
          <span class="ph-strip-fill" aria-hidden="true"></span>
          {#if points.length}<span>{points.length} {points.length === 1 ? "week" : "weeks"}</span>{/if}
        </div>

        <div class="ph-panel-body">
          <div class="ph-scope-head">
            <p class="ph-sub">
              Drag across the trace to travel back in time. The verdict and the story list follow the selected week.
            </p>
            <div class="ph-seg ph-ranges" role="group" aria-label="Weekly history range">
              {#each ranges as range (range.label)}
                <button
                  type="button"
                  class="ph-btn"
                  aria-pressed={days === range.days}
                  onclick={() => {
                    cueToggle()
                    days = range.days
                    selectWeek(null)
                  }}
                >
                  {range.label}
                </button>
              {/each}
            </div>
          </div>

          {#if points.length}
            <figure class="ph-figure">
              <div class="ph-scope-grid">
                <div class="ph-yaxis" aria-hidden="true">
                  {#each bounds.ticks as tick (tick)}
                    <span
                      class:ph-tick-yes={tick === YES_FLOOR}
                      class:ph-tick-no={tick === NO_CEILING}
                      style:top={`${(100 * yAt(tick)) / plotHeight}%`}>{tick}</span
                    >
                  {/each}
                </div>

                <div class="ph-screen" bind:clientWidth={plotWidth} bind:clientHeight={plotHeight}>
                  <svg viewBox={`0 0 ${plotWidth} ${plotHeight}`} aria-hidden="true">
                    <defs>
                      <pattern
                        id="ph-hatch-yes"
                        width="7"
                        height="7"
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(45)"
                      >
                        <line class="ph-hatch-yes" x1="0" y1="0" x2="0" y2="7" />
                      </pattern>
                      <pattern
                        id="ph-hatch-no"
                        width="5"
                        height="5"
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(-45)"
                      >
                        <line class="ph-hatch-no" x1="0" y1="0" x2="0" y2="5" />
                      </pattern>
                    </defs>

                    <!-- Zones: YES ≥ 55 (open hatch), NOT YET 45 to <55 (flat wash), NO < 45 (tight counter-hatch) -->
                    <rect class="ph-fill-yes" x="0" y="0" width={plotWidth} height={Math.max(0, yAt(YES_FLOOR))} />
                    <rect
                      class="ph-band"
                      x="0"
                      y={yAt(YES_FLOOR)}
                      width={plotWidth}
                      height={Math.max(0, yAt(NO_CEILING) - yAt(YES_FLOOR))}
                    />
                    <rect
                      class="ph-fill-no"
                      x="0"
                      y={yAt(NO_CEILING)}
                      width={plotWidth}
                      height={Math.max(0, plotHeight - yAt(NO_CEILING))}
                    />

                    <!-- Minor 5-point grid, then labelled ticks & thresholds -->
                    {#each minorTicks as tick (tick)}
                      <line class="ph-gridline-minor" x1="0" x2={plotWidth} y1={yAt(tick)} y2={yAt(tick)} />
                    {/each}
                    {#each bounds.ticks as tick (tick)}
                      <line
                        class:ph-threshold-yes={tick === YES_FLOOR}
                        class:ph-threshold-no={tick === NO_CEILING}
                        class:ph-gridline={tick !== YES_FLOOR && tick !== NO_CEILING}
                        x1="0"
                        x2={plotWidth}
                        y1={yAt(tick)}
                        y2={yAt(tick)}
                      />
                    {/each}

                    <!-- Vertical month gridlines -->
                    {#each xLabels as tickMs (tickMs)}
                      <line
                        class="ph-gridline"
                        x1={xAt(tickMs)}
                        x2={xAt(tickMs)}
                        y1={yAt(bounds.top)}
                        y2={yAt(bounds.bottom)}
                      />
                    {/each}

                    <!-- Connecting guides between adjacent recorded weeks (halo + beam core) -->
                    {#each points as point, index (point.sample.week)}
                      {@const pointBand = verdictBandFor(point.sample.verdictScore)}
                      {#if index > 0}
                        <line
                          class={`ph-trace-glow ph-trace-glow-${pointBand}`}
                          x1={points[index - 1].x}
                          x2={point.x}
                          y1={points[index - 1].y}
                          y2={point.y}
                        />
                        <line
                          class={`ph-trace ph-trace-${pointBand}`}
                          x1={points[index - 1].x}
                          x2={point.x}
                          y1={points[index - 1].y}
                          y2={point.y}
                        />
                      {/if}
                    {/each}

                    <!-- Recorded weekly snapshot dots -->
                    {#each points as point, index (point.sample.week)}
                      {@const pointBand = verdictBandFor(point.sample.verdictScore)}
                      <circle
                        class:ph-dot-latest={index === points.length - 1}
                        class={`ph-dot ph-dot-${pointBand}`}
                        cx={point.x}
                        cy={point.y}
                        r={index === points.length - 1 ? 3.5 : plotWidth < 460 ? 1.8 : 2.3}
                      />
                    {/each}

                    {#if inspectedPoint}
                      <line
                        class="ph-cursor"
                        x1={inspectedPoint.x}
                        x2={inspectedPoint.x}
                        y1={yAt(bounds.top)}
                        y2={yAt(bounds.bottom)}
                      />
                      <line class="ph-cursor" x1="0" x2={plotWidth} y1={inspectedPoint.y} y2={inspectedPoint.y} />
                      <circle class="ph-dot-halo" cx={inspectedPoint.x} cy={inspectedPoint.y} r="10" />
                      <circle class="ph-dot-active" cx={inspectedPoint.x} cy={inspectedPoint.y} r="5" />
                    {/if}
                  </svg>

                  <!-- Week inspector: pointer scrub + ARIA slider semantics on the chart itself -->
                  <div
                    class="ph-hit"
                    bind:this={hitEl}
                    role="slider"
                    tabindex="0"
                    aria-label="Inspect recorded week"
                    aria-valuemin={0}
                    aria-valuemax={Math.max(0, points.length - 1)}
                    aria-valuenow={selectedWeek ?? points.length - 1}
                    aria-valuetext={inspectedPoint
                      ? `Week of ${formatMediumDate(inspectedPoint.sample.weekStart)}, score ${inspectedPoint.sample.verdictScore.toFixed(1)}, ${verdictLabel(inspectedPoint.sample.verdictScore)}`
                      : `Latest recorded week ${formatMediumDate(points[points.length - 1].sample.weekStart)}, score ${points[points.length - 1].sample.verdictScore.toFixed(1)}`}
                    onpointerdown={onPointerDown}
                    onpointermove={onPointerMove}
                    onpointerup={onPointerUp}
                    onpointercancel={onPointerCancel}
                    onlostpointercapture={onLostPointerCapture}
                    onkeydown={onHitKeydown}
                  ></div>
                </div>

                <div class="ph-xaxis" aria-hidden="true">
                  {#each xLabels as tickMs (tickMs)}
                    <span style:left={`${(100 * xAt(tickMs)) / plotWidth}%`}>{formatMonthLabel(tickMs)}</span>
                  {/each}
                </div>
              </div>

              <!-- Zone key lives below the plot so no text ever sits over the trace. -->
              <ul class="ph-legend" aria-hidden="true">
                <li><span class="ph-sw ph-sw-yes"></span>Yes ≥ {YES_FLOOR}</li>
                <li><span class="ph-sw ph-sw-mid"></span>Not yet {NO_CEILING} to &lt;{YES_FLOOR}</li>
                <li><span class="ph-sw ph-sw-no"></span>No &lt; {NO_CEILING}</li>
              </ul>

              <figcaption class="ph-scrub-bar">
                <!-- Always three cells, so the readout keeps one height while scrubbing. -->
                <output class="ph-readout">
                  {#if inspectedPoint}
                    <span class="ph-cell"><span class="ph-k">Week</span><span class="ph-v">{inspectedPoint.sample.weekStart}</span></span>
                    <span class="ph-cell">
                      <span class="ph-k">Score</span>
                      <strong class={`ph-v ph-read-${verdictBandFor(inspectedPoint.sample.verdictScore)}`}>
                        {inspectedPoint.sample.verdictScore.toFixed(1)} · {verdictLabel(inspectedPoint.sample.verdictScore)}
                      </strong>
                    </span>
                    <span class="ph-cell">
                      <span class="ph-k">Stories</span>
                      <span class="ph-v">{formatInt(scopedStories.length)} in window</span>
                    </span>
                  {:else}
                    {@const latest = points[points.length - 1].sample}
                    <span class="ph-cell">
                      <span class="ph-k">Recorded</span>
                      <span class="ph-v">{points.length} {points.length === 1 ? "week" : "weeks"}</span>
                    </span>
                    <span class="ph-cell"><span class="ph-k">Latest week</span><span class="ph-v">{latest.weekStart}</span></span>
                    <span class="ph-cell">
                      <span class="ph-k">Latest score</span>
                      <span class="ph-v">{latest.verdictScore.toFixed(1)}</span>
                    </span>
                  {/if}
                </output>
                <p class="ph-keys">
                  <span><kbd class="scr-key">←</kbd><kbd class="scr-key">→</kbd> Step week</span>
                  <span><kbd class="scr-key">Home</kbd><kbd class="scr-key">End</kbd> Earliest / latest week</span>
                  <span><kbd class="scr-key">Esc</kbd> Back to now</span>
                </p>
              </figcaption>
            </figure>
          {:else}
            <p class="ph-empty">No weekly snapshots in this range.</p>
          {/if}
        </div>
      </section>

    <!-- NEWEST-FIRST HN EVIDENCE STREAM -->
    <section id="articles-table" tabindex="-1" class="ph-evidence ph-panel scr-panel" aria-labelledby="ph-feed-heading">
      <div class="ph-strip scr-bar">
        <h2 id="ph-feed-heading">Hacker News stories</h2>
        <span class="ph-strip-fill" aria-hidden="true"></span>
      </div>

      <div class="ph-panel-body">
        <p class="ph-sub">
          <span class="ph-sub-sizer" aria-hidden="true">{storyLeadSizer}</span>
          <span class="ph-sub-live">{storyLead}</span>
        </p>

        <div class="ph-tools">
          <div class="ph-seg ph-chips" role="group" aria-label="Filter stories by sentiment">
            {#each bandFilters as filter (filter.key)}
              <button
                type="button"
                class="ph-btn"
                aria-pressed={band === filter.key}
                onclick={() => {
                  cueToggle()
                  band = filter.key
                  pageIndex = 0
                }}
              >
                {filter.label}
              </button>
            {/each}
          </div>

          <label class="ph-field ph-grep">
            <span>Search</span>
            <input
              type="search"
              bind:value={query}
              oninput={() => {
                pageIndex = 0
              }}
              placeholder="Title, topic or domain"
              autocomplete="off"
            />
          </label>

          <label class="ph-field ph-sort">
            <span>Sort by</span>
            <select
              bind:value={sortKey}
              onchange={() => {
                cueToggle()
                pageIndex = 0
              }}
            >
              {#each sortOptions as option (option.key)}
                <option value={option.key}>{option.label}</option>
              {/each}
            </select>
          </label>
        </div>

        {#if visibleStories.length}
          <div class="ph-cols" aria-hidden="true">
            <span>Posted</span>
            <span>Sentiment</span>
            <span>Story</span>
            <span class="num">Points</span>
            <span class="num">Comments</span>
          </div>

          <ul class="ph-list">
            {#each visibleStories as story (story.hn_id)}
              {@const storyBand = sentimentBand(story.sentiment_score)}
              {@const domain = hostnameOf(story.url)}
              <li>
                <button
                  type="button"
                  class="ph-row"
                  onclick={() => openStory(story)}
                  onpointerenter={() => cueHover(story.sentiment_score * 50)}
                >
                  <span class="ph-date">{formatIsoDate(story)}</span>
                  <span class={`ph-sent ph-sent-${storyBand}`}>{bandScore(story.sentiment_score)}</span>
                  <span class="ph-title">
                    <strong>{story.hn_title}</strong>
                    {#if domain}<small>{domain}</small>{/if}
                  </span>
                  <span class="ph-num"
                    ><span class="sr-only">Points: </span><span class="ph-mob-k" aria-hidden="true">Points: </span
                    >{formatInt(story.hn_score)}</span
                  >
                  <span class="ph-num"
                    ><span class="sr-only">Comments: </span><span class="ph-mob-k" aria-hidden="true">Comments: </span
                    >{formatInt(story.hn_comments)}</span
                  >
                </button>
              </li>
            {/each}
          </ul>

          <nav class="ph-pager" bind:this={pagerEl} aria-label="Story pages">
            <button
              type="button"
              class="ph-btn"
              bind:this={prevBtn}
              disabled={pageIndex === 0}
              onclick={onPreviousClick}
            >Previous</button
            >
            <span>
              {formatInt(pageIndex * PAGE_SIZE + 1)}–{formatInt(pageIndex * PAGE_SIZE + visibleStories.length)} of {formatInt(
                filteredStories.length
              )}
            </span>
            <button
              type="button"
              class="ph-btn"
              bind:this={nextBtn}
              disabled={(pageIndex + 1) * PAGE_SIZE >= filteredStories.length}
              onclick={onNextClick}
            >Next</button
            >
          </nav>
        {:else}
          <p class="ph-empty">No stories match the current filter.</p>
        {/if}
      </div>
    </section>

    <PhosphorMoreInfo quotes={data.detailQuotes} />

    <!-- METHODOLOGY (sample size, rolling window, and weighting live exclusively here) -->
    <details id="ph-method" tabindex="-1" class="ph-method scr-panel" bind:open={methodOpen}>
      <summary><span class="ph-caret" aria-hidden="true"></span>Methodology <code aria-hidden="true">/methodology.txt</code></summary>
      <div class="ph-method-body">
        {#if current.totalAnalyzed}
          <p>
            The current verdict covers {formatInt(current.totalAnalyzed)} articles from a rolling
            {current.monthsAnalyzed}-month window. The full record contains {formatInt(data.permanentRecord.totalArticles)} articles.
            {#if exportedAt} Last updated {formatMediumDate(exportedAt)} (UTC).{/if}
          </p>
        {/if}
        <p>
          Recent articles and stories with more Hacker News points carry more weight. The score measures the positive share
          of all positive and negative contributions on a scale of 0 to 100. A score of {YES_FLOOR} or higher means
          “Yes.” Below {NO_CEILING} means “No.” The rest fall into “Not yet.”
        </p>
        <p>
          Each dot marks a recorded week. The lines connect those readings; they don’t represent daily scores.
          Stories appear newest first by submission date unless you choose another order. Sorting never changes the verdict.
        </p>
      </div>
    </details>

    <footer class="ph-footer">
      <div class="ph-foot-meta">
        <div><span class="ph-sigil" aria-hidden="true">&gt;</span> Hacker News sentiment on AI-assisted coding.</div>
        <div>Unique visitors: <strong><VisitorCounter animated={v12Effects.motionOK} /></strong></div>
      </div>
      <nav aria-label="Source links">
        <a href="https://github.com/ilyaizen/is-ai-good-yet" target="_blank" rel="noreferrer">GitHub</a>
        <a href="https://hcker.news/" target="_blank" rel="noreferrer">Hcker.news</a>
        <a href="https://news.ycombinator.com/item?id=46851589" target="_blank" rel="noreferrer">Original HN post</a>
      </nav>
    </footer>
  </main>

  <PhosphorStoryDialog
    article={inspectedStory}
    onClose={() => {
      inspectedId = null
    }}
    onStep={stepStory}
    hasPrevious={inspectedIndex > 0}
    hasNext={inspectedIndex >= 0 && inspectedIndex < filteredStories.length - 1}
  />
</div>

<style>
  .ph-page {
    --ph-caption: 0.8125rem;
    --ph-section-heading: clamp(1.25rem, 2vw, 1.5rem);
    position: relative;
    min-height: 100vh;
    background: var(--td-ground);
    color: var(--td-ink);
    font-family: var(--font-sans);
    font-size: 0.875rem;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
    /* Faint top bloom so the workspace reads as lit glass rather than flat black. */
    background-image: radial-gradient(
      ellipse 70% 32rem at 50% 0,
      color-mix(in oklch, var(--td-accent) 7%, transparent),
      transparent 72%
    );
    background-repeat: no-repeat;
  }

  /* ~1160px centered workspace; header and main share the same column edges. */
  .ph-wrap {
    width: min(100%, 72.5rem);
    margin-inline: auto;
    padding-inline: clamp(0.85rem, 3vw, 2rem);
  }

  /* Header: compact mono bar, brand + dotted leader + anchors. */
  .ph-header {
    position: static;
    z-index: 20;
    background: var(--td-ground);
    border-bottom: 1px solid var(--td-frame);
    box-shadow: 0 0.7rem 1.4rem -1.1rem var(--td-glow);
  }

  .ph-header-row {
    min-height: 3rem;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.35rem 0.9rem;
    padding-block: 0.45rem;
    font-size: var(--ph-caption);
    font-family: var(--font-mono);
  }

  .ph-brand {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0 0.5rem;
    min-width: 0;
    color: inherit;
    text-decoration: none;
  }

  .ph-brand strong {
    font-family: var(--td-display);
    font-size: 1.05rem;
    font-weight: 400;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--td-ink-bright);
    text-shadow: var(--td-bloom);
  }

  .ph-sigil {
    color: var(--td-accent);
  }

  .ph-scope {
    color: var(--td-muted);
  }

  .ph-leader {
    flex: 1 1 2rem;
    min-width: 1.5rem;
    height: 0;
    align-self: center;
    border-top: 2px dotted var(--td-rule);
  }

  .ph-header-right {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
  }

  .ph-nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
  }

  .ph-link {
    color: var(--td-muted);
    text-decoration: underline dotted;
    text-underline-offset: 0.28em;
    font-family: var(--font-mono);
    transition:
      background-color 120ms var(--ease-swift),
      color 120ms var(--ease-swift),
      box-shadow 120ms var(--ease-swift);
  }

  /* Selective inversion: brand and anchors flip to a bright block; the shadow widens it without shifting layout. */
  .ph-link:hover,
  .ph-link:focus-visible,
  .ph-brand:hover,
  .ph-brand:focus-visible {
    background: var(--td-accent);
    color: var(--td-ground);
    text-decoration: none;
    box-shadow:
      -0.35rem 0 0 var(--td-accent),
      0.35rem 0 0 var(--td-accent);
  }

  .ph-brand:hover :is(strong, .ph-sigil, .ph-scope),
  .ph-brand:focus-visible :is(strong, .ph-sigil, .ph-scope) {
    color: var(--td-ground);
    text-shadow: none;
  }

  .ph-main {
    padding-block: clamp(1.1rem, 3vw, 1.75rem) 3.5rem;
    display: grid;
    gap: clamp(1.4rem, 3vw, 2rem);
  }

  .ph-main > * {
    min-width: 0;
  }

  .ph-panel {
    display: flex;
    flex-direction: column;
    min-width: 0;
    box-shadow:
      0 0 2.2rem -1rem var(--td-glow),
      inset 0 0 2.6rem -1.6rem var(--td-glow);
  }

  .ph-panel-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
    padding: clamp(0.9rem, 2.2vw, 1.25rem);
  }

  /* Title strip: filled bar with the heading, a diagonal fill, and a trailing status. */
  .ph-strip {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 0;
    font-family: var(--font-mono);
  }

  .ph-strip h2 {
    margin: 0;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    color: inherit;
  }

  .ph-strip-fill {
    flex: 1;
    min-width: 0.75rem;
    height: 0.6rem;
    background: repeating-linear-gradient(
      45deg,
      color-mix(in oklch, var(--td-ground) 60%, transparent) 0 1px,
      transparent 1px 4px
    );
  }

  /* Verdict tone: semantic sentiment color drives the restored display via scoped vars */
  .ph-tone-yes {
    --td-verdict: var(--td-pos);
    --td-verdict-ink: var(--td-pos-ink, var(--td-pos));
    --td-verdict-glow: var(--td-pos-soft);
  }

  .ph-tone-mid {
    --td-verdict: var(--td-neu);
    --td-verdict-ink: var(--td-neu-ink, var(--td-neu));
    --td-verdict-glow: var(--td-neu-soft);
  }

  .ph-tone-no {
    --td-verdict: var(--td-neg);
    --td-verdict-ink: var(--td-neg-ink, var(--td-neg));
    --td-verdict-glow: var(--td-neg-soft);
  }

  /* Weekly panel */
  .ph-sub {
    margin: 0;
    max-width: 62ch;
    display: grid;
    font-family: var(--font-sans);
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--td-muted);
  }

  .ph-sub > * {
    grid-area: 1 / 1;
  }

  .ph-sub-sizer {
    visibility: hidden;
  }

  .ph-scope-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem 1.25rem;
  }

  .ph-scope-head .ph-sub {
    flex: 1 1 16rem;
  }

  /* Segmented control: one square frame, shared dividers. Pressed = filled; hover/focus = lit underline, so the two never read alike. */
  .ph-seg {
    display: inline-flex;
    max-width: 100%;
    border: 1px solid var(--td-frame);
  }

  .ph-btn {
    min-height: 2.25rem;
    padding: 0 0.85rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--td-muted);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
    white-space: nowrap;
    font-family: var(--font-mono);
    transition:
      background-color 120ms var(--ease-swift),
      color 120ms var(--ease-swift),
      box-shadow 120ms var(--ease-swift);
  }

  .ph-seg .ph-btn {
    flex: 1 1 auto;
    min-width: 0;
    padding-inline: clamp(0.4rem, 1.6vw, 0.85rem);
  }

  .ph-seg .ph-btn + .ph-btn {
    border-left: 1px solid var(--td-rule);
  }

  .ph-btn:hover:not(:disabled),
  .ph-btn:focus-visible {
    background: var(--td-hover);
    color: var(--td-ink-bright);
    box-shadow: inset 0 -2px 0 var(--td-accent);
  }

  .ph-btn[aria-pressed="true"] {
    background: var(--td-accent);
    color: var(--td-ground);
    box-shadow: 0 0 0.9rem var(--td-glow);
  }

  .ph-btn:disabled {
    border: 1px dashed var(--td-rule-soft);
    color: var(--td-muted);
    cursor: not-allowed;
  }

  @media (pointer: coarse) {
    .ph-btn {
      min-height: 2.75rem;
    }
  }

  .ph-figure {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-height: 0;
    margin: 0;
  }

  /* The plot row flexes with the matched panel height; axis rows are fixed so scrubbing never moves them. */
  .ph-scope-grid {
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: 2.6rem minmax(0, 1fr);
    grid-template-rows: minmax(clamp(14rem, 42vw, 19rem), 1fr) 1.5rem;
    column-gap: 0.4rem;
    row-gap: 0.3rem;
  }

  .ph-yaxis,
  .ph-screen,
  .ph-xaxis {
    position: relative;
    font-family: var(--font-mono);
  }

  .ph-yaxis span {
    position: absolute;
    right: 0.25rem;
    transform: translateY(-50%);
    font-size: 0.75rem;
    line-height: 1;
    color: var(--td-muted);
  }

  .ph-yaxis .ph-tick-yes {
    color: var(--td-pos);
  }

  .ph-yaxis .ph-tick-no {
    color: var(--td-neg);
  }

  .ph-screen {
    min-height: 0;
    border: 1px solid var(--td-frame);
    background: var(--td-ground);
    box-shadow: inset 0 0 2rem var(--td-rule-soft);
    overflow: hidden;
  }

  /* Out of flow: the SVG's viewBox ratio must not size the row it is measured from (bind:clientHeight). */
  .ph-screen svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }

  /* Zone fills carry the Yes / Not yet / No reading; hatch angles differ so they separate without relying on tone alone. */
  .ph-fill-yes {
    fill: url(#ph-hatch-yes);
  }

  .ph-fill-no {
    fill: url(#ph-hatch-no);
  }

  .ph-hatch-yes {
    stroke: var(--td-pos-soft);
    stroke-width: 1;
  }

  .ph-hatch-no {
    stroke: var(--td-neg-soft);
    stroke-width: 1;
  }

  .ph-band {
    fill: var(--td-neu-wash);
  }

  .ph-gridline-minor {
    stroke: var(--td-rule-soft);
    stroke-width: 1;
    opacity: 0.45;
  }

  .ph-gridline {
    stroke: var(--td-rule-soft);
    stroke-width: 1;
  }

  .ph-threshold-yes {
    stroke: var(--td-pos);
    stroke-opacity: 0.85;
    stroke-width: 1.25;
    stroke-dasharray: 5 4;
  }

  .ph-threshold-no {
    stroke: var(--td-neg);
    stroke-opacity: 0.85;
    stroke-width: 1.25;
    stroke-dasharray: 5 4;
  }

  .ph-trace-glow {
    stroke-width: 7;
    stroke-linecap: round;
  }

  .ph-trace-glow-yes {
    stroke: var(--td-pos-soft);
  }

  .ph-trace-glow-mid {
    stroke: var(--td-neu-soft);
  }

  .ph-trace-glow-no {
    stroke: var(--td-neg-soft);
  }

  .ph-trace {
    stroke-width: 2;
    stroke-linecap: round;
  }

  .ph-trace-yes {
    stroke: var(--td-pos);
  }

  .ph-trace-mid {
    stroke: var(--td-neu);
  }

  .ph-trace-no {
    stroke: var(--td-neg);
  }

  .ph-dot-yes {
    fill: var(--td-pos);
  }

  .ph-dot-mid {
    fill: var(--td-neu);
  }

  .ph-dot-no {
    fill: var(--td-neg);
  }

  .ph-dot-latest {
    stroke: var(--td-ink-bright);
    stroke-width: 1.4;
  }

  .ph-cursor {
    stroke: var(--td-ink);
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }

  .ph-dot-halo {
    fill: none;
    stroke: var(--td-verdict, var(--td-accent));
    stroke-opacity: 0.55;
    stroke-width: 1;
  }

  .ph-dot-active {
    fill: var(--td-ground);
    stroke: var(--td-verdict, var(--td-ink-bright));
    stroke-width: 2;
  }

  .ph-hit {
    position: absolute;
    inset: 0;
    cursor: ew-resize;
    touch-action: pan-y;
  }

  .ph-hit:focus-visible {
    outline: 2px solid var(--td-accent);
    outline-offset: -3px;
  }

  .ph-xaxis {
    grid-column: 2;
  }

  .ph-xaxis span {
    position: absolute;
    top: 0.2rem;
    transform: translateX(-50%);
    font-size: 0.75rem;
    line-height: 1;
    color: var(--td-muted);
    white-space: nowrap;
  }

  /* Zone key sits under the plot, so no label ever overlaps the trace. */
  .ph-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 1.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--ph-caption);
    color: var(--td-muted);
    font-family: var(--font-mono);
  }

  .ph-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .ph-sw {
    flex: none;
    width: 1.2rem;
    height: 0.75rem;
    border: 1px solid;
  }

  .ph-sw-yes {
    border-color: var(--td-pos);
    background: repeating-linear-gradient(45deg, var(--td-pos-soft) 0 1px, transparent 1px 4px);
  }

  .ph-sw-mid {
    border-color: var(--td-neu);
    background: var(--td-neu-wash);
  }

  .ph-sw-no {
    border-color: var(--td-neg);
    background: repeating-linear-gradient(-45deg, var(--td-neg-soft) 0 1px, transparent 1px 3px);
  }

  .ph-scrub-bar {
    display: grid;
    gap: 0.7rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--td-rule-soft);
    font-size: var(--ph-caption);
  }

  /* Three cells in both states, each one line, so the readout keeps one height while scrubbing. */
  .ph-readout {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border: 1px solid var(--td-rule);
    background: var(--td-ground);
  }

  .ph-cell {
    display: grid;
    gap: 0.15rem;
    min-width: 0;
    padding: 0.45rem 0.75rem;
    font-family: var(--font-mono);
  }

  .ph-cell + .ph-cell {
    border-left: 1px solid var(--td-rule);
  }

  .ph-k {
    font-size: 0.6875rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--td-muted);
  }

  .ph-v {
    overflow: hidden;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--td-ink-bright);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .ph-readout .ph-read-yes {
    color: var(--td-pos-ink, var(--td-pos));
  }

  .ph-readout .ph-read-mid {
    color: var(--td-neu-ink, var(--td-neu));
  }

  .ph-readout .ph-read-no {
    color: var(--td-neg-ink, var(--td-neg));
  }

  .ph-keys {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1.4rem;
    margin: 0;
    font-size: 0.75rem;
    color: var(--td-muted);
    font-family: var(--font-mono);
  }

  .ph-keys span {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }

  /* Evidence terminal: command row (filters · search · sort), then the table. */
  .ph-tools {
    display: flex;
    align-items: stretch;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin: 1rem 0;
    font-size: var(--ph-caption);
    font-family: var(--font-mono);
  }

  .ph-chips {
    flex: 0 1 auto;
  }

  .ph-field {
    display: flex;
    align-items: stretch;
    min-height: 2.25rem;
    border: 1px solid var(--td-frame);
    background: var(--td-ground);
    color: var(--td-ink);
    transition:
      box-shadow 120ms var(--ease-swift),
      border-color 120ms var(--ease-swift);
  }

  .ph-grep {
    flex: 1 1 14rem;
  }

  .ph-sort {
    flex: 0 1 15rem;
  }

  /* The inner control drops its own ring; the whole field gets one clear outline instead. */
  .ph-field:focus-within {
    border-color: var(--td-accent);
    outline: 2px solid var(--td-accent);
    outline-offset: 2px;
    box-shadow: 0 0 0.9rem var(--td-glow);
  }

  .ph-field > span {
    display: flex;
    align-items: center;
    flex: none;
    padding: 0 0.7rem;
    border-right: 1px solid var(--td-rule);
    background: var(--td-raised);
    font-size: 0.6875rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--td-muted);
  }

  /* Prompt glyph for the search command; the second declaration gives it an empty accessible name where supported. */
  .ph-grep > span::before {
    content: ">";
    content: ">" / "";
    margin-right: 0.45rem;
    color: var(--td-accent);
  }

  .ph-field input,
  .ph-field select {
    flex: 1;
    min-width: 0;
    padding: 0 0.7rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--td-ink);
    font: inherit;
    font-size: 0.875rem;
    outline: none;
  }

  .ph-field input {
    caret-color: var(--td-accent);
  }

  .ph-field input::placeholder {
    color: var(--td-muted);
    opacity: 1;
  }

  .ph-field select {
    cursor: pointer;
  }

  .ph-field select option {
    background: var(--td-ground);
    color: var(--td-ink);
  }

  .ph-cols,
  .ph-row {
    display: grid;
    grid-template-columns: 6.5rem 5.5rem minmax(0, 1fr) 4.5rem 5.5rem;
    align-items: center;
    column-gap: 1rem;
  }

  .ph-cols {
    padding: 0.5rem 0.85rem;
    border: 1px solid var(--td-frame);
    background: var(--td-raised);
    font-size: 0.6875rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--td-muted);
    font-family: var(--font-mono);
  }

  .ph-cols .num,
  .ph-num {
    text-align: right;
    white-space: nowrap;
  }

  .ph-list {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--td-rule);
    border-top: 0;
  }

  .ph-list li:last-child .ph-row {
    border-bottom: 0;
  }

  /* Row colors run through two variables so the whole row can invert on hover/focus without per-child overrides. */
  .ph-row {
    --row-ink: var(--td-ink);
    --row-dim: var(--td-muted);
    width: 100%;
    padding: 0.7rem 0.85rem;
    border: 0;
    border-bottom: 1px solid var(--td-rule-soft);
    border-radius: 0;
    background: transparent;
    color: var(--row-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      background-color 110ms var(--ease-swift),
      color 110ms var(--ease-swift);
  }

  .ph-row:hover,
  .ph-row:focus-visible {
    --row-ink: var(--td-ground);
    --row-dim: color-mix(in oklch, var(--td-ground) 82%, var(--td-accent));
    background: var(--td-accent);
  }

  /* Accent-colored focus rings vanish on the accent fill, so the focused row gets a ground-colored one inside. */
  .ph-row:focus-visible {
    outline: 2px dashed var(--td-ground);
    outline-offset: -5px;
  }

  .ph-date {
    color: var(--row-dim);
    font-size: var(--ph-caption);
    white-space: nowrap;
    font-family: var(--font-mono);
  }

  /* Sentiment reads by glyph + outline style as well as tone: + solid, · dashed, − hatched. */
  .ph-sent {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    width: fit-content;
    min-width: 4.4rem;
    padding: 0.1rem 0.45rem;
    border: 1px solid currentColor;
    font-size: var(--ph-caption);
    font-weight: 700;
    white-space: nowrap;
    font-family: var(--font-mono);
  }

  .ph-sent-pos {
    color: var(--td-pos-ink, var(--td-pos));
    background: var(--td-pos-wash);
  }

  .ph-sent-neu {
    color: var(--td-neu-ink, var(--td-neu));
    border-style: dashed;
  }

  .ph-sent-neg {
    color: var(--td-neg-ink, var(--td-neg));
    background: repeating-linear-gradient(-45deg, var(--td-neg-soft) 0 1px, transparent 1px 4px);
  }

  /* On the inverted row the badge becomes a ground-colored chip that keeps its own tone. */
  .ph-row:hover .ph-sent,
  .ph-row:focus-visible .ph-sent {
    background: var(--td-ground);
  }

  .ph-title {
    display: grid;
    gap: 0.15rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .ph-title strong {
    font-family: var(--font-sans);
    font-size: 1rem;
    font-weight: 500;
    line-height: 1.35;
    color: var(--row-ink);
  }

  .ph-title small {
    font-size: 0.75rem;
    color: var(--row-dim);
    font-family: var(--font-mono);
  }

  .ph-num {
    color: var(--row-ink);
    font-size: 0.875rem;
    font-family: var(--font-mono);
  }

  .ph-mob-k {
    display: none;
  }

  .ph-pager {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-top: 0.9rem;
    font-family: var(--font-mono);
    font-size: var(--ph-caption);
    color: var(--td-muted);
  }

  .ph-pager .ph-btn {
    min-width: 6.5rem;
    border: 1px solid var(--td-frame);
  }

  .ph-empty {
    margin: 0;
    padding: 1.5rem 0.85rem;
    border: 1px dashed var(--td-rule);
    color: var(--td-muted);
  }

  /* Methodology: same framed panel as the instruments; the summary is a full-width bar that inverts on hover/focus. */
  .ph-method {
    scroll-margin-top: 6rem;
  }

  .ph-method summary {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    min-height: 2.75rem;
    padding: 0.5rem 0.9rem;
    list-style: none;
    cursor: pointer;
    color: var(--td-accent);
    font-family: var(--td-display);
    font-size: 1rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    transition:
      background-color 120ms var(--ease-swift),
      color 120ms var(--ease-swift);
  }

  .ph-method summary::-webkit-details-marker {
    display: none;
  }

  .ph-method summary:hover,
  .ph-method summary:focus-visible {
    background: var(--td-accent);
    color: var(--td-ground);
  }

  .ph-method summary:focus-visible {
    outline: 2px dashed var(--td-ground);
    outline-offset: -5px;
  }

  .ph-caret {
    flex: none;
    width: 0;
    height: 0;
    border-left: 0.5rem solid currentColor;
    border-block: 0.3rem solid transparent;
    transition: transform 120ms var(--ease-swift);
  }

  .ph-method[open] .ph-caret {
    transform: rotate(90deg);
  }

  .ph-method[open] summary {
    border-bottom: 1px solid var(--td-rule);
  }

  .ph-method summary code {
    margin-left: auto;
    font: 400 var(--ph-caption) var(--font-mono);
    letter-spacing: 0;
    text-transform: none;
    color: inherit;
  }

  .ph-method-body {
    display: grid;
    gap: 0.7rem;
    max-width: 70ch;
    padding: 1rem 0.9rem 1.25rem;
    color: var(--td-ink);
    font-family: var(--font-sans);
    font-size: 1rem;
    line-height: 1.65;
  }

  .ph-method-body p {
    margin: 0;
  }

  /* Footer: dashed rule echoes the header leader. */
  .ph-footer {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem 1.5rem;
    padding-top: 1rem;
    border-top: 1px dashed var(--td-rule);
    font-size: var(--ph-caption);
    color: var(--td-muted);
  }

  .ph-foot-meta {
    display: grid;
    gap: 0.25rem;
  }

  .ph-footer strong {
    font-family: var(--font-mono);
    color: var(--td-accent);
  }

  .ph-footer nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.6rem;
    font-family: var(--font-mono);
  }

  .ph-footer a {
    padding: 0.2rem 0.45rem;
    color: var(--td-muted);
    text-decoration: underline;
    text-underline-offset: 0.2em;
    transition:
      background-color 120ms var(--ease-swift),
      color 120ms var(--ease-swift);
  }

  .ph-footer a:hover,
  .ph-footer a:focus-visible {
    background: var(--td-accent);
    color: var(--td-ground);
    text-decoration: none;
  }

  :is(a, button, input, select, summary):focus-visible {
    outline: 2px solid var(--td-accent);
    outline-offset: 2px;
  }

  :global(html.fx-off) .ph-trace-glow,
  :global(html.ph-scrubbing) .ph-trace-glow {
    display: none;
  }

  :global(html.fx-off) .ph-btn,
  :global(html.fx-off) .ph-row,
  :global(html.fx-off) .ph-link,
  :global(html.fx-off) .ph-brand,
  :global(html.fx-off) .ph-field,
  :global(html.fx-off) .ph-method summary,
  :global(html.fx-off) .ph-caret,
  :global(html.fx-off) .ph-footer a {
    transition: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .ph-trace-glow {
      display: none;
    }

    .ph-btn,
    .ph-row,
    .ph-link,
    .ph-brand,
    .ph-field,
    .ph-method summary,
    .ph-caret,
    .ph-footer a {
      transition: none;
    }
  }

  @media (max-width: 680px) {
    .ph-scope {
      display: none;
    }

    .ph-leader {
      display: none;
    }

    .ph-chips,
    .ph-grep,
    .ph-sort {
      flex: 1 1 100%;
    }

    .ph-cols {
      display: none;
    }

    /* Title leads on its own line; date, sentiment and counts wrap beneath it. */
    .ph-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem 0.85rem;
      padding-inline: 0.65rem;
    }

    .ph-title {
      flex-basis: 100%;
      order: -1;
    }

    .ph-num {
      text-align: left;
    }

    .ph-mob-k {
      display: inline;
      color: var(--row-dim);
    }

    /* Count on its own line, buttons share the row below, so nothing exceeds 320px. */
    .ph-pager {
      flex-wrap: wrap;
    }

    .ph-pager span {
      order: -1;
      flex-basis: 100%;
    }

    .ph-pager .ph-btn {
      flex: 1;
      min-width: 0;
    }

    /* One cell per line, label left and value right, so the readout height is identical in both states. */
    .ph-readout {
      grid-template-columns: minmax(0, 1fr);
    }

    .ph-cell {
      grid-template-columns: auto minmax(0, 1fr);
      align-items: baseline;
      gap: 0.75rem;
    }

    .ph-cell + .ph-cell {
      border-left: 0;
      border-top: 1px solid var(--td-rule);
    }

    .ph-v {
      text-align: right;
    }
  }

  @media (max-width: 30rem) {
    .ph-btn {
      font-size: 0.7rem;
      letter-spacing: 0.04em;
    }

    .ph-seg .ph-btn {
      padding-inline: 0.3rem;
    }

    .ph-method summary code {
      display: none;
    }
  }

  /* Forced colors drop backgrounds, so each inverse or filled state keeps an outline. */
  @media (forced-colors: active) {
    .ph-row:hover,
    .ph-row:focus-visible,
    .ph-btn[aria-pressed="true"],
    .ph-method summary:hover,
    .ph-method summary:focus-visible,
    .ph-footer a:hover,
    .ph-footer a:focus-visible {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  /* Print: ink on paper, static layout, no controls; backgrounds forced on so meter fills and title strips survive. */
  @media print {
    .ph-page {
      --td-ground: #fff;
      --td-surface: #fff;
      --td-raised: #eee;
      --td-ink: #000;
      --td-ink-bright: #000;
      --td-muted: #333;
      --td-faint: #555;
      --td-accent: #000;
      --td-frame: #000;
      --td-rule: #666;
      --td-rule-soft: #999;
      --td-hover: #eee;
      --td-glow: transparent;
      --td-bloom: none;
      --td-hatch: #999;
      --td-pos: #000;
      --td-neu: #000;
      --td-neg: #000;
      --td-pos-ink: #000;
      --td-neu-ink: #000;
      --td-neg-ink: #000;
      --td-pos-soft: #888;
      --td-neu-soft: #888;
      --td-neg-soft: #888;
      --td-pos-wash: #ddd;
      --td-neu-wash: #eee;
      --td-neg-wash: #ccc;
      min-height: 0;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .ph-panel {
      box-shadow: none;
      outline: 0;
      break-inside: avoid;
    }

    .ph-row {
      break-inside: avoid;
    }

    .ph-nav,
    .ph-leader,
    .ph-ranges,
    .ph-tools,
    .ph-pager,
    .ph-keys,
    .ph-hit {
      display: none;
    }
  }
</style>
