import { createHash } from "node:crypto"
// Relative import: tests load this module through tsx, which does not resolve `$lib`.
import { isFiniteNumber, isJsonObject, isString, type JsonValue } from "../json"

export interface ManifestFile {
  contractVersion: string
  recordCount: number
  sha256: string
}

/** Decode `manifest.files`; null when any entry is malformed so callers fail closed. */
export function parseManifestFiles(manifest: JsonValue): Map<string, ManifestFile> | null {
  if (!isJsonObject(manifest) || !isJsonObject(manifest.files)) return null
  const files = new Map<string, ManifestFile>()
  for (const [filename, entry] of Object.entries(manifest.files)) {
    if (
      !isJsonObject(entry) ||
      !isString(entry.contractVersion) ||
      !isFiniteNumber(entry.recordCount) ||
      !isString(entry.sha256)
    ) {
      return null
    }
    files.set(filename, { contractVersion: entry.contractVersion, recordCount: entry.recordCount, sha256: entry.sha256 })
  }
  return files
}

export function validateManifestHashes(
  files: ReadonlyMap<string, Pick<ManifestFile, "sha256">>,
  payloads: ReadonlyMap<string, string>
): boolean {
  return [...files].every(([filename, entry]) => {
    const payload = payloads.get(filename)
    return payload !== undefined && entry.sha256 === createHash("sha256").update(payload).digest("hex")
  })
}
