import { isBoolean, isFiniteNumber, isJsonObject, isOneOf, type JsonField, type JsonValue } from "$lib/json"
import type { V2Dimension } from "$lib/types/v2"

const TIME_WINDOWS = ["24h", "7d", "30d", "90d", "12m", "all"] as const
const DENSITIES = ["compact", "comfortable", "expanded"] as const
const SORTS = ["newest", "influence", "divergence", "polarization"] as const

export type V2TimeWindow = (typeof TIME_WINDOWS)[number]
export type V2Density = (typeof DENSITIES)[number]
export type V2Sort = (typeof SORTS)[number]

// A type alias (not an interface) so V2Settings stays assignable to JsonValue: the GUI re-runs
// parseV2Settings on its own model to re-clamp slider values.
export type V2Settings = {
  version: 1
  dimensions: Record<V2Dimension, boolean>
  timeWindow: V2TimeWindow
  conflictsOnly: boolean
  density: V2Density
  sort: V2Sort
  previewImages: boolean
  scanlineOpacity: number
  vignetteStrength: number
  grainOpacity: number
  ambientMotion: boolean
}

export const V2_SETTINGS_KEY = "is-ai-good-yet:v2:settings:1"

const DEFAULTS: V2Settings = {
  version: 1,
  dimensions: { capability: true, trajectory: true, impact: true },
  timeWindow: "7d",
  conflictsOnly: false,
  density: "comfortable",
  sort: "newest",
  previewImages: true,
  scanlineOpacity: 0.055,
  vignetteStrength: 0.16,
  grainOpacity: 0.025,
  ambientMotion: true,
}

const clamp = (value: JsonField, min: number, max: number, fallback: number): number =>
  isFiniteNumber(value) ? Math.min(max, Math.max(min, value)) : fallback

const flag = (value: JsonField, fallback: boolean): boolean => (isBoolean(value) ? value : fallback)

export function defaultV2Settings(): V2Settings {
  return structuredClone(DEFAULTS)
}

/** Decode persisted settings (localStorage JSON or the GUI model); unknown values fall back to defaults. */
export function parseV2Settings(value: JsonValue): V2Settings {
  if (!isJsonObject(value)) return defaultV2Settings()
  const dimensions = isJsonObject(value.dimensions) ? value.dimensions : {}
  return {
    version: 1,
    dimensions: {
      capability: flag(dimensions.capability, true),
      trajectory: flag(dimensions.trajectory, true),
      impact: flag(dimensions.impact, true),
    },
    timeWindow: isOneOf(TIME_WINDOWS, value.timeWindow) ? value.timeWindow : DEFAULTS.timeWindow,
    conflictsOnly: flag(value.conflictsOnly, false),
    density: isOneOf(DENSITIES, value.density) ? value.density : DEFAULTS.density,
    sort: isOneOf(SORTS, value.sort) ? value.sort : DEFAULTS.sort,
    previewImages: flag(value.previewImages, true),
    scanlineOpacity: clamp(value.scanlineOpacity, 0, 0.16, DEFAULTS.scanlineOpacity),
    vignetteStrength: clamp(value.vignetteStrength, 0, 0.3, DEFAULTS.vignetteStrength),
    grainOpacity: clamp(value.grainOpacity, 0, 0.1, DEFAULTS.grainOpacity),
    ambientMotion: flag(value.ambientMotion, true),
  }
}

export function applyV2VisualSettings(root: HTMLElement, settings: V2Settings): void {
  root.style.setProperty("--v2-scanline-opacity", `${settings.scanlineOpacity * 100}%`)
  root.style.setProperty("--v2-vignette-opacity", `${settings.vignetteStrength * 100}%`)
  root.style.setProperty("--v2-grain-opacity", String(settings.grainOpacity))
  root.dataset.motion = settings.ambientMotion ? "on" : "off"
  root.dataset.density = settings.density
}
