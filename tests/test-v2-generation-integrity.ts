import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import type { JsonValue } from "../src/lib/json"
import { parseManifestFiles, validateManifestHashes } from "../src/lib/server/v2-generation-integrity"

const dataDirectory = fileURLToPath(new URL("../src/lib/data/v2/", import.meta.url))
const manifest: JsonValue = JSON.parse(readFileSync(`${dataDirectory}/manifest.json`, "utf8"))
const files = parseManifestFiles(manifest)
assert.ok(files, "manifest.files must decode")
const payloads = new Map([...files.keys()].map((filename) => [filename, readFileSync(`${dataDirectory}/${filename}`, "utf8")]))

assert.equal(validateManifestHashes(files, payloads), true)
const verdictPayload = payloads.get("verdict.json")
assert.ok(verdictPayload !== undefined, "manifest must list verdict.json")
assert.equal(validateManifestHashes(files, new Map([...payloads, ["verdict.json", verdictPayload.trimEnd()]])), false)

console.log("V2 generation manifest hashes match the checked-in file bytes.")
