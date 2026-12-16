<script lang="ts">
  import { onMount } from "svelte"
  import { cueKeystroke, cueReveal } from "$lib/audio/v12-sound"
  import PhosphorMark from "./phosphor-mark.svelte"
  import { v12Effects } from "$lib/state/v12-effects.svelte"
  import {
    drawSignalBeat,
    drawSignalGenesis,
    drawSignalReveal,
    signalGrid,
    type SignalPalette,
  } from "./veil-signal"

  type Phase = "genesis" | "beat" | "reveal" | "typing" | "ready" | "lifting" | "done"

  const QUESTION = "Is AI “Good” Yet?"
  const GOOD_START = 7
  const GOOD_END = 10
  const GENESIS_MS = 2300
  const BEAT_MS = 240
  const REVEAL_MS = 560
  const PHASE_CAPTIONS = [
    "EXCITING THE CORPUS",
    "WEIGHING THE SIGNAL",
    "RESOLVING THE VERDICT",
    "OPENING THE INTERFACE",
  ]

  let {
    onReveal,
    onComplete,
    articleCount = 0,
    monthsAnalyzed = 12,
    lastUpdateTimestamp = null,
  }: {
    onReveal: () => void
    onComplete: () => void
    articleCount?: number
    monthsAnalyzed?: number
    lastUpdateTimestamp?: number | null
  } = $props()

  let phase = $state<Phase>("genesis")
  let typed = $state("")
  let streamed = $state(["", ""])
  let hudBeat = $state(0)
  let gridLabel = $state("--")

  let canvasEl = $state<HTMLCanvasElement>()
  let stageEl = $state<HTMLDivElement>()
  let barEl = $state<HTMLSpanElement>()
  let skipButton = $state<HTMLButtonElement>()
  let revealButton = $state<HTMLButtonElement>()

  let ctx: CanvasRenderingContext2D | null = null
  let canvasWidth = 0
  let canvasHeight = 0
  let canvasDpr = 1
  let rafId = 0
  let runId = 0
  let liftTimer: ReturnType<typeof setTimeout> | undefined
  let pendingScroll = false

  function numberWithCommas(value: number): string {
    return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  }

  function roundToNearest(value: number, roundTo = 100): number {
    return Math.round(value / roundTo) * roundTo
  }

  const windowMonths = $derived(monthsAnalyzed > 0 ? monthsAnalyzed : 12)
  const roundedCount = $derived(numberWithCommas(roundToNearest(Math.max(0, articleCount))))
  const descriptionLines = $derived([
    "This site tracks Hacker News sentiment on AI-assisted coding.",
    `It draws on ~${roundedCount} AI-related articles in the archive; the current verdict is a points-weighted reading of the rolling ${windowMonths}-month window.`,
  ])

  function relativeTime(timestamp: number): string {
    const diffMs = Date.now() - timestamp * 1000
    const minutes = Math.floor(diffMs / 60000)
    if (minutes < 1) return "just now"
    if (minutes < 60) return `${minutes} minutes ago`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours} hours ago`
    const days = Math.floor(hours / 24)
    if (days < 7) return `${days} days ago`
    const weeks = Math.floor(days / 7)
    if (weeks < 4) return `${weeks} weeks ago`
    const months = Math.floor(days / 30)
    if (months < 12) return `${months} months ago`
    return `${Math.floor(days / 365)} years ago`
  }

  const updateLine = $derived.by(() => {
    if (lastUpdateTimestamp === null || !Number.isFinite(lastUpdateTimestamp)) return null
    const date = new Date(lastUpdateTimestamp * 1000)
    if (Number.isNaN(date.getTime())) return null
    const formatted = date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    return `Updated: ${formatted} (${relativeTime(lastUpdateTimestamp)})`
  })

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  function charDelay(ch: string, index: number): number {
    if (ch === " ") return 46
    if (index >= GOOD_START && index <= GOOD_END) return 62
    return 26 + ((index * 13) % 16)
  }

  function finishPromptNow(run?: number): void {
    if (run !== undefined && run !== runId) return
    typed = QUESTION
    streamed = [...descriptionLines]
    phase = "ready"
  }

  function readPalette(): SignalPalette {
    const probe = document.createElement("span")
    probe.setAttribute("aria-hidden", "true")
    probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;"
    document.body.appendChild(probe)
    const style = getComputedStyle(probe)
    const colorOf = (token: string): string => {
      probe.style.color = `var(${token})`
      return style.color || "rgb(255, 255, 255)"
    }
    const backgroundOf = (token: string): string => {
      probe.style.backgroundColor = `var(${token})`
      return style.backgroundColor || "rgb(0, 0, 0)"
    }
    const palette: SignalPalette = {
      ground: backgroundOf("--td-ground"),
      bright: colorOf("--td-accent"),
      mid: colorOf("--td-ink"),
      dim: colorOf("--td-muted"),
    }
    probe.remove()
    return palette
  }

  function setupCanvas(): void {
    if (!canvasEl) return
    const width = window.innerWidth
    const height = window.innerHeight
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvasWidth = width
    canvasHeight = height
    canvasDpr = dpr
    canvasEl.width = Math.max(1, Math.round(width * dpr))
    canvasEl.height = Math.max(1, Math.round(height * dpr))
    ctx = canvasEl.getContext("2d", { alpha: true })
    const grid = signalGrid(width, height)
    gridLabel = `${grid.cols}x${grid.rows}`
  }

  function paintHud(progress: number): void {
    const beat = progress < 0.28 ? 0 : progress < 0.65 ? 1 : progress < 0.84 ? 2 : 3
    if (beat !== hudBeat) hudBeat = beat
    const total = 30
    const filled = Math.min(total, Math.max(0, Math.round(progress * total)))
    if (barEl) barEl.textContent = `${"=".repeat(filled)}${".".repeat(total - filled)}`
  }

  function startIntro(): void {
    const run = ++runId
    cancelAnimationFrame(rafId)
    clearTimeout(liftTimer)
    phase = "genesis"
    typed = ""
    streamed = ["", ""]
    hudBeat = 0
    pendingScroll = false

    const forcedColors = window.matchMedia("(forced-colors: active)").matches
    if (!v12Effects.motionOK || forcedColors) {
      finishPromptNow()
      return
    }

    setupCanvas()
    if (!ctx || !canvasEl) {
      finishPromptNow()
      return
    }
    const palette = readPalette()
    const start = performance.now()
    let beatStart = 0
    let revealStart = 0

    const frame = (now: number): void => {
      if (run !== runId || !ctx) return
      if (phase === "genesis") {
        const progress = Math.min(1, (now - start) / GENESIS_MS)
        ctx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0)
        drawSignalGenesis(ctx, canvasWidth, canvasHeight, progress, now - start, palette)
        paintHud(progress)
        if (progress >= 1) {
          phase = "beat"
          beatStart = now
        }
      } else if (phase === "beat") {
        ctx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0)
        drawSignalBeat(ctx, canvasWidth, canvasHeight, palette)
        if (now - beatStart >= BEAT_MS) {
          phase = "reveal"
          revealStart = now
        }
      } else if (phase === "reveal") {
        const progress = Math.min(1, (now - revealStart) / REVEAL_MS)
        ctx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0)
        drawSignalReveal(ctx, canvasWidth, canvasHeight, progress, palette)
        if (progress >= 1) {
          phase = "typing"
          void typePrompt(run)
          return
        }
      } else {
        return
      }
      rafId = requestAnimationFrame(frame)
    }
    rafId = requestAnimationFrame(frame)
  }

  async function typePrompt(run: number): Promise<void> {
    if (run !== runId) return
    if (!v12Effects.motionOK) {
      finishPromptNow(run)
      return
    }
    typed = ""
    streamed = ["", ""]
    await sleep(60)
    if (run !== runId) return
    for (let i = 0; i < QUESTION.length; i += 1) {
      if (!v12Effects.motionOK) {
        finishPromptNow(run)
        return
      }
      const ch = QUESTION[i]
      typed += ch
      cueKeystroke(ch === " " ? "space" : "char")
      await sleep(charDelay(ch, i))
      if (run !== runId) return
    }
    await sleep(60)
    if (run !== runId) return
    cueKeystroke("enter")

    const tokens = descriptionLines.map((line) => line.match(/\S+\s*/g) ?? [])
    for (const [index, chunk] of tokens.entries()) {
      for (const token of chunk) {
        if (!v12Effects.motionOK) {
          finishPromptNow(run)
          return
        }
        streamed[index] += token
        await sleep(12)
        if (run !== runId) return
      }
    }
    finishPromptNow(run)
  }

  function scrollToAbout(): void {
    const target = document.getElementById("ph-method") ?? document.getElementById("details")
    if (target instanceof HTMLDetailsElement) target.open = true
    target?.scrollIntoView({ behavior: v12Effects.motionOK ? "smooth" : "auto", block: "start" })
  }

  function reveal(): void {
    if (phase === "lifting" || phase === "done") return
    runId += 1
    cancelAnimationFrame(rafId)
    clearTimeout(liftTimer)
    if (!v12Effects.fx) {
      onReveal()
      phase = "done"
      onComplete()
      return
    }
    cueReveal()
    onReveal()
    phase = "lifting"
    liftTimer = setTimeout(
      () => {
        phase = "done"
        onComplete()
        if (pendingScroll) {
          pendingScroll = false
          requestAnimationFrame(scrollToAbout)
        }
      },
      v12Effects.motionOK ? 420 : 180
    )
  }

  function handleAbout(): void {
    if (phase !== "ready") return
    pendingScroll = true
    reveal()
  }

  function cycleFocus(event: KeyboardEvent): void {
    const scope = stageEl
    if (!scope) return
    const items = Array.from(scope.querySelectorAll<HTMLButtonElement>(".veil-actions button:not(:disabled)")).filter(
      (button) => button.getClientRects().length > 0
    )
    event.preventDefault()
    if (!items.length) return
    const activeIndex = items.findIndex((button) => button === document.activeElement)
    const next = event.shiftKey
      ? activeIndex <= 0
        ? items.length - 1
        : activeIndex - 1
      : activeIndex === -1 || activeIndex === items.length - 1
        ? 0
        : activeIndex + 1
    items[next]?.focus()
  }

  function onKey(event: KeyboardEvent): void {
    if (phase === "lifting" || phase === "done" || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === "Escape") {
      event.preventDefault()
      reveal()
      return
    }
    if (event.key === "Tab") {
      cycleFocus(event)
      return
    }
    if (phase === "ready" && event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault()
      reveal()
    }
  }

  $effect(() => {
    if (!v12Effects.fx && phase !== "done" && phase !== "lifting") {
      reveal()
      return
    }
    if (
      !v12Effects.motionOK &&
      (phase === "genesis" || phase === "beat" || phase === "reveal" || phase === "typing")
    ) {
      runId += 1
      cancelAnimationFrame(rafId)
      finishPromptNow()
    }
  })

  $effect(() => {
    if (phase === "genesis" || phase === "beat" || phase === "reveal" || phase === "typing") {
      skipButton?.focus({ preventScroll: true })
    } else if (phase === "ready") {
      revealButton?.focus({ preventScroll: true })
    }
  })

  onMount(() => {
    const onResize = (): void => {
      if (phase === "genesis" || phase === "beat" || phase === "reveal") setupCanvas()
    }
    window.addEventListener("resize", onResize)
    startIntro()
    return () => {
      runId += 1
      cancelAnimationFrame(rafId)
      clearTimeout(liftTimer)
      window.removeEventListener("resize", onResize)
    }
  })

  const contentVisible = $derived(
    phase === "reveal" || phase === "typing" || phase === "ready" || phase === "lifting"
  )
  const fxVisible = $derived(phase === "genesis" || phase === "beat" || phase === "reveal")
  const revealFx = $derived(phase === "reveal")
  const statusText = $derived(
    phase === "ready"
      ? `${descriptionLines.join(" ")} Select Answer to see the verdict.`
      : phase === "done"
        ? ""
        : "Intro playing. Press Escape to skip."
  )
</script>

<svelte:window onkeydown={onKey} />

{#if phase !== "done"}
  <div class="veil dir-phosphor" class:lifting={phase === "lifting"} class:veil-intro={phase === "genesis" || phase === "beat"} role="dialog" aria-modal="true" aria-labelledby="veil-heading">
    <canvas
      bind:this={canvasEl}
      class="veil-fx"
      class:veil-fx-on={fxVisible}
      class:veil-fx-reveal={revealFx}
      aria-hidden="true"
    ></canvas>

    {#if phase === "genesis"}
      <div class="gen-hud" style={`--gen-ms: ${GENESIS_MS}ms`} aria-hidden="true">
        <div class="gen-hud-top">
          <span>IS-AI-GOOD-YET / SENTIMENT SIGNAL</span>
          <span>PHASE 0{hudBeat + 1} / {gridLabel}</span>
        </div>
        <div class="gen-mark"><PhosphorMark mood="neutral" /></div>
        <div class="gen-hud-bottom">
          <p class="gen-caption">{PHASE_CAPTIONS[hudBeat]}</p>
          <p class="gen-progress">[<span bind:this={barEl} class="gen-bar"></span>]</p>
          <p class="gen-skip">[ ENTER / ESC ] SKIP INTRO</p>
        </div>
      </div>
    {/if}

    <div
      bind:this={stageEl}
      class="veil-stage"
      class:veil-stage-visible={contentVisible}
      inert={phase === "lifting" || undefined}
    >
      <h1 id="veil-heading" class="sr-only">Is AI &ldquo;Good&rdquo; Yet?</h1>
      <p class="sr-only" aria-live="polite">{statusText}</p>

      <div
        class="veil-body"
        class:veil-body-visible={contentVisible}
        inert={phase !== "ready" || undefined}
        aria-hidden={contentVisible ? undefined : "true"}
      >
        <div class="veil-mark" aria-hidden="true"><PhosphorMark mood="neutral" /></div>

        <p class="veil-question" aria-hidden="true">
          <span class="veil-sigil">&gt;</span>
          <span class="veil-line">
            <span class="veil-ghost">{QUESTION}</span>
            <span class="veil-live"
              >{typed.slice(0, GOOD_START)}<span class="veil-good">{typed.slice(GOOD_START, GOOD_END + 1)}</span
              >{typed.slice(GOOD_END + 1)}{#if typed.length < QUESTION.length}<span class="veil-caret"></span>{/if}</span
            >
          </span>
        </p>

        <div class="veil-description" aria-hidden="true">
          {#each descriptionLines as line, index (line)}
            <p><span class="veil-ghost">{line}</span><span>{streamed[index]}</span></p>
          {/each}
          {#if updateLine && phase === "ready"}
            <p class="veil-update">{updateLine}</p>
          {/if}
        </div>
      </div>

      <div class="veil-actions">
        {#if phase === "genesis" || phase === "beat" || phase === "reveal" || phase === "typing"}
          <button bind:this={skipButton} type="button" class="scr-btn" onclick={reveal} title="Skip intro (Escape)">Skip intro</button>
        {:else}
          <button bind:this={revealButton} type="button" class="scr-btn scr-btn-primary" onclick={reveal}>Answer</button>
          <button type="button" class="scr-btn" onclick={handleAbout}>About</button>
        {/if}
      </div>

      <p class="veil-hint scr-label" class:veil-hint-visible={contentVisible} aria-hidden="true">
        {#if phase === "ready"}<span><kbd class="scr-key">Enter</kbd> Answer</span>{/if}
        <span><kbd class="scr-key">Esc</kbd> Skip</span>
      </p>
    </div>
  </div>
{/if}

<style>
  .veil {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    padding: clamp(1rem, 4vw, 2.5rem);
    overflow-y: auto;
    background: var(--td-ground);
    color: var(--td-ink);
    font-family: var(--font-sans);
    transform-origin: center center;
  }

  .veil-fx {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: none;
    z-index: 1;
    pointer-events: none;
    filter: drop-shadow(0 0 6px var(--td-glow));
  }

  .veil-fx-on {
    display: block;
  }

  .veil-fx-reveal {
    z-index: 5;
  }

  .gen-hud {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: clamp(1rem, 3vw, 2rem);
    pointer-events: none;
    color: var(--td-muted);
    font-family: var(--font-mono);
    font-size: 0.72rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    background: linear-gradient(
      180deg,
      var(--td-ground) 0%,
      color-mix(in oklch, var(--td-ground) 72%, transparent) 7%,
      transparent 16%,
      transparent 62%,
      color-mix(in oklch, var(--td-ground) 72%, transparent) 76%,
      var(--td-ground) 90%,
      var(--td-ground) 100%
    );
  }

  .gen-mark {
    position: absolute;
    left: 50%;
    top: 50%;
    width: clamp(4.75rem, 15vmin, 8rem);
    transform: translate(-50%, -50%);
    color: var(--td-accent);
    filter: drop-shadow(0 0 0.7rem var(--td-glow));
    opacity: 0;
    animation: gen-mark-in var(--gen-ms, 2300ms) linear both;
  }

  @keyframes gen-mark-in {
    0%,
    68% {
      opacity: 0;
    }
    84%,
    100% {
      opacity: 1;
    }
  }

  .gen-hud-top {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
  }

  .gen-hud-top span:first-child {
    color: var(--td-ink);
  }

  .gen-hud-bottom {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    padding-bottom: clamp(2.5rem, 10vh, 5rem);
    text-align: center;
  }

  .gen-caption {
    margin: 0;
    color: var(--td-accent);
    font-size: 0.82rem;
    letter-spacing: 0.16em;
    text-shadow: 0 0 0.5em var(--td-glow);
  }

  .gen-progress {
    margin: 0;
    color: var(--td-muted);
    white-space: nowrap;
  }

  .gen-bar {
    color: var(--td-accent);
  }

  .gen-skip {
    margin: 0;
    color: var(--td-muted);
    font-size: 0.68rem;
  }

  .veil-stage {
    position: relative;
    z-index: 4;
    width: min(100%, 48rem);
    margin: auto;
    display: grid;
    gap: 1.25rem;
    padding: clamp(1.25rem, 4vw, 2.25rem);
    border: 1px solid transparent;
    background: transparent;
    color: var(--td-ink);
  }

  .veil-stage-visible {
    border-color: var(--td-frame);
    background: var(--td-surface);
    outline: 1px solid var(--td-rule-soft);
    outline-offset: 3px;
    box-shadow: 0 0 2rem -1rem var(--td-glow);
  }

  .veil-body {
    display: grid;
    justify-items: center;
    gap: 1rem;
    min-width: 0;
    visibility: hidden;
    opacity: 0;
    text-align: center;
  }

  .veil-body-visible {
    visibility: visible;
    opacity: 1;
  }

  .veil-mark {
    width: clamp(3.25rem, 12vw, 4.75rem);
    color: var(--td-accent);
    filter: drop-shadow(0 0 5px var(--td-glow));
  }

  .veil-question {
    margin: 0;
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 0.5ch;
    font-size: clamp(1.5rem, 5.4vw, 2.75rem);
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--td-ink-bright);
    font-family: var(--td-display);
  }

  .veil-sigil {
    color: var(--td-accent);
  }

  /* Hidden full line fixes the width/wrap so typing never re-centers the question. */
  .veil-line {
    display: grid;
    text-align: left;
  }

  .veil-line > * {
    grid-area: 1 / 1;
  }

  .veil-ghost {
    visibility: hidden;
  }

  .veil-good {
    color: var(--td-accent);
    text-shadow: 0 0 0.35em var(--td-glow);
  }

  .veil-caret {
    display: inline-block;
    width: 0.55em;
    height: 1.05em;
    margin-left: 0.06em;
    background: var(--td-accent);
    vertical-align: text-bottom;
    animation: veil-blink 1s steps(1) infinite;
  }

  .veil-description {
    display: grid;
    justify-items: center;
    gap: 0.45rem;
    max-width: 100%;
    color: var(--td-muted);
    font-family: var(--font-sans);
    font-size: 0.98rem;
    line-height: 1.6;
    text-align: left;
  }

  .veil-description p {
    display: grid;
    width: fit-content;
    max-width: 100%;
    margin: 0;
  }

  .veil-description p > * {
    grid-area: 1 / 1;
  }

  .veil-description p > .veil-ghost {
    visibility: hidden;
  }

  .veil-update {
    margin-top: 0.15rem;
    color: var(--td-muted);
    font-family: var(--font-mono);
    font-size: 0.78rem;
  }

  .veil-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    min-height: 2.75rem;
  }

  .veil-actions :global(.scr-btn) {
    min-width: 8.5rem;
  }

  /* During the genesis field the Skip control sits on the bottom edge instead of the screen center. */
  .veil-intro .veil-actions {
    position: fixed;
    left: 50%;
    bottom: clamp(1rem, 4vh, 2rem);
    transform: translateX(-50%);
    z-index: 5;
    min-height: 0;
  }

  .veil-hint {
    margin: 0;
    padding: 0.7rem 1rem 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.35rem 1.5rem;
    border-top: 1px solid var(--td-rule-soft);
    visibility: hidden;
    opacity: 0;
    font-family: var(--font-mono);
  }

  .veil-hint-visible {
    visibility: visible;
    opacity: 1;
  }

  @keyframes veil-blink {
    0%,
    50% {
      opacity: 1;
    }
    51%,
    100% {
      opacity: 0;
    }
  }

  @keyframes veil-crt-off {
    0% {
      transform: scale(1, 1);
      opacity: 1;
    }
    55% {
      transform: scale(1, 0.004);
      opacity: 1;
    }
    100% {
      transform: scale(0, 0.004);
      opacity: 0;
    }
  }

  @keyframes veil-fade {
    to {
      opacity: 0;
    }
  }

  .veil.lifting {
    pointer-events: none;
    animation: veil-crt-off 420ms var(--ease-swift) forwards;
  }

  :global(html.fx-off) .veil {
    display: none;
  }

  :global(html.fx-off) .veil-fx,
  :global(html.fx-off) .gen-hud {
    display: none;
  }

  :global(html.fx-off) .veil-body,
  :global(html.fx-off) .veil-hint {
    visibility: visible;
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    .veil.lifting {
      animation-name: veil-fade;
      animation-duration: 180ms;
    }

    .veil-fx,
    .gen-hud {
      display: none;
    }

    .veil-good {
      text-shadow: none;
    }

    .veil-caret {
      animation: none;
      opacity: 0.65;
    }

    .veil-mark {
      filter: none;
    }
  }

  @media (forced-colors: active) {
    .veil-fx,
    .gen-hud {
      display: none;
    }

    .veil-stage-visible {
      border: 1px solid CanvasText;
      outline-color: CanvasText;
    }

    .veil-caret {
      forced-color-adjust: none;
      background: CanvasText;
    }

    .veil-actions :global(.scr-btn) {
      border: 1px solid CanvasText;
    }
  }

  @media print {
    .veil {
      position: static;
      min-height: 0;
      background: #fff;
      color: #000;
    }

    .veil-fx,
    .gen-hud,
    .veil-actions,
    .veil-hint {
      display: none;
    }

    .veil-body {
      visibility: visible;
      opacity: 1;
    }

    .veil-stage-visible {
      border: 1px solid #000;
      background: #fff;
      color: #000;
      box-shadow: none;
      outline: 0;
    }
  }
</style>
