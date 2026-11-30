/**
 * Boundary type for parsed JSON (JSON.parse output, Vite JSON imports).
 *
 * Decoders take `JsonValue` instead of `unknown` and narrow it with the guards
 * below, so every typeof check in the codebase lives in one audited place.
 */
export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject

export interface JsonObject {
  [key: string]: JsonValue | undefined
}

/** `undefined` stands for a missing key, which is how optional fields arrive. */
export type JsonField = JsonValue | undefined

export function isJsonObject(value: JsonField): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function isJsonArray(value: JsonField): value is JsonValue[] {
  return Array.isArray(value)
}

export function isString(value: JsonField): value is string {
  return typeof value === "string"
}

export function isNonEmptyString(value: JsonField): value is string {
  return typeof value === "string" && value.trim().length > 0
}

export function isFiniteNumber(value: JsonField): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

export function isNumber(value: JsonField): value is number {
  return typeof value === "number"
}

export function isBoolean(value: JsonField): value is boolean {
  return typeof value === "boolean"
}

export function isOneOf<T extends string>(allowed: readonly T[], value: JsonField): value is T {
  return allowed.some((member) => member === value)
}
