# Changelog

All notable changes to this project will be documented in this file.

This changelog was restored from the legacy/private project history and normalized into the public repo docs.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Historical scrubber: dragging the weekly chart now drives the hero verdict, score and tone (`Week of …`, with `Back to now` and `Esc`) and trims the story list to the 12-month window that produced that week's score. The hero score uses `@number-flow/svelte`.
- Restore the Convex unique visitor count in the Phosphor footer and the landing page’s More Info section with a summary, source quotes, and expandable sentiment themes, separate from Methodology.
- Promote **Phosphor Scope** (`phosphor-scope.svelte`, `phosphor-data.ts`, `phosphor-fx-bar.svelte`, `phosphor-story-dialog.svelte`) to the production `/` landing page using real V1 static exports (`verdict.json`, `weekly.json`, `articles.json`), dominant weekly rolling history with visible `45`/`55` thresholds, `NOT YET` band, a continuous trace joining adjacent recorded snapshots (no visual gaps over missing weeks), and week inspection directly on the chart (pointer scrub plus a keyboard-accessible ARIA slider), newest-first Hacker News evidence stream with `YYYY-MM-DD` dates and band-consistent sentiment scores (`+1.5` / `±0.2` / `−1.5`), story inspect dialog (`/api/article-details/:id`), and collapsed Methodology details.
- Semantic sentiment color coding across Phosphor Scope, token-defined only (`src/styles/tokens.css`): positive stays phosphor green, medium/neutral (`NOT YET`, `~ neu`, `45–55` band) moves to an amber cast of the warning palette, and negative (`NO`, `− neg`, `<45`) to a chroma-trimmed destructive red — applied to the current verdict accent/glow, weekly readout, chart threshold dashes + zone tags + `NOT YET` band, story sentiment badges, and inspect-dialog sentiment, in both dark and light themes.
- Verdict intro veil (`verdict-veil.svelte` with the `veil-signal.ts` canvas field): a CRT power-on genesis sequence that resolves into the `> Is AI “Good” Yet?` prompt with article count and update line, `Enter` Answer / `Esc` Skip controls, and a storage-backed first-visit guard (`use-veil.svelte.ts`, pre-paint `v12-veil-pending`).
- Restore the V1 display verdict inside Phosphor Scope (`verdict-display.svelte`): `> Answer:` typewriter `YES.` verdict, sentence totals with `GOOD` / `NEUTRAL` / `BAD` labels, a 0–100 verdict gauge, plus an always-visible `Replay intro` action.

### Changed

- All-time weekly range now starts at 2023-05-01. Dragging the chart temporarily disables the CRT backdrop filter and glow traces to keep the scrub smooth.
- Refine the landing page’s terminal typography and copy and replace its CRT treatment. The effects, CRT, sound, and intro replay controls are always visible (no `?controls=1` gate), and gesture-activated sound starts off until the visitor opts in.
- Stream the intro’s explanation before enabling the answer, and shorten the veil controls to `answer`, `about`, and `skip`.
- Keep IBM Plex Mono selective on `/` for technical labels, controls, scores, and metadata while restoring Armata (`--font-sans`) as the default for headlines, summaries, and body copy across `phosphor-scope.svelte`, `phosphor-story-dialog.svelte`, `verdict-display.svelte`, and `verdict-veil.svelte`.
- Tighten V1.2 phosphor tokens (`src/styles/tokens.css`, `src/styles/v12.css`) and layout integration (`src/routes/+layout.svelte`, `src/lib/state/v12-effects.svelte.ts`) so `FX:ON/OFF`, live `prefers-reduced-motion`, and session-only `SOUND:ON/OFF` govern the entire `/` experience cleanly.
- Redesign the V1 landing page as a retro-computer terminal in the existing lime green: new intro, verdict and weekly console, story explorer, key themes, story dialog and effects bar, keeping lime for chrome and semantic amber/red tones for readings (darkened in light mode for WCAG AA).
- Raise landing-page contrast to WCAG AA (4.5:1 normal, 3:1 large) in both themes: darken the light phosphor accent (`--phosphor-bright` to `oklch(0.49 0.16 141.5)`), add `--td-*-ink` tone derivatives for small text on light paper, drop the `code` opacity in Methodology, and render the veil update line with `--td-muted`.
- Update `tests/test-analytics-script.ts` to match the canonical Rybbit `script.js?siteId=903a72fbf2be` URL introduced in `#40`.

### Removed

- Remove obsolete Telemetry Deck and dev-only preview components, styles, tokens, and sound cues (`deck-*`, `articles-table.svelte`, `history-preview.svelte`, `sentiment-overview-preview.svelte`, `terminal-dir-*`, `terminal-comparison-gallery.svelte`, `?variant=` preview routing, `CH-00`, `LINK NOMINAL`, `NEG FLUX`, countdowns, and Geiger audio).

- Vercel Speed Insights and its `@vercel/speed-insights` dependency — a leftover from the #37 analytics migration to self-hosted Rybbit; it injected `/_vercel/speed-insights/script.js` on every page.

### Fixed

- Keep the V1 verdict actions visible under forced-colors and increased-contrast modes, give desktop story rows accessible Points/Comments labels, and replace the survey-like verdict sentence and star rating with the points-weighted Hacker News positive share. Story scope now names the full archive vs. the rolling window, and the intro copy matches the measured window.
- Close the V1 story-details sidebar on an outside click without dismissing on a drag from inside. Close the V2 mobile navigation after choosing a section, clicking outside it, or pressing `Escape`; keep display control inside an accessible modal focus loop.
- The story detail dialog now traps focus, locks page scroll (including wheel over its header and backdrop), returns focus to the triggering row on `Escape`, and preserves the selected week. The story list sub-line reserves its height (`.ph-sub-sizer`), so selecting a week no longer shifts the list.
- Landing page top-article lists per sentiment never rendered: `topArticlesBySentiment` sliced every group to zero items (`details-section.svelte`). Each sentiment now shows its top 5 articles by influence, as the code comment intended.
- Count each Hacker News story once in the V1 article export, verdict, and history, while retaining all source URL rows and exporting metrics from the selected analysis.
- Load the self-hosted Rybbit tracker from its canonical `/api/script.js` endpoint so analytics no longer depends on the temporary legacy-path proxy route.
- Catch-up Phase 2 (`hn_resolver --update-recent`) silently replaced new-URL ingestion with a metadata refresh — an `elif` chain made the default "ingest new Histre links" path unreachable whenever the flag was set (which catch-up always sets). `--update-recent` is now additive: new URLs always ingest, recent-resolved URLs additionally refresh. This stranded 731 new Histre links on the 2026-10-05 run alone and left an 18-day hole (Sep 10–27) with zero ingested stories. Selection logic extracted into `select_urls_to_process()` with regression tests in `pipeline/tests/test_hn_resolver_modes.py`.
- Catch-up scrape phase structurally starved pre-September months: `get_urls_to_scrape` ordered a multi-thousand-row pending pool by `hn_id DESC`, so Mar–Aug never surfaced. Scrape selection now supports `--retry-window-days` (bound `--retry-failed` to a time window instead of pulling all ~10k failures), `--min-timestamp`, coverage gates (`--min-score`/`--min-comments` — below-gate items stay pending instead of burning scrape hours on rows the analyzers would park), and skips terminal failure categories (`archive_failed`/`empty_content` = paywalls/bot-walls) unless `--include-terminal-failures` is set. New flags are exposed in the `cli.ts` scraper custom-flags builder.
- `is_public_http_url` treated a transient DNS failure (`EAI_AGAIN`/`EAI_FAIL`) as "definitively unsafe", permanently burning window items as `unsafe_url` failures that scraped fine on retest. The check is now tri-state: transient resolver failures return "temporarily unverifiable" and map to a retryable `unsafe_url_transient` category instead of blacklisting the item.
- Prefilter "Failed to parse JSON" (reasoning-truncation) now gets one in-run retry at a 4× completion budget (1024 → 4096 tokens) instead of waiting for the next backfill round.
- Sentiment analyzer's max-tokens retry escalated the budget backwards (8192 → hardcoded 3072), guaranteeing a repeat truncation; it now doubles the current budget. Sentiment rejection verdicts (reason/confidence/timestamp) are persisted to `classification_json.sentiment_rejected` — rejections were previously console-only and unauditable (1,583 lifetime `AI_DISCOURSE → AI_OTHER` demotions had no DB-visible reason).

### Added

- Regression tests: `pipeline/tests/test_scraper_selection.py` (9 window/gate/terminal-category tests) and `pipeline/tests/test_transient_dns.py` (6 tri-state DNS tests).
- `/v2/admin` story ledger now surfaces HN story date, eligibility badge, and per-scope chips in the summary row; story titles link to the source URL. New "Expand all / Collapse all" control at the ledger header. Per-source metric strip (input/output/total tokens, inference duration) replaces the JSON-only surface for run metrics. Dimension sections render a confidence bar; the orchestration table gains a Duration column.
- `V2AdminStoryDetails` now carries `title`, `url`, `domain`, `hnScore`, `hnComments`, `hnTimestamp` so the expanded detail can render the same identity as the summary row without a round-trip.

### Changed

- Align every V2 version string at `v2.4.0`: `ANALYSIS_VERSION` `v2.3.0` → `v2.4.0`, `PARSER_VERSION` `v2.3.1` → `v2.4.0`, `ARTICLE_CONTRACT_VERSION` `article-v2.2.0` → `article-v2.4.0`, `COMMENT_CONTRACT_VERSION` `comment-v2.2.0` → `comment-v2.4.0`, `PREFILTER_CONTRACT_VERSION` `prefilter-v2.1.0` → `prefilter-v2.4.0`, `AGGREGATION_VERSION` `community-aggregation-v2.2.0` → `community-aggregation-v2.4.0`, `SELECTION_VERSION` `ranked-tree-v2.2.0` → `ranked-tree-v2.4.0`, prefilter `PROMPT_VERSION` `v2-prefilter-prompt-v2.1.0` → `v2-prefilter-prompt-v2.4.0`. Static file contracts (`verdict/stories/history/bot-feed/pipeline-status`) move from `*-v2.0.0` → `*-v2.4.0` in lockstep across `pipeline/src/export_v2.py`, `src/lib/types/v2.ts`, and `src/lib/server/v2-page-adapter.ts`. `MANIFEST_VERSION` (`v2-manifest-1`) and `GLOBAL_INFLUENCE_VERSION` (`hn-score-0.85_decay-24m_v1`) are unchanged — neither carries a `v2.X` token. **Heads-up:** the analysis/contract bumps invalidate prior DB rows matched by version; the next pipeline export cycle rebuilds them.
- De-duplicate three inline `contractVersion` literals in `pipeline/src/export_v2.py` that duplicated `FILE_CONTRACTS` entries — they now reference `FILE_CONTRACTS[...]` so future bumps touch one place, not four.
- Update `pipeline/tests/test_v2_prompt_voice.py::test_pinned_versions` to assert the v2.4.0 alignment across all version constants (previously pinned analysis at `v2.3.0` to prevent exactly this kind of bump).
- Rebuild the public `/v2` surface around a single honest verdict: the hero names the sample size and visibly weakens below a thin-sample floor (8 stories), each story card shows at most three diagnostics per dimension (combined score, one adequacy word, one tension flag) instead of ~15, and ESS/polarization/disagreement/ranking/visibility-diversity numbers are removed from the public card and folded behind admin only.
- Make the V2 page adapter strict and fail-closed: missing or wrongly-typed required export fields now throw and the route renders an explicit "generation unavailable" state instead of silently coercing broken data to zeroes or placeholder strings. Type-narrow the raw snake_case export shapes and stop inventing community rationales/summaries the pipeline never emitted.
- Hide the dimensional history section entirely when the data is stale (newest point older than 18 months) or has no addressed points, so fixture noise never plots as a trend.
- Rewrite the V2 article and comment sentiment prompts to a blunt, skeptical-analyst voice with signal words and decision-example tables, forbid hedging ("seems to", "possibly", "may suggest"), and tighten the article summary to a ≤40-word verdict. Bump analysis to `v2.3.0`, parser to `v2.3.1`, and both prompts to `v2.3.0`; update the normative `docs/v2-*-prompt.md` contracts in lockstep.
- Rewrite the V2 sentiment prompts to `article-prompt-v2.4.0` / `comment-prompt-v2.4.0`: expand the decision-example tables to deliberately fuzzy, sarcastic, mixed-signal, and out-of-distribution cases (medical, transport, education, environment, creative law) that exercise every `stance_basis` including the previously-absent `rejected_contextual_claim` and `none`, and add explicit score-boundary definitions. Strengthen the comment prompt with a negative-sarcasm tell (effusive praise glued to a struggle detail inverts negative) and route non-AI comments to all-`not_addressed` rather than reject. Analysis stays `v2.3.0` so prior runs keep serving; update the normative `docs/v2-*-prompt.md` contracts and the prompt-voice test in lockstep.
- Decouple `/v2/admin` from the V1 admin: stop embedding the V1 `AdminPage`, link to `/admin` instead, slim the per-story panel to a synthesized view (consolidated provenance line, no default raw-JSON dump), and define a V2-local logout action.
- Unify the `/v2/admin` page on the V2 design system: rewrite the methodology viewer and login in `--v2-*` tokens (mono display headings, V2 card idiom, phosphor accent, `--v2-amber`/`--v2-red` states) and delete the fragile `.v2-admin` V1-token bridge from `v2.css`, so the admin surface no longer mixes V1 and V2 styling.
- Demote the bot-feed section to a conditional render on `recordCount > 0` so an empty primary tier no longer leaves a broken-looking box.
- Trim the V2 display controls to what the simplified card consumes (dimensions, window, sort, conflicts-only, density, CRT); drop the score-threshold and confidence sliders.

### Removed

- Delete dead and duplicate V2 components (`v2-discussions`, `v2-footer-bar`, `v2-metrics`, `v2-sentiment-chart`, `v2-analysis-details`, the root `v2-verdict-hero` duplicate, `v2-verdict-veil`) and fold `community-diagnostics` into the story card's collapsed share view.
- Remove the `V2VerdictVeil` leak from the global `+layout.svelte` (it was wired but never triggered on `/v2`).

- Stop `/v2/admin` from 500-ing when the `better-sqlite3` native binding or pipeline database is unavailable: both V2 admin data loaders now catch the database open and return their existing "unavailable"/`null` states instead of throwing.
- Restore V1 `data/articles-text/*.txt` materialization: commit `e410767` made Parquet the canonical store and removed the only text-file writer, so catch-up runs after 2026-07-12 scraped into Parquet but never produced `.txt` files. Add `pipeline/src/materialize_text.py` (idempotent, missing-only by default) and wire it as catch-up Phase 3.6; backfill filled the 42-article gap (newest now `48963465.txt`).
- Remove the out-of-place `rounded-2xl` corners from the admin login button and warning box so the terminal theme stays sharp.

### Added

- Add great-circle arc pulses to the rotating V2 hero globe: faint routes between cities carry a single crisp pulse with a short comet trail. A new pure-geometry module (`globe-arcs.ts`) handles spherical-linear sampling and pair selection — 85% neighbor-weighted (1/chord²) plus 15% long-range, capped at `farMaxChord ≈ 1.2` (~74°) so far hops read as long-range rather than antipodal — and the renderer reuses the globe's orthographic projection. Ships with a `test:globe-arcs` invariant script (`vp run test:globe-arcs`).
- Add shared V2 derivation helpers (`src/lib/v2/derive.ts`) for the adequacy word, tension flag, direction, thin-sample floor, and history-visibility gate, so the hero, card, and admin render one consistent vocabulary.
- Add a V2 prompt-voice/anti-hedging test (`pipeline/tests/test_v2_prompt_voice.py`) asserting the blunt-analyst persona, signal words, decision examples, and the forbid-list.

### Changed

- Tighten the V2 prefilter to exclude promotional content entirely (Option B): product announcements, benchmark-result posts, demos, changelogs, and tutorials are now definitionally ineligible and never reach article or comment analysis. Add a `story_type` taxonomy to the prefilter contract and bump it to `prefilter-v2.1.0`, reconciling the prior drift between `docs/v2-prefilter-prompt.md` (which claimed v2.2.0) and the code (which was v2.0.0). Skip stories V1 already classified as `utility=noise`. Priority ordering stays `hn_score DESC` since the announcement bias is removed by the new exclusions.
- Expand V2 article summaries to 50 words and individual HN comment summaries to 30 words.
- Make compressed Parquet the canonical store for scraped article bodies and stop writing duplicate plain-text copies.
- Export analyzed articles independently of legacy `articles-text` files.
- Constrain V2 Groq responses with strict JSON schemas, normalize nullable relation metadata, retry transient prefilter generation failures, and cap comment refill at `2T` candidates per story to prevent runaway model-call loops.
- Replace fragmented SSRF private-address check with `ip.is_global` policy that covers CGNAT `100.64.0.0/10` and other non-global ranges.
- Wire `TextArticleStore` in `sentiment_v2` through configurable `paths.py` instead of a hardcoded default.
- Count community-analysis model attempts only after deterministic eligibility passes so cap-ineligible rows never consume API budget.
- Validate V2 generation SHA-256 hashes at build time in the page adapter and keep manifest hashes in sync during status-only exports.
- Keep the initial V2 admin response lightweight and load full per-story analysis properties only when a ledger row opens.
- Keep V2 admin rows and expanded dimensions version-consistent, deduplicate repeated URL records per HN story, and reject incompatible legacy V2 schemas before querying them.

### Added

- Add command-specific production preflight diagnostics and block pipeline commands with missing imports, browsers, storage, or API keys.
- Add a V2 operations dashboard with persisted prefilter, analysis, dimension, token, model, version, hash, and orchestration telemetry.
- Add a bounded `curl_cffi` article fetch path and optional authenticated residential rendered-HTML service before archive fallback.
- Implement the public V2 broadcast-terminal dashboard with typed static contracts, bot-feed and HN evidence cards, source-tension diagnostics, dimensional history, persisted `lil-gui` controls, reduced-motion canvas effects, and explicit unavailable states.
- Add the isolated broad-scope V2 prefilter, immutable global-influence version, orchestration records, cron-safe locking, public pipeline telemetry, manifest hashing, and atomic generation publication with rollback.
- Vendor the Natural Earth 110m land asset for the dotted canvas globe.
- Add a live v2 admin methodology ledger with the exact versioned article and comment prompts.
- Add manual v2 comment-collection and analysis controls backed by the existing server pipeline runner.
- Add an isolated v2 two-tier sentiment pipeline for broader AI capability, trajectory, and societal-impact analysis.
- Add strict versioned article and per-comment prompt contracts with explicit missing-dimension handling.
- Add deterministic adaptive Hacker News ranked-tree sampling with isolated context-aware comment annotation.
- Add visibility-weighted and diversity-balanced community estimates, disagreement/polarization diagnostics, and broad-capture v2 prompt contracts without commenter-karma influence.
- Add normalized v2 analysis storage with prompt/input hashes and confidence-aware source aggregation.
- Add separate v2 static exports so existing sentiment data and frontend consumers remain backward compatible.

- **Phase 1.5 (Algolia Discovery)**: New pipeline phase to directly query HN Algolia API for high-signal AI stories.
- **Token Streaming**: Implemented token-by-token text streaming effects for verdict animations.
- **Replay Functionality**: Added replay button for verdict veil with reset mechanism.
- **AnimatedButton**: Created reusable `AnimatedButton` component and global loader.
- **Theme Export**: Added theme export functionality to pipeline.
- **LLM Metrics**: Added metrics display (tokens/sec) to article details sheet.
- Premium UI animations with consistent `cubic-bezier(0, 0.7, 0.1, 1)` easing across all components.
- Star ratings and mini history chart integrated into verdict display.
- Glow pulse animation on verdict answer text.
- Fade effects for historical data in timeline chart.
- **Dual Homepage**: Split frontpage into v1 (plain native scroll) and v2 (Lenis + Threlte 3D background) variants.
- **Lenis Smooth Scroll**: Integrated Lenis for smooth scroll with RAF loop and `scrollDelta` store.
- **Low-Poly 3D Background**: Threlte-based animated low-poly graph scene on homepage v2.
- **CRT Scanline Overlay**: Pixel-accurate scrolling CRT scanlines overlay component.
- **Glass Effect**: Theme-aware glass effect (backdrop-blur + opacity) on header, footer, and card backgrounds.
- **Custom Scrollbar**: Smooth-scroll-integrated custom scrollbar with drag and absolute position tracking.
- **Admin Pipeline Control**: Durable `/admin` page merging pipeline control and content table.
- **Pipeline Log Tail Viewer**: Real-time log tail viewer in admin UI.
- **Pipeline DB Bootstrap Recovery**: Recovery script for pipeline database bootstrap failures.
- **Anchor Smooth Scroll**: `scrollToId` / `handleAnchorClick` helpers for in-page anchor navigation.
- **CLI Automation Scripts**: Command-line interface and automation scripts for pipeline operations.
- **Pipeline Merged to Public Repo**: Pipeline code merged from private repo into public monorepo.
- **Coolify Deploy Support**: `@sveltejs/adapter-node` wired for Coolify/Nixpacks runtime; Node version pinned.
- **Drive Sync**: Docs and metadata synced into Google Drive mount.

### Changed

- **Docs Consolidation**: Rebuilt `AGENTS.md` as a single source of truth — stripped an obsolete Tauri/habit-tracker template (bun commands, `src-tauri/`, habits/calendars stores, `develop/0.1.0` branches) and fixed literal `TODO`s. Consolidated `docs_internal/` from 11 files (176K) into 4 focused docs (`README.md`, `ARCHITECTURE.md`, `GUIDE.md`, `TROUBLESHOOTING.md`) plus an `archive/` for completed history (`tasks.md`, `progress.md`, `plan.md`). Fixed all stale references: Bun→bun, nested `is-ai-good-yet/src/`→`src/`, dead `agents/` and `docs/*_prompt.md` paths, `vercel.json`/Vercel→Coolify/nixpacks, `/pipeline-admin`→`/admin`, old monorepo layout→flat.

- **Groq Migration**: Migrated summary summarizer and theme synthesis from Anthropic Claude to Groq (`openai/gpt-oss-20b`).
- **Frontend Refactor**: Removed direct Groq API integration/types from frontend core; switched to generic analysis fields.
- **UI Refinements**: Refined focus handling, accessibility (semantic section), and scroll behavior.
- **Landing Page**: cleanup of old components and renaming of composables.
- Redesigned verdict display with terminal-style container.
- Updated green accent colors with refined OKLCH values.
- Refactored header component to `app-header.svelte`.
- Improved chart interactions with fade zones for older data.
- **Scroll Architecture**: Replaced `scrollBus` pub/sub with direct `scrollDelta` Svelte store.
- **BackgroundEffects Removed**: Replaced `BackgroundEffects` component with pixel-accurate scanlines overlay.
- **Article Title Links**: Article title links now open detail sheet instead of navigating to details page.
- **SceneBackground Theme**: Wired `mode-watcher` dark/light theme into `SceneBackground` prop.
- **Admin Theme**: Admin pages made fully light-theme compatible with terminal-style chrome.
- **v1 Frontpage Restored**: v1 (native scroll, fullveil, working header) reinstated as default homepage.

### Fixed

- Keep pipeline logs full-width and preserve long lines with horizontal scrolling instead of wrapping them.
- Normalize overlong V2 article evidence quotes and summaries after strict generation so Groq boundary overages do not discard otherwise valid analyses.
- Publish V2 export files atomically with the manifest last instead of renaming an image-layer directory, which fails with `EXDEV` on production OverlayFS.
- Let the isolated V2 pipeline read reconciled article-text files when a scraped article is not yet present in Parquet, and process duplicate `hn_id` rows only once.
- Launch the installed Nix Chromium wrapper for scraping and make preflight perform a real browser launch, replacing the broken duplicate Playwright Chromium download.
- Resolve the production pipeline source from the real runtime filesystem instead of the bundled `/app/build` path, and add an article-text reconciliation command for registering orphan files without replacing canonical duplicate-URL rows.
- Restore `libstdc++.so.6` availability for Playwright/greenlet in Nixpacks and declare Newspaper's modern `lxml-html-clean` dependency.
- Keep V1 catch-up and analysis commands out of `/v2/admin`, expose the isolated V2 prefilter/orchestrator/export, and align Node/Python storage paths.
- Restore intentional phosphor city highlights on the V2 globe and remove the unintended whole-landmass flicker.
- Fix unreadable black age values in the admin content table and expand table search to titles and authors.
- Scroll inversion and verdict veil placement outside smooth-scroll container.
- SSR guard for `pointTexture` in 3D background scene.
- Light-theme node colors and info card values in admin views.
- Glass effect: opacity-only mode, correct `backdrop-filter` selector, dark/light theme colors.
- Scrollbar drag, thumb positioning, and scroll overshoot.
- Footer placement on all pages.
- CRT horizontal lines, `backdrop-blur` on terminal panels, header reactivity.
- Anchor links using smooth scroll on frontpage.
- Pipeline DB and admin views after Coolify deploy changes.

### Performance

- Reduced CPU usage in scene background component.

## [0.1.2] - 2026-01-18

### Added

- Version bump prompt after export and catch-up operations in CLI
- Export timestamp utility for tracking data updates (`exportedAt` field)
- Interactive version selection (patch/minor/major) in CLI workflow

### Changed

- Updated default output path from `frontend` to `is-ai-good-yet`
- Export phase (Phase 7) now runs as part of catch-up pipeline
- Renamed CSS classes from `.veil*` to `.verdict-veil*` namespace
- Documentation updated to reflect phases 2-7 pipeline structure

### Removed

- Legacy `veil.svelte` and `top-articles-table.svelte` components
- `--no-headful-switch` flag from scraper arguments

## [0.1.1] - 2026-01-17

### Added

- Static data export module (`export.py`) generating JSON for Vercel deployment
- `static-data.ts` for reading exported JSON data in frontend
- Weekly snapshots with 6-month rolling window for historical trends
- Article author and truncated excerpt (500 chars) in export data
- Phase 7: Export to Frontend in CLI menu

### Changed

- Simplified veil animation from word-by-word to line-by-line reveal
- Reorganized articles table with new column ordering and URL sorting
- Removed time window filtering to display all analyzed articles
- Updated all page server routes to use static data sources

### Fixed

- Dev server usage guidelines added to documentation

## [0.1.0] - 2026-01-16

### Added

- Incremental cleaning mode (`--new-only` flag) for article text processing
- Timestamp tracking for last clean time (`last_clean_timestamp.json`)
- Terminal-style typing animation for veil component
- Live article count and last update time display
- Interactive CLI selection between new-only and clean-all modes

### Changed

- Renamed "Recent Influential Articles" to "Top Articles" throughout codebase
- `clean_articles.py` now defaults to incremental mode in catch-up

### Breaking Changes

- `clean_articles.py` defaults to incremental mode; use `--clean-all` for full cleaning

## [0.0.9] - 2026-01-15

### Added

- `--update-recent` flag to HN resolver for refreshing metadata (default 30 days)
- Neutral articles now included in verdict calculations via `NEUTRAL_MULTIPLIER`
- Time-decay color indicators (green→yellow→red) in content table
- Article details sheet with `vaul-svelte` drawer component
- `fix_hn_id.py` utility for correcting HN ID mismatches
- IsMobile utility class for responsive components

### Changed

- Improved styling in content-table and recent-articles-table components
- Updated dependencies: `better-sqlite3` v12.6.0, `bits-ui` v2.15.4

## [0.0.8] - 2026-01-13

### Added

- V4.0 Schema with backward compatibility for v3 articles
- Catch-Up Pipeline (`catch_up.py`) running phases 2-6 in sequence
- Normalization helper (`normalizeAnalysis()`) for schema migration
- Diagnostic scripts for schema verification

### Changed

- Sentiment analysis schema simplified: single `topic` field replaces `subtopic/primary_theme/secondary_theme`
- Utility scale reduced from 7 to 5 tiers (magic/tool/mixed/toil/hazard)
- Sentiment weighting changed from trajectory-biased (40/60) to equal (50/50)
- Groq model upgraded from `llama-3.1-8b-instant` to `openai/gpt-oss-20b`
- WHERE clauses updated to handle both v3 and v4 schema articles

### Fixed

- 340 old-schema articles (33% of total) now included in verdict calculations
- Business topic exclusion works for both schema versions

### Breaking Changes

- `classification_json` schema changed from v3 to v4 format

## [0.0.7] - 2026-01-12

### Added

- Speed metrics tracking in Groq API calls (inference time, tokens/sec)
- `groq_metrics_json` database column for performance data
- Retry logic with exponential backoff for JSON validation failures
- Tabbed interface (analysis, prompts, content, speed) on details page

### Changed

- Switched from streaming to JSON response format for Groq API
- Expanded sentiment scale from ±0.8 to ±1.0
- Increased summary word limit from 15 to 25 words
- Redesigned frontend details page with terminal-style aesthetic

### Breaking Changes

- Renamed content_category value from 'OPINION_CODING' to 'AI_DISCOURSE'
- Sentiment score range expanded from [-0.8, 0.8] to [-1.0, 1.0]

## [0.0.6] - 2026-01-10

### Added

- Groq API integration replacing Mistral/Anthropic APIs
- Streaming support for real-time LLM output
- `informational` and `speculative` utility values for broader AI content
- Historical verdict snapshots (`getHistoricalVerdictSnapshots()`)
- Permanent record score (`getPermanentRecordScore()`)

### Changed

- Migrated to 3-category system (AI_DISCOURSE, AI_NEWS, NOISE)
- Redesigned homepage as minimal verdict site
- Replaced hero, methodology, topics, timeline, verdict sections with new landing components
- Adjusted sentiment range to -0.8 to +0.8

### Removed

- `/verdict` route (consolidated to homepage)
- Legacy hero, methodology, topics, timeline, verdict components

### Breaking Changes

- Content categories renamed (OPINION_CODING→AI_DISCOURSE, NEWS_CODING→AI_NEWS)

## [0.0.5] - 2026-01-08

### Added

- 4-category content classification system (AI_DISCOURSE, AI_NEWS, AI_OTHER, NOISE)
- Content-based prefiltering using actual article content (not just titles)
- Category filter dropdown and badges in content table
- `--min-score`, `--min-comments`, `--all-domains` CLI flags
- `--stats` mode for classification statistics

### Changed

- Prefilter renamed from `prefilter.py` to `prefilter_content.py`
- Head+tail truncation (60% opening + 40% closing) with `[… middle section omitted …]` separator

### Breaking Changes

- Phase 3 prefilter uses new column schema and classification output format

## [0.0.4] - 2026-01-06

### Added

- Sentiment analyzer using Anthropic Claude Haiku 4.5 API
- 2-dimension analysis: utility (positive/mixed/negative) + trajectory (optimistic/uncertain/pessimistic)
- Score derivation formula: `score = (utility * 0.6) + (trajectory * 0.4)`
- Subtopic, primary/secondary themes, summary, key quotes extraction
- Phase 5: Theme Summarization with sentiment grouping
- Dynamic topics section on homepage with sentiment icons

### Changed

- Verdict scoring from linear to "Forgetful Critic" logarithmic weighting
- Time decay window extended from 9 to 18 months
- Sentiment formula weights adjusted from 0.7/0.3 to 0.6/0.4

## [0.0.3] - 2026-01-04

### Added

- Unified scraper with automatic fallback chain
- Multi-tier archive fallback (Wayback → Google Cache → Archive.is Playwright → Selenium)
- Interactive archive session with CAPTCHA solving capability
- Session persistence for archive.is cookies
- Randomized URL selection to avoid detection patterns
- Human-like timing patterns and mouse movements

### Changed

- Replaced Camoufox with vanilla Playwright + playwright-stealth
- Simplified failover from legacy scraper modules

### Removed

- Legacy `archive_interactive.py` and `unified_scraper.py` modules
- Wayback/Google fallbacks initially, then restored multi-tier

## [0.0.2] - 2026-01-02

### Added

- Ground truth text storage in `articles-text/*.txt` files
- `rebuild_parquet.py` tool for syncing parquet from text files
- Article text data cleaning script (`clean_articles.py`)
- Uptake system for synchronizing database with cleaned files
- Consistency verification (`check_consistency.py`) with phantom/orphan detection

### Changed

- Text store format simplified to Title + URL only (removed Author/Date)
- Backup strategy with automatic `articles-text-backup/` creation

## [0.0.1] - 2025-12-28

### Added

- Initial project structure with Python pipeline and SvelteKit frontend
- Histre backfill system scraping 340+ pages
- HN Resolver querying Algolia API for metadata
- SQLite database schema for URL tracking
- Basic Playwright scraper with stealth patches
- Interactive CLI menu (`cli.ts`) for pipeline operations
- Rich progress bars and verbose mode in CLI tools

---

## Legend

- **Added**: New features
- **Changed**: Changes in existing functionality
- **Deprecated**: Soon-to-be removed features
- **Removed**: Removed features
- **Fixed**: Bug fixes
- **Security**: Vulnerability fixes
- **Breaking Changes**: Changes requiring migration

[Unreleased]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.1.2...HEAD
[0.1.2]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.9...v0.1.0
[0.0.9]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.8...v0.0.9
[0.0.8]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.7...v0.0.8
[0.0.7]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.6...v0.0.7
[0.0.6]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.5...v0.0.6
[0.0.5]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.4...v0.0.5
[0.0.4]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.3...v0.0.4
[0.0.3]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.2...v0.0.3
[0.0.2]: https://github.com/ilyaizen/is-ai-good-yet/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/ilyaizen/is-ai-good-yet/releases/tag/v0.0.1
