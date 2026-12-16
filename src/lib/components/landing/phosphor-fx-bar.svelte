<script lang="ts">
  import { cueToggle, silenceSound, unlockSound } from "$lib/audio/v12-sound"
  import { v12Effects } from "$lib/state/v12-effects.svelte"

  let {
    onReplay,
    replayDisabled = false,
  }: {
    onReplay: () => void
    replayDisabled?: boolean
  } = $props()

  function toggleFx(): void {
    if (v12Effects.fx) {
      v12Effects.setFx(false)
      silenceSound()
    } else {
      v12Effects.setFx(true)
      unlockSound(cueToggle)
    }
  }

  function toggleSound(): void {
    if (!v12Effects.fx) return
    if (v12Effects.sound) {
      v12Effects.setSound(false)
      silenceSound()
    } else {
      v12Effects.setSound(true)
      unlockSound(cueToggle)
    }
  }

  function triggerReplay(): void {
    if (!v12Effects.fx || replayDisabled) return
    unlockSound(cueToggle)
    onReplay()
  }
</script>

<div class="fx-bar" role="group" aria-label="Display, audio, and replay controls">
  <button
    type="button"
    class="scr-btn fx-btn"
    aria-pressed={v12Effects.fx}
    onclick={toggleFx}
    title="Toggle visual effects and interaction sounds"
  >
    Effects <b aria-hidden="true">{v12Effects.fx ? "On" : "Off"}</b>
  </button>
  <button
    type="button"
    class="scr-btn fx-btn"
    aria-pressed={v12Effects.crt}
    disabled={!v12Effects.fx}
    onclick={() => v12Effects.setCrt(!v12Effects.crt)}
    title={v12Effects.fx ? "Toggle CRT scanlines and glass vignette" : "Enable FX first to use CRT"}
  >
    CRT <b aria-hidden="true">{v12Effects.crt ? "On" : "Off"}</b>
  </button>
  <button
    type="button"
    class="scr-btn fx-btn"
    aria-pressed={v12Effects.sound}
    disabled={!v12Effects.fx}
    onclick={toggleSound}
    title={v12Effects.fx ? "Toggle synthesized interaction audio (session only)" : "Enable FX first to use sound"}
  >
    Sound <b aria-hidden="true">{v12Effects.sound ? "On" : "Off"}</b>
  </button>
  <button
    type="button"
    class="scr-btn fx-btn"
    disabled={!v12Effects.fx || replayDisabled}
    onclick={triggerReplay}
    title={v12Effects.fx ? "Replay intro prompt (R)" : "Enable FX first to replay intro"}
  >
    Replay intro
  </button>
</div>

<style>
  /* Segments share borders; the 1px overlap (and matching padding) keeps wrapped rows one block. */
  .fx-bar {
    display: inline-flex;
    flex-wrap: wrap;
    padding: 0 1px 1px 0;
  }

  .fx-btn {
    position: relative;
    min-height: 2rem;
    margin: 0 -1px -1px 0;
    padding: 0 0.6rem;
    font-size: 0.72rem;
    letter-spacing: 0.08em;
  }

  /* Pressed is a lasting inverse fill, so hover/focus on an off segment must not reuse it. */
  .fx-btn[aria-pressed="false"]:is(:hover, :focus-visible):not(:disabled) {
    background: var(--td-hover);
    color: var(--td-ink);
  }

  .fx-btn[aria-pressed="true"]:not(:disabled) {
    border-color: var(--td-accent);
    background: var(--td-accent);
    color: var(--td-ground);
  }

  .fx-btn:is([aria-pressed="true"], :hover, :focus-visible):not(:disabled) {
    z-index: 1;
  }

  :global(html.fx-off) .fx-btn {
    transition: none;
  }
</style>
