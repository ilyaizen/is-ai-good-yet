import Database from "better-sqlite3"
import { existsSync } from "node:fs"
import { isJsonObject, type JsonObject, type JsonValue } from "$lib/json"
import { getPipelineStoragePaths } from "$lib/server/pipeline-storage"

const { pipelineDbPath: DB_PATH } = getPipelineStoragePaths()
export const PIPELINE_DB_PATH = DB_PATH

let _db: Database.Database | null = null

export function getDb(): Database.Database {
  if (_db !== null) {
    return _db
  }

  // Check if database file exists before trying to open it
  if (!existsSync(DB_PATH)) {
    throw new Error(`Database file not found at ${DB_PATH}`)
  }

  _db = new Database(DB_PATH)
  return _db
}

export type UrlEntry = {
  id: number
  url: string
  hn_id: number | null
  hn_score: number | null
  hn_comments: number | null
  hn_title: string | null
  hn_timestamp: number | null
  hn_author: string | null
  status: string
  scraped_status: string | null
  filter_score: number | null
  opinion: string | null
  is_opinion: boolean | null
  sentiment_score: number | null
  content_category: string | null
  content_confidence: number | null
  classification_json: string | null
  content_filter_json: string | null
}

export function getPipelineTableData(): UrlEntry[] {
  try {
    const db = getDb()
    const stmt = db.prepare("SELECT * FROM urls ORDER BY hn_timestamp DESC")
    // SAFETY: same `SELECT *` over urls as getUrlByHnId(); rows carry every UrlEntry column.
    return stmt.all() as UrlEntry[]
  } catch {
    // Return empty array if database is not available (e.g., during build)
    return []
  }
}

export type PipelineStats = {
  totalUrls: number
  resolved: number
  scraped: number
  relevant: number
  analyzed: number
  failed: number
}

export function getPipelineStats(): PipelineStats {
  try {
    const db = getDb()
    const stmt = db.prepare(`
        SELECT
            COUNT(*) as total,
            SUM(CASE WHEN hn_id IS NOT NULL THEN 1 ELSE 0 END) as resolved,
            SUM(CASE WHEN scraped_status = 'success' THEN 1 ELSE 0 END) as scraped,
            SUM(CASE
                WHEN hn_score >= 20
                AND hn_comments >= 5
                AND scraped_status = 'success'
                AND content_category = 'AI_DISCOURSE'
                THEN 1 ELSE 0
            END) as relevant,
            SUM(CASE WHEN sentiment_score IS NOT NULL THEN 1 ELSE 0 END) as analyzed,
            SUM(CASE WHEN scraped_status = 'failed' THEN 1 ELSE 0 END) as failed
        FROM urls
    `)

    // SAFETY: an aggregate SELECT without GROUP BY always yields exactly one row; COUNT(*) is a
    // number, and each SUM is NULL on an empty table (hence the `|| 0` below).
    const result = stmt.get() as {
      total: number
      resolved: number | null
      scraped: number | null
      relevant: number | null
      analyzed: number | null
      failed: number | null
    }

    return {
      totalUrls: result.total || 0,
      resolved: result.resolved || 0,
      scraped: result.scraped || 0,
      relevant: result.relevant || 0,
      analyzed: result.analyzed || 0,
      failed: result.failed || 0,
    }
  } catch {
    // Return empty stats if database is not available (e.g., during build)
    return {
      totalUrls: 0,
      resolved: 0,
      scraped: 0,
      relevant: 0,
      analyzed: 0,
      failed: 0,
    }
  }
}

function getUrlByHnId(hnId: number): UrlEntry | undefined {
  const stmt = getDb().prepare("SELECT * FROM urls WHERE hn_id = ?")
  // SAFETY: `SELECT *` over urls returns every UrlEntry column (pipeline/src/store/db.py schema);
  // id/url are NOT NULL and status defaults to 'pending', the rest are typed nullable above.
  return stmt.get(hnId) as UrlEntry | undefined
}

export type SentimentAnalysis = {
  utility: "magic" | "tool" | "mixed" | "toil" | "hazard"
  trajectory: "optimistic" | "uncertain" | "pessimistic"
  topic: string // v4.0+ uses single 'topic' field, backward compatible with v3 'subtopic'
  summary: string
  quotes: string[]
  // Legacy fields (v3 schema) - for reference only, not displayed
  subtopic?: string
  primary_theme?: string
  secondary_theme?: string
}

export type UrlWithAnalysis = UrlEntry & {
  analysis: SentimentAnalysis | null
}

// Normalizes v3 analysis JSON (subtopic/primary_theme) to the v4 `topic` field; v4 passes through.
function normalizeAnalysis(raw: JsonObject): SentimentAnalysis {
  // SAFETY: classification_json is written only by pipeline/src/sentiment_analyzer.py (after
  // validate_response() enforces utility/trajectory/summary/quotes) and the legacy classifier.py.
  return {
    ...raw,
    topic: raw.topic || raw.subtopic || raw.primary_theme || "",
  } as SentimentAnalysis
}

export function getUrlWithAnalysis(hnId: number): UrlWithAnalysis | undefined {
  const entry = getUrlByHnId(hnId)
  if (!entry) return undefined

  let analysis: SentimentAnalysis | null = null
  if (entry.classification_json) {
    try {
      const raw: JsonValue = JSON.parse(entry.classification_json)
      analysis = isJsonObject(raw) ? normalizeAnalysis(raw) : null
    } catch {
      analysis = null
    }
  }

  return { ...entry, analysis }
}

// ============================================
// STATIC EXPORT RECORDS
// ============================================
// Computed by pipeline/src/export.py and read through $lib/static-data.

export type InfluentialArticle = {
  hn_id: number
  hn_title: string
  hn_score: number
  hn_comments: number
  hn_date: string
  hn_timestamp: number // Unix timestamp for sorting/formatting
  sentiment_score: number
  sentiment_label: "positive" | "negative" | "neutral"
  summary: string // From classification_json analysis
  influenceScore: number // Power law + decay: hn_score^0.85 × decay_factor
  content_category: string | null
  topic: string | null
  url: string
}

export type WeeklySnapshot = {
  week: string // "2025-W07" (ISO week)
  weekStart: string // "2025-02-10" (Monday of the week)
  verdictScore: number // 0-100
  verdict: "YES" | "NO" | "NOT_YET"
  articleCount: number // Articles in the rolling window
  rawSentiment: number // -2.0 to +2.0
  // Sentiment breakdown counts (for stacked area visualization)
  positiveCount: number
  neutralCount: number
  negativeCount: number
  // Contribution scores (sentiment × influence)
  positiveContribution: number
  negativeContribution: number
  neutralContribution: number
}
