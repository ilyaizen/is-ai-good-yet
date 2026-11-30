import botFeedJson from "$lib/data/v2/bot-feed.json"
import botFeedRaw from "$lib/data/v2/bot-feed.json?raw"
import historyJson from "$lib/data/v2/history.json"
import historyRaw from "$lib/data/v2/history.json?raw"
import manifestJson from "$lib/data/v2/manifest.json"
import pipelineJson from "$lib/data/v2/pipeline-status.json"
import pipelineRaw from "$lib/data/v2/pipeline-status.json?raw"
import storiesJson from "$lib/data/v2/stories.json"
import storiesRaw from "$lib/data/v2/stories.json?raw"
import verdictJson from "$lib/data/v2/verdict.json"
import verdictRaw from "$lib/data/v2/verdict.json?raw"
import {
  isFiniteNumber,
  isJsonArray,
  isJsonObject,
  isNonEmptyString,
  isString,
  type JsonField,
  type JsonObject,
  type JsonValue,
} from "$lib/json"
import { parseManifestFiles, validateManifestHashes } from "$lib/server/v2-generation-integrity"
import type {
  BotFeedItem,
  V2Applicability,
  V2CombinedDimension,
  V2CommunityAnalysis,
  V2CommunityDimension,
  V2Dimension,
  V2Evidence,
  V2HistoryPoint,
  V2PageData,
  V2PipelineStatus,
  V2StoryCard,
  V2Verdict,
} from "$lib/types/v2"
import { V2_DIMENSIONS, V2_SCOPES } from "$lib/types/v2"

/**
 * Strict, fail-closed V2 adapter.
 *
 * The pipeline exports a mixed snake_case/camelCase JSON. Rather than silently
 * coercing missing fields to `0` / placeholder strings (the pattern this rewrite
 * exists to kill), every required field is type-checked; a missing or wrongly
 * typed field throws and the route serves the explicit "generation unavailable"
 * state. Null is only ever returned where the V2 contract itself permits null
 * (not_addressed scores, empty-aggregate diagnostics, missing community).
 */

// ---- strict field guards: throw on absence instead of inventing a value ----

class V2ContractError extends Error {}

const COMBINED_SOURCES = ["article", "community"] as const

function req<T extends JsonField>(field: string, value: JsonField, guard: (value: JsonField) => value is T): T {
  if (!guard(value)) throw new V2ContractError(`V2 export field missing or invalid: ${field}`)
  return value
}

function reqObject(field: string, value: JsonField): JsonObject {
  return req(field, value, isJsonObject)
}

function reqArray(field: string, value: JsonField): JsonValue[] {
  return req(field, value, isJsonArray)
}

function reqFinite(field: string, value: JsonField): number {
  return req(field, value, isFiniteNumber)
}

function reqNonEmpty(field: string, value: JsonField): string {
  return req(field, value, isNonEmptyString)
}

function isMember<T extends string>(allowed: readonly T[], value: JsonField): value is T {
  return allowed.some((member) => member === value)
}

/** Every element must be one of `allowed`; an unknown label is a contract break, not a value to drop. */
function reqMembers<T extends string>(field: string, value: JsonField, allowed: readonly T[]): T[] {
  return reqArray(field, value).map((item, index) => {
    if (!isMember(allowed, item)) throw new V2ContractError(`${field}[${index}]: unexpected value`)
    return item
  })
}

/** Builds a dimension-keyed record without asserting over `Object.fromEntries`; inferred as Record<V2Dimension, T>. */
function byDimension<T>(build: (name: V2Dimension) => T) {
  return { capability: build("capability"), trajectory: build("trajectory"), impact: build("impact") }
}

/** Score is null iff not_addressed; otherwise an integer in -2..2. */
function mapScore(applicability: V2Applicability, raw: JsonField, field: string): number | null {
  if (applicability === "not_addressed") {
    if (raw !== null) throw new V2ContractError(`${field}: not_addressed requires score null`)
    return null
  }
  if (!isFiniteNumber(raw) || !Number.isInteger(raw) || raw < -2 || raw > 2) {
    throw new V2ContractError(`${field}: addressed score must be an integer -2..2`)
  }
  return raw
}

/** Continuous aggregate score (community mean): null iff not_addressed, else finite. */
function mapContinuousScore(applicability: V2Applicability, raw: JsonField, field: string): number | null {
  if (applicability === "not_addressed") {
    if (raw !== null) throw new V2ContractError(`${field}: not_addressed requires score null`)
    return null
  }
  if (!isFiniteNumber(raw)) throw new V2ContractError(`${field}: addressed score must be a finite number`)
  return raw
}

function mapApplicability(raw: JsonField, field: string): V2Applicability {
  if (raw !== "explicit" && raw !== "implicit" && raw !== "not_addressed") {
    throw new V2ContractError(`${field}: invalid applicability`)
  }
  return raw
}

/** Null where the contract allows null (empty-aggregate diagnostics); finite otherwise. */
function mapOptionalNumber(raw: JsonField, field: string): number | null {
  if (raw === null) return null
  if (!isFiniteNumber(raw)) throw new V2ContractError(`${field}: expected number or null`)
  return raw
}

function domain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return "unknown"
  }
}

function mapArticle(raw: JsonField, field: string): V2StoryCard["article"] {
  if (!raw) throw new V2ContractError(`${field}: article analysis missing`)
  const article = reqObject(field, raw)
  const result = reqObject(`${field}.result`, article.result)
  const dims = reqObject(`${field}.result.dimensions`, result.dimensions)
  const evidence = reqArray(`${field}.result.evidence`, result.evidence)
  return {
    dimensions: byDimension((name) => {
      const value = reqObject(`${field}.dimensions.${name}`, dims[name])
      const applicability = mapApplicability(value.applicability, `${field}.dimensions.${name}.applicability`)
      return {
        applicability,
        score: mapScore(applicability, value.score, `${field}.dimensions.${name}.score`),
        confidence: reqFinite(`${field}.dimensions.${name}.confidence`, value.confidence),
        rationale: reqNonEmpty(`${field}.dimensions.${name}.rationale`, value.rationale),
      }
    }),
    summary: reqNonEmpty(`${field}.result.summary`, result.summary),
    evidence: evidence.map((entry, index) => {
      const item = reqObject(`${field}.evidence[${index}]`, entry)
      return {
        id: reqNonEmpty(`${field}.evidence[${index}].id`, item.id),
        quote: reqNonEmpty(`${field}.evidence[${index}].quote`, item.quote),
        attribution: mapAttribution(item.attribution, `${field}.evidence[${index}].attribution`),
        supports: reqMembers(`${field}.evidence[${index}].supports`, item.supports, V2_DIMENSIONS),
      }
    }),
  }
}

function mapAttribution(raw: JsonField, field: string): V2Evidence["attribution"] {
  if (raw !== "author" && raw !== "reported_finding" && raw !== "quoted_source" && raw !== "headline") {
    throw new V2ContractError(`${field}: invalid attribution`)
  }
  return raw
}

function mapCommunity(raw: JsonField, field: string): V2CommunityAnalysis | null {
  if (!raw) return null
  const community = reqObject(field, raw)
  const fallback: JsonObject = {
    dimensions: community.dimensions,
    summary: community.summary,
    accepted_comment_count: 0,
  }
  const result =
    community.result === undefined || community.result === null
      ? fallback
      : reqObject(`${field}.result`, community.result)
  const dims = reqObject(`${field}.dimensions`, result.dimensions)
  return {
    dimensions: byDimension((name): V2CommunityDimension => {
      const value = reqObject(`${field}.dimensions.${name}`, dims[name])
      const applicability = mapApplicability(value.applicability, `${field}.dimensions.${name}.applicability`)
      const dissent = value.dissent ? reqObject(`${field}.dimensions.${name}.dissent`, value.dissent) : null
      return {
        applicability,
        score: mapContinuousScore(applicability, value.score, `${field}.dimensions.${name}.score`),
        confidence: reqFinite(`${field}.dimensions.${name}.confidence`, value.confidence),
        visibilityWeightedScore: mapOptionalNumber(
          value.visibility_weighted_score,
          `${field}.dimensions.${name}.visibility_weighted_score`
        ),
        diversityBalancedScore: mapOptionalNumber(
          value.diversity_balanced_score,
          `${field}.dimensions.${name}.diversity_balanced_score`
        ),
        rankingSensitivity: mapOptionalNumber(
          value.ranking_sensitivity,
          `${field}.dimensions.${name}.ranking_sensitivity`
        ),
        positiveShare: reqFinite(`${field}.dimensions.${name}.positive_share`, value.positive_share),
        neutralShare: reqFinite(`${field}.dimensions.${name}.neutral_share`, value.neutral_share),
        negativeShare: reqFinite(`${field}.dimensions.${name}.negative_share`, value.negative_share),
        disagreement: mapOptionalNumber(value.disagreement, `${field}.dimensions.${name}.disagreement`),
        polarization: reqFinite(`${field}.dimensions.${name}.polarization`, value.polarization),
        effectiveSampleSize: reqFinite(
          `${field}.dimensions.${name}.effective_sample_size`,
          value.effective_sample_size
        ),
        applicableCommentCount: reqFinite(
          `${field}.dimensions.${name}.applicable_comment_count`,
          value.applicable_comment_count
        ),
        applicableAuthorCount: reqFinite(
          `${field}.dimensions.${name}.applicable_author_count`,
          value.applicable_author_count
        ),
        applicableBranchCount: reqFinite(
          `${field}.dimensions.${name}.applicable_branch_count`,
          value.applicable_branch_count
        ),
        dimensionCoverage: reqFinite(`${field}.dimensions.${name}.dimension_coverage`, value.dimension_coverage),
        clarity: reqFinite(`${field}.dimensions.${name}.clarity`, value.clarity),
        dissent: dissent
          ? {
              commentId: reqFinite(`${field}.dimensions.${name}.dissent.comment_id`, dissent.comment_id),
              summary: reqNonEmpty(`${field}.dimensions.${name}.dissent.summary`, dissent.summary),
              excerpt: isString(dissent.excerpt) ? dissent.excerpt : null,
              opposingInfluenceShare: reqFinite(
                `${field}.dimensions.${name}.dissent.opposing_influence_share`,
                dissent.opposing_influence_share
              ),
            }
          : null,
      }
    }),
    summary: result.summary ? reqNonEmpty(`${field}.summary`, result.summary) : undefined,
    analyzedCommentCount: reqFinite(`${field}.accepted_comment_count`, result.accepted_comment_count),
  }
}

function mapStory(raw: JsonValue, index: number): V2StoryCard {
  const field = `stories[${index}]`
  const story = reqObject(field, raw)
  const url = reqNonEmpty(`${field}.url`, story.url)
  const article = mapArticle(story.article, `${field}.article`)
  // mapArticle has already required both objects; re-reading them only recovers the scopes field.
  const articleResult = reqObject(`${field}.article.result`, reqObject(`${field}.article`, story.article).result)
  const combined = reqObject(`${field}.combined`, story.combined)
  const combinedDims = reqObject(`${field}.combined.dimensions`, combined.dimensions)
  const divergence = reqObject(`${field}.sourceDivergence`, story.sourceDivergence)
  return {
    hnId: reqFinite(`${field}.hn_id`, story.hn_id),
    title: reqNonEmpty(`${field}.hn_title`, story.hn_title),
    url,
    domain: domain(url),
    hnScore: reqFinite(`${field}.hn_score`, story.hn_score),
    hnComments: reqFinite(`${field}.hn_comments`, story.hn_comments),
    hnTimestamp: reqFinite(`${field}.hn_timestamp`, story.hn_timestamp),
    scopes: reqMembers(`${field}.article.result.scopes`, articleResult.scopes, V2_SCOPES),
    summary: article.summary,
    evidence: article.evidence,
    article,
    community: mapCommunity(story.community, `${field}.community`),
    combined: {
      dimensions: byDimension((name): V2CombinedDimension => {
        const value = reqObject(`${field}.combined.dimensions.${name}`, combinedDims[name])
        return {
          // Combined scores are weighted averages (not integer -2..2); null when no source is addressed.
          score: mapOptionalNumber(value.score, `${field}.combined.dimensions.${name}.score`),
          confidence: reqFinite(`${field}.combined.dimensions.${name}.confidence`, value.confidence),
          sources: reqMembers(`${field}.combined.dimensions.${name}.sources`, value.sources, COMBINED_SOURCES),
        }
      }),
      composite: combined.composite === null ? null : reqFinite(`${field}.combined.composite`, combined.composite),
      addressedDimensions: reqMembers(
        `${field}.combined.addressedDimensions`,
        combined.addressedDimensions,
        V2_DIMENSIONS
      ),
    },
    sourceDivergence: byDimension((name) =>
      mapOptionalNumber(divergence[name], `${field}.sourceDivergence.${name}`)
    ),
  }
}

function validateGeneration(): boolean {
  const files = parseManifestFiles(manifestJson)
  if (files === null) return false
  const expected = {
    "verdict.json": "verdict-v2.4.0",
    "stories.json": "stories-v2.4.0",
    "history.json": "history-v2.4.0",
    "bot-feed.json": "bot-feed-v2.4.0",
    "pipeline-status.json": "pipeline-status-v2.4.0",
  } satisfies Record<string, string>
  const rawPayloads = new Map([
    ["verdict.json", verdictRaw],
    ["stories.json", storiesRaw],
    ["history.json", historyRaw],
    ["bot-feed.json", botFeedRaw],
    ["pipeline-status.json", pipelineRaw],
  ])
  return (
    manifestJson.contractVersion === "v2-manifest-1" &&
    manifestJson.influenceVersion === verdictJson.influenceVersion &&
    Object.entries(expected).every(([filename, contract]) => files.get(filename)?.contractVersion === contract) &&
    validateManifestHashes(files, rawPayloads) &&
    files.get("stories.json")?.recordCount === storiesJson.length &&
    files.get("history.json")?.recordCount === historyJson.length &&
    files.get("bot-feed.json")?.recordCount === botFeedJson.length
  )
}

/** The prior verdict is intentionally withheld; nothing from a failed generation reaches the page. */
function unavailable(): V2PageData {
  return { available: false, generatedAt: "", verdict: null, botFeed: [], stories: [], history: [], pipeline: null }
}

export function loadV2PageData(): V2PageData {
  if (!validateGeneration()) return unavailable()
  try {
    const rawStories: JsonValue = storiesJson
    const stories = reqArray("stories", rawStories).map(mapStory)
    // SAFETY: validateGeneration() returned true above, which pins each of these files to its
    // v2.4.0 contractVersion and checks its sha256 against the manifest. export_v2.py writes the
    // V2Verdict / BotFeedItem / V2HistoryPoint / V2PipelineStatus records for exactly those
    // contracts (docs/v2-*.md), and stories are decoded field by field above.
    const verdict = verdictJson as V2Verdict
    // SAFETY: same manifest contract pin as `verdict` above (bot-feed-v2.4.0).
    const botFeed = botFeedJson as BotFeedItem[]
    // SAFETY: same manifest contract pin as `verdict` above (history-v2.4.0).
    const history = historyJson as V2HistoryPoint[]
    // SAFETY: same manifest contract pin as `verdict` above (pipeline-status-v2.4.0).
    const pipeline = pipelineJson as V2PipelineStatus
    const page = { generatedAt: verdict.generatedAt, verdict, botFeed, stories, history, pipeline }
    return verdict.composite !== null || stories.length > 0 || botFeed.length > 0
      ? { available: true, ...page }
      : { available: false, ...page }
  } catch (error) {
    // Fail closed: a broken V2 generation shows the unavailable state, never zeroes.
    if (error instanceof V2ContractError) {
      console.error(`[v2] refusing to render malformed generation: ${error.message}`)
    }
    return unavailable()
  }
}
