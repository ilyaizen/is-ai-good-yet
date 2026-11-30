import { browser } from "$app/environment"

let active = $state(true)
let initialized = false

function readActive(): boolean {
  if (!browser) return true
  return document.visibilityState === "visible"
}

function ensureListeners() {
  if (initialized || !browser) return
  initialized = true

  const update = () => {
    active = readActive()
  }
  const pause = () => {
    active = false
  }

  update()
  document.addEventListener("visibilitychange", update)
  window.addEventListener("pageshow", update)
  window.addEventListener("pagehide", pause)
}

export const pageActivity = {
  get active() {
    ensureListeners()
    return active
  },
}
