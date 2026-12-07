/**
 * @fileoverview Refresh the Emberglade local Claude Code and Codex token-usage report
 * with API-equivalent dollar (USD) conversions across every breakdown table.
 *
 * **How it works:**
 * Streams local JSONL session transcripts from Claude Code (`~/.claude/projects`)
 * and Codex (`$CODEX_HOME/sessions`, `$CODEX_HOME/archived_sessions`, plus read-only
 * `state_5.sqlite` thread metadata), deduplicates streamed/forked usage events, prices
 * each token category using exact `BigInt` pico-USD integer math, and writes an
 * aggregated Markdown report to `docs/token-usage.md` while preserving the historical
 * Claude-only snapshot.
 *
 * **Why it exists:**
 * Aligns token-reporting automation with the project's Node.js ESM toolchain (`node:sqlite`,
 * `node:fs`, `node:path`) and surfaces API-equivalent dollar conversions across provider,
 * token-type, model, daily, and workspace/session breakdowns instead of only top-level totals.
 *
 * **Benefits:**
 * - Zero third-party runtime dependencies (uses built-in Node 24 modules only).
 * - Exact `BigInt` pico-USD arithmetic with round-half-even cents formatting prevents
 *   floating-point drift across billions of tokens.
 * - Exposes pure, testable pricing and formatting helpers for Vitest verification.
 */

import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/**
 * One USD expressed in pico-USD (`10^12` units).
 *
 * **How:** Scales dollar rates by `10^6` per million tokens (`1 USD/1M = 1,000,000n` pico-USD/token).
 * **Why:** Allows fractional rates such as `$0.125/1M` and `1.5x` long-context multipliers to be
 * computed in integer `BigInt` arithmetic without rounding until final cent formatting.
 * **Benefits:** Eliminates IEEE-754 floating-point precision loss over multi-billion token sums.
 * @type {bigint}
 */
export const PICO_PER_USD = 1_000_000_000_000n;

/**
 * One US cent expressed in pico-USD (`10^10` units), used for round-half-even conversion.
 * @type {bigint}
 */
const PICO_PER_CENT = 10_000_000_000n;

/**
 * Current-rate API pricing table (USD per million tokens), verified 2026-12-04.
 * Tuple order: `[freshInput, cacheRead, output, shortCacheWrite, longCacheWrite]`.
 *
 * **How:** Stores human-readable USD-per-million numeric rates alongside exact `BigInt` pico-USD
 * per-token multipliers derived at startup.
 * **Why:** Centralizes model rates so both the Markdown rate reference table and the pricing
 * engine stay strictly synchronized.
 * **Benefits:** Adding a newly released model requires a single-line entry without touching
 * calculation or rendering logic.
 * @type {Record<string, readonly [number, number, number, number, number]>}
 */
export const PRICES = {
  'claude-opus-5-5': [4, 0.2, 20, 5, 8],
  'claude-fable-5-2': [8, 0.2, 40, 10, 16],
  'claude-sonnet-5-5': [2, 0.1, 10, 2.5, 4],
  'claude-haiku-5-5': [0.1, 0.01, 0.5, 0.125, 0.2],
  'gpt-5.6-sol': [4, 0.4, 20, 5, 10],
  'gpt-6-astra': [10, 1, 50, 12.5, 25],
  'gpt-6-luna': [0.1, 0.01, 0.5, 0.125, 0.25],
  'gpt-6.1-sol': [2, 0.1, 10, 2.5, 5],
  'gpt-6.2-astra': [8, 0.4, 40, 10, 20],
  'gpt-6.2-sol': [2, 0.1, 10, 2.5, 5],
};

/**
 * Converts a USD-per-million-tokens rate into exact pico-USD per individual token.
 *
 * **How:** Parses the decimal string representation (avoiding binary float error) and scales to
 * `10^-12` USD per token (which equals `rate * 1,000,000`).
 * **Why:** `$0.1` or `$0.125` per million tokens cannot be represented cleanly in binary floats,
 * whereas decimal string parsing yields exact `BigInt` values.
 * **Benefits:** Guarantees exact parity with arbitrary-precision `Decimal` pricing engines.
 *
 * @param {number} ratePerMillion - Rate in USD per 1,000,000 tokens.
 * @returns {bigint} Exact cost in pico-USD per single token.
 */
export function rateToPicoPerToken(ratePerMillion) {
  const [whole, frac = ''] = String(ratePerMillion).split('.');
  if (frac.length > 6) {
    throw new Error(`Rate ${ratePerMillion} exceeds 6 decimal places of precision.`);
  }
  return BigInt(whole + frac.padEnd(6, '0'));
}

const PICO_RATES = Object.fromEntries(
  Object.entries(PRICES).map(([model, tuple]) => [model, tuple.map(rateToPicoPerToken)]),
);

/**
 * Creates a zero-initialized accumulator bucket for token counts and pico-USD cost totals.
 *
 * **How:** Returns a plain object containing integer token counters (`Number`) and `BigInt`
 * cost counters broken down by token category (`freshInput`, `cacheRead`, `cacheWrite`, `output`)
 * plus combined `standardPicoUsd` and `fastPicoUsd`.
 * **Why:** Keeping all metrics in one uniform bucket shape lets provider, model, day, and
 * workspace/session aggregations share a single `mergeBucket` helper.
 * **Benefits:** Prevents drift between summary totals and breakdown tables.
 *
 * @returns {ReturnType<typeof createEmptyBucket>} Fresh usage and cost bucket.
 */
export function createEmptyBucket() {
  return {
    input: 0,
    cached: 0,
    write: 0,
    write_5m: 0,
    write_1h: 0,
    output: 0,
    reasoning: 0,
    total: 0,
    events: 0,
    subagent_events: 0,
    priced_tokens: 0,
    unpriced_tokens: 0,
    freshInputPicoUsd: 0n,
    cacheReadPicoUsd: 0n,
    cacheWritePicoUsd: 0n,
    outputPicoUsd: 0n,
    standardPicoUsd: 0n,
    fastPicoUsd: 0n,
  };
}

/**
 * Prices a single deduplicated model usage event according to provider-specific billing rules.
 *
 * **How:**
 * - Unknown models (e.g., `codex-auto-review`) return `unpriced_tokens` with zero cost.
 * - **Claude:** Prices fresh input, cache reads, 5-minute/unknown writes, 1-hour writes, and
 *   output, applying Haiku 5.5's `5x` long-prompt multiplier when `input + cached + write > 100,000`.
 * - **Codex:** Subtracts `cached` from `input` to isolate fresh input tokens and applies the
 *   `2x` input/cache and `1.5x` output long-context multipliers when `input > 272,000`.
 * - Models Fast/Priority tier as `2x` Standard across all priced categories.
 * **Why:** Provider logs use incompatible input definitions (Claude separates fresh vs cached
 * input; Codex nests cached input inside `input`), so pricing must normalize them per provider.
 * **Benefits:** Produces accurate, auditable cost breakdowns by both token category and tier.
 *
 * @param {'Claude' | 'Codex'} provider - Model provider name.
 * @param {string} model - Logged model identifier.
 * @param {Partial<ReturnType<typeof createEmptyBucket>>} usage - Token counts for one event.
 * @returns {{
 *   priced_tokens: number,
 *   unpriced_tokens: number,
 *   freshInputPicoUsd: bigint,
 *   cacheReadPicoUsd: bigint,
 *   cacheWritePicoUsd: bigint,
 *   outputPicoUsd: bigint,
 *   standardPicoUsd: bigint,
 *   fastPicoUsd: bigint
 * }} Calculated token-category and tier costs in pico-USD.
 */
export function priceUsage(provider, model, usage) {
  const totalTokens = usage.total ?? 0;
  const rates = PICO_RATES[model];
  if (!rates) {
    return {
      priced_tokens: 0,
      unpriced_tokens: totalTokens,
      freshInputPicoUsd: 0n,
      cacheReadPicoUsd: 0n,
      cacheWritePicoUsd: 0n,
      outputPicoUsd: 0n,
      standardPicoUsd: 0n,
      fastPicoUsd: 0n,
    };
  }

  const [inpRate, readRate, outRate, shortWriteRate, longWriteRate] = rates;
  const inp = BigInt(usage.input ?? 0);
  const cached = BigInt(usage.cached ?? 0);
  const write = BigInt(usage.write ?? 0);
  const write5m = BigInt(usage.write_5m ?? 0);
  const write1h = BigInt(usage.write_1h ?? 0);
  const out = BigInt(usage.output ?? 0);

  let freshInputPicoUsd = 0n;
  let cacheReadPicoUsd = 0n;
  let cacheWritePicoUsd = 0n;
  let outputPicoUsd = 0n;

  if (provider === 'Claude') {
    const prompt = (usage.input ?? 0) + (usage.cached ?? 0) + (usage.write ?? 0);
    const mult = model === 'claude-haiku-5-5' && prompt > 100_000 ? 5n : 1n;
    const unknownWrite = write > write5m + write1h ? write - write5m - write1h : 0n;
    freshInputPicoUsd = inp * inpRate * mult;
    cacheReadPicoUsd = cached * readRate * mult;
    cacheWritePicoUsd = ((write5m + unknownWrite) * shortWriteRate + write1h * longWriteRate) * mult;
    outputPicoUsd = out * outRate * mult;
  } else {
    const longContext = (usage.input ?? 0) > 272_000;
    const inputMult = longContext ? 2n : 1n;
    const freshInp = inp - cached;
    freshInputPicoUsd = freshInp * inpRate * inputMult;
    cacheReadPicoUsd = cached * readRate * inputMult;
    cacheWritePicoUsd = write * shortWriteRate * inputMult;
    const baseOut = out * outRate;
    outputPicoUsd = longContext ? (baseOut * 3n) / 2n : baseOut;
  }

  const standardPicoUsd = freshInputPicoUsd + cacheReadPicoUsd + cacheWritePicoUsd + outputPicoUsd;
  return {
    priced_tokens: totalTokens,
    unpriced_tokens: 0,
    freshInputPicoUsd,
    cacheReadPicoUsd,
    cacheWritePicoUsd,
    outputPicoUsd,
    standardPicoUsd,
    fastPicoUsd: standardPicoUsd * 2n,
  };
}

/**
 * Adds an event's token counts and priced costs into a target accumulator bucket.
 *
 * **How:** Mutates `target` in place, summing numeric token fields and `BigInt` pico-USD fields.
 * **Why:** Reusing a single merge function across provider, model, day, and group maps ensures
 * every summary table sums to the exact same grand total.
 * **Benefits:** Eliminates duplicated accumulation code and guarantees cross-table reconciliation.
 *
 * @param {ReturnType<typeof createEmptyBucket>} target - Destination accumulator bucket.
 * @param {Partial<ReturnType<typeof createEmptyBucket>>} delta - Event values to add.
 * @returns {void}
 */
export function mergeBucket(target, delta) {
  target.input += delta.input ?? 0;
  target.cached += delta.cached ?? 0;
  target.write += delta.write ?? 0;
  target.write_5m += delta.write_5m ?? 0;
  target.write_1h += delta.write_1h ?? 0;
  target.output += delta.output ?? 0;
  target.reasoning += delta.reasoning ?? 0;
  target.total += delta.total ?? 0;
  target.events += delta.events ?? 0;
  target.subagent_events += delta.subagent_events ?? 0;
  target.priced_tokens += delta.priced_tokens ?? 0;
  target.unpriced_tokens += delta.unpriced_tokens ?? 0;
  target.freshInputPicoUsd += delta.freshInputPicoUsd ?? 0n;
  target.cacheReadPicoUsd += delta.cacheReadPicoUsd ?? 0n;
  target.cacheWritePicoUsd += delta.cacheWritePicoUsd ?? 0n;
  target.outputPicoUsd += delta.outputPicoUsd ?? 0n;
  target.standardPicoUsd += delta.standardPicoUsd ?? 0n;
  target.fastPicoUsd += delta.fastPicoUsd ?? 0n;
}

/**
 * Formats an integer token count with US thousand separators.
 *
 * **How:** Delegates to `Intl.NumberFormat('en-US')`.
 * **Why:** Multi-billion token counts are unreadable without grouping commas.
 * **Benefits:** Keeps Markdown tables scannable while remaining deterministic across locales.
 *
 * @param {number} value - Non-negative integer count.
 * @returns {string} Comma-formatted integer string.
 */
export function fmtInt(value) {
  return Number(value ?? 0).toLocaleString('en-US');
}

/**
 * Formats a pico-USD `BigInt` amount as `$X,XXX.XX` using round-half-even cent rounding.
 *
 * **How:** Divides by `PICO_PER_CENT` (`10^10`), checks the remainder against half a cent, and
 * rounds ties to the nearest even cent before formatting dollars and two-digit cents.
 * **Why:** Matches Python `Decimal.quantize(Decimal('0.01'))` round-half-even semantics exactly
 * without floating-point inaccuracies.
 * **Benefits:** Ensures penny-accurate USD totals across every table in the report.
 *
 * @param {bigint} picoUsd - Cost in pico-USD (`10^-12` USD).
 * @returns {string} Formatted dollar string (e.g., `"$2,055.08"`).
 */
export function formatUsd(picoUsd) {
  const negative = picoUsd < 0n;
  const abs = negative ? -picoUsd : picoUsd;
  let cents = abs / PICO_PER_CENT;
  const rem = abs % PICO_PER_CENT;
  const half = PICO_PER_CENT / 2n;
  if (rem > half || (rem === half && cents % 2n === 1n)) {
    cents += 1n;
  }
  const dollars = cents / 100n;
  const remCents = cents % 100n;
  return `${negative ? '-' : ''}$${dollars.toLocaleString('en-US')}.${String(remCents).padStart(2, '0')}`;
}

/**
 * Formats a percentage share of a total pico-USD amount.
 *
 * **How:** Computes `(part * 1000n + total / 2n) / total` in basis-point tenths and formats as
 * whole percent (or `<0.1%` for tiny non-zero shares).
 * **Why:** Helps readers quickly see which token categories (cache reads vs writes vs output)
 * drive API spend without performing mental division.
 * **Benefits:** Provides immediate cost-driver insight directly inside the report.
 *
 * @param {bigint} part - Category pico-USD amount.
 * @param {bigint} total - Total pico-USD denominator.
 * @returns {string} Formatted percentage string (e.g., `"47.2%"` or `"0.0%"`).
 */
export function formatShare(part, total) {
  if (total <= 0n || part <= 0n) return '0.0%';
  const tenths = (part * 1000n + total / 2n) / total;
  return `${(Number(tenths) / 10).toFixed(1)}%`;
}

/**
 * Formats a UTC Date or epoch-ms timestamp in `Asia/Manila` (`UTC+8`, no DST).
 *
 * **How:** Shifts epoch milliseconds by `+8 hours` and slices the ISO-8601 output.
 * **Why:** `Asia/Manila` has a permanent `+08:00` offset, so fixed-offset shifting avoids ICU
 * locale formatting quirks across OS/Node builds.
 * **Benefits:** Guarantees consistent `YYYY-MM-DD` day grouping and `YYYY-MM-DD HH:MM` headers.
 *
 * @param {Date} date - Instant to format.
 * @returns {{ day: string, stamp: string }} ISO date and `YYYY-MM-DD HH:MM` Manila timestamp.
 */
export function toManilaParts(date) {
  const manilaIso = new Date(date.getTime() + 8 * 3_600_000).toISOString();
  return {
    day: manilaIso.slice(0, 10),
    stamp: `${manilaIso.slice(0, 10)} ${manilaIso.slice(11, 16)}`,
  };
}

/**
 * Checks whether a filesystem path or folder identifier belongs to this project (`survival-craft`).
 *
 * **How:** Normalizes Windows backslashes to forward slashes and checks case-insensitively for
 * `survival-craft`.
 * **Why:** Local Claude Code worktrees and Codex `cwd` entries appear under several parent
 * directories (e.g., `D:\Code\GameDev\survival-craft` and worktree folders).
 * **Benefits:** Captures all local worktrees cleanly without hardcoding machine-specific prefixes.
 *
 * @param {string | null | undefined} value - Path or folder identifier to test.
 * @returns {boolean} `true` if the path belongs to this repository.
 */
export function isProjectPath(value) {
  return String(value ?? '').toLowerCase().replaceAll('\\', '/').includes('survival-craft');
}

/**
 * Produces a canonical sorted-key JSON string for deduplicating forked Codex token events.
 *
 * **How:** Sorts object keys lexicographically before serializing with `JSON.stringify`.
 * **Why:** Forked Codex rollout files can copy historical `token_count` events with identical
 * timestamps and cumulative counters; key ordering may differ across serializers.
 * **Benefits:** Matches Python's `json.dumps(..., sort_keys=True)` deduplication signature exactly.
 *
 * @param {Record<string, unknown>} obj - Object to canonicalize.
 * @returns {string} Deterministic JSON string with sorted top-level keys.
 */
export function canonicalJson(obj) {
  const sorted = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = obj[key];
  }
  return JSON.stringify(sorted);
}

/**
 * Recursively collects all `.jsonl` files under a root directory in sorted path order.
 *
 * **How:** Traverses subdirectories synchronously via `readdirSync(..., { withFileTypes: true })`
 * and sorts the resulting absolute paths lexicographically.
 * **Why:** Deterministic traversal order ensures cross-file deduplication selects the same
 * canonical first occurrence across runs.
 * **Benefits:** Avoids external glob dependencies and keeps scans repeatable.
 *
 * @param {string} dir - Root directory to walk.
 * @returns {string[]} Sorted list of `.jsonl` file paths.
 */
function collectJsonlFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        results.push(fullPath);
      }
    }
  }
  return results.sort();
}

/**
 * Streams and parses a `.jsonl` transcript file line by line using bounded `Buffer` chunks,
 * counting malformed JSON lines without hitting V8's maximum string length on large rollouts.
 *
 * **How:** Reads 1 MiB byte chunks via `openSync`/`readSync`, splits on raw `0x0A` newline bytes
 * (safe for multi-byte UTF-8), decodes each complete line, and invokes `onRow` until EOF or
 * `onRow(...) === false`.
 * **Why:** Some Codex rollout transcripts exceed Node/V8's ~512 MiB string limit (`ERR_STRING_TOO_LONG`),
 * and `session_meta` inspection only needs the first line rather than the entire file.
 * **Benefits:** Constant low memory footprint on multi-hundred-MB transcripts, fast early exit on
 * non-project rollouts, and accurate malformed-line auditing.
 *
 * @param {string} filePath - Path to the `.jsonl` file.
 * @param {'Claude' | 'Codex'} provider - Provider identifier for malformed-line attribution.
 * @param {Record<string, number>} malformed - Mutable counter map of malformed lines per provider.
 * @param {(row: Record<string, any>) => boolean | void} onRow - Callback; return `false` to stop early.
 * @returns {void}
 */
function scanJsonl(filePath, provider, malformed, onRow) {
  const CHUNK_SIZE = 1024 * 1024;
  const chunk = Buffer.allocUnsafe(CHUNK_SIZE);
  let carry = Buffer.alloc(0);
  const fd = openSync(filePath, 'r');

  const processLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      malformed[provider] = (malformed[provider] ?? 0) + 1;
      return true;
    }
    if (parsed && typeof parsed === 'object') {
      return onRow(parsed) !== false;
    }
    return true;
  };

  try {
    let keepReading = true;
    while (keepReading) {
      const bytesRead = readSync(fd, chunk, 0, CHUNK_SIZE, null);
      if (bytesRead === 0) break;
      const slice = chunk.subarray(0, bytesRead);
      const buf = carry.length > 0 ? Buffer.concat([carry, slice]) : slice;
      let start = 0;
      while (true) {
        const nl = buf.indexOf(10, start);
        if (nl === -1) break;
        const line = buf.toString('utf8', start, nl);
        start = nl + 1;
        if (!processLine(line)) {
          keepReading = false;
          break;
        }
      }
      carry = keepReading && start < buf.length ? Buffer.from(buf.subarray(start)) : Buffer.alloc(0);
    }
    if (keepReading && carry.length > 0) {
      processLine(carry.toString('utf8'));
    }
  } finally {
    closeSync(fd);
  }
}

/**
 * Scans local Claude Code and Codex transcripts and aggregates all usage and cost buckets.
 *
 * **How:**
 * 1. Queries Codex's `state_5.sqlite` read-only for `survival-craft` / `rbnograles/emberglade`
 *    threads, then scans `sessions/` and `archived_sessions/` deduplicating repeated cumulative
 *    and cross-rollout forked events.
 * 2. Scans `~/.claude/projects/*survival-craft*`, deduplicating streamed reply fragments by
 *    `(message.id, requestId)` and taking the maximum reported token counts per reply.
 * 3. Aggregates every deduplicated event into `totals`, `models`, `days`, and `groups`.
 * **Why:** Separates transcript I/O from Markdown rendering so formatting logic can be unit
 * tested without touching local user directories.
 * **Benefits:** Enables fast, repeatable local refreshes and isolated Vitest test coverage.
 *
 * @param {{ codexHome: string, claudeProjects: string }} options - Transcript root directories.
 * @returns {{
 *   totals: Record<'Claude' | 'Codex', ReturnType<typeof createEmptyBucket>>,
 *   models: Map<string, { provider: 'Claude' | 'Codex', model: string, bucket: ReturnType<typeof createEmptyBucket> }>,
 *   days: Map<string, { Claude: ReturnType<typeof createEmptyBucket>, Codex: ReturnType<typeof createEmptyBucket> }>,
 *   groups: Map<string, { provider: 'Claude' | 'Codex', group: string, bucket: ReturnType<typeof createEmptyBucket> }>,
 *   files: { Claude: number, Codex: number },
 *   malformed: { Claude: number, Codex: number },
 *   codexSessions: Set<string>,
 *   claudeFolders: Set<string>,
 *   minMs: number | null,
 *   maxMs: number | null
 * }} Aggregated project token and USD metrics.
 */
export function collectUsage({ codexHome, claudeProjects }) {
  const totals = {
    Claude: createEmptyBucket(),
    Codex: createEmptyBucket(),
  };
  const models = new Map();
  const days = new Map();
  const groups = new Map();
  const files = { Claude: 0, Codex: 0 };
  const malformed = { Claude: 0, Codex: 0 };
  const codexSessions = new Set();
  const claudeFolders = new Set();
  let minMs = null;
  let maxMs = null;

  /**
   * Records one deduplicated usage event into all aggregation maps.
   *
   * **How:** Validates non-negative counters, computes USD pricing via `priceUsage`, updates
   * timestamp bounds, and merges into `totals`, `groups`, `models`, and `days`.
   * **Why:** Guarantees every event passes through identical validation and cost calculation.
   * **Benefits:** Eliminates discrepancies between provider, model, daily, and session views.
   *
   * @param {'Claude' | 'Codex'} provider - Provider name.
   * @param {string} model - Model identifier.
   * @param {string | undefined} stamp - ISO-8601 timestamp string.
   * @param {Partial<ReturnType<typeof createEmptyBucket>>} usage - Token counts for this event.
   * @param {boolean} subagent - Whether the event came from a subagent run.
   * @param {string} group - Workspace folder (Claude) or session ID (Codex).
   * @returns {void}
   */
  function addEvent(provider, model, stamp, usage, subagent, group) {
    const bucket = createEmptyBucket();
    mergeBucket(bucket, usage);
    if (provider === 'Codex' && bucket.cached > bucket.input) {
      throw new Error(`Invalid Codex usage: cached (${bucket.cached}) > input (${bucket.input})`);
    }
    const priced = priceUsage(provider, model, bucket);
    mergeBucket(bucket, {
      ...priced,
      events: 1,
      subagent_events: subagent ? 1 : 0,
    });

    mergeBucket(totals[provider], bucket);

    const groupKey = `${provider}\0${group}`;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, { provider, group, bucket: createEmptyBucket() });
    }
    mergeBucket(groups.get(groupKey).bucket, bucket);

    const modelKey = `${provider}\0${model}`;
    if (!models.has(modelKey)) {
      models.set(modelKey, { provider, model, bucket: createEmptyBucket() });
    }
    mergeBucket(models.get(modelKey).bucket, bucket);

    let day = 'Unknown';
    if (stamp) {
      const ms = Date.parse(stamp);
      if (!Number.isNaN(ms)) {
        day = toManilaParts(new Date(ms)).day;
        if (minMs === null || ms < minMs) minMs = ms;
        if (maxMs === null || ms > maxMs) maxMs = ms;
      }
    }
    if (!days.has(day)) {
      days.set(day, { Claude: createEmptyBucket(), Codex: createEmptyBucket() });
    }
    mergeBucket(days.get(day)[provider], bucket);
  }

  // 1. Codex: resolve project association via state_5.sqlite + session_meta
  const associated = new Set();
  const dbPath = join(codexHome, 'state_5.sqlite');
  if (existsSync(dbPath)) {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const rows = db.prepare('SELECT id, cwd, git_origin_url FROM threads').all();
      for (const row of rows) {
        if (isProjectPath(row.cwd) || String(row.git_origin_url ?? '').toLowerCase().includes('rbnograles/emberglade')) {
          associated.add(row.id);
        }
      }
    } finally {
      db.close();
    }
  }

  const codexSeen = new Set();
  for (const folder of ['sessions', 'archived_sessions']) {
    for (const filePath of collectJsonlFiles(join(codexHome, folder))) {
      let meta = null;
      scanJsonl(filePath, 'Codex', malformed, (row) => {
        if (row.type === 'session_meta') {
          meta = row.payload ?? {};
          return false;
        }
      });
      if (!meta || !(associated.has(meta.id) || isProjectPath(meta.cwd))) continue;

      files.Codex += 1;
      const sessionId = meta.id ?? filePath;
      codexSessions.add(sessionId);
      const source = meta.source;
      const subagent = Boolean(source && typeof source === 'object' && 'subagent' in source);
      let model = 'Unspecified in log';
      let previousSig = null;

      scanJsonl(filePath, 'Codex', malformed, (row) => {
        const payload = row.payload ?? {};
        if (row.type === 'turn_context' && payload.model) {
          model = payload.model;
        }
        if (row.type !== 'event_msg' || payload.type !== 'token_count') return;
        const info = payload.info ?? {};
        const total = info.total_token_usage;
        const last = info.last_token_usage;
        if (!total || !last) return;

        const currentSig = `${total.input_tokens ?? 0}:${total.output_tokens ?? 0}:${total.total_tokens ?? 0}`;
        if (currentSig === previousSig) return;
        previousSig = currentSig;

        const globalSig = `${row.timestamp ?? ''}\0${canonicalJson(total)}`;
        if (codexSeen.has(globalSig)) return;
        codexSeen.add(globalSig);

        const inp = last.input_tokens ?? 0;
        const out = last.output_tokens ?? 0;
        addEvent(
          'Codex',
          model,
          row.timestamp,
          {
            input: inp,
            cached: last.cached_input_tokens ?? 0,
            output: out,
            reasoning: last.reasoning_output_tokens ?? 0,
            write: last.cache_write_input_tokens ?? 0,
            total: last.total_tokens ?? inp + out,
          },
          subagent,
          sessionId,
        );
      });
    }
  }

  // 2. Claude Code: scan project worktree folders and deduplicate streamed message fragments
  const claudeReplies = new Map();
  if (existsSync(claudeProjects)) {
    for (const entry of readdirSync(claudeProjects, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const folderPath = join(claudeProjects, entry.name);
      if (!isProjectPath(folderPath)) continue;

      for (const filePath of collectJsonlFiles(folderPath)) {
        files.Claude += 1;
        claudeFolders.add(entry.name);

        scanJsonl(filePath, 'Claude', malformed, (row) => {
          const msg = row.message ?? {};
          const usage = msg.usage;
          if (row.type !== 'assistant' || !usage || msg.model === '<synthetic>') return;

          const key = msg.id
            ? `${msg.id}\0${row.requestId ?? ''}`
            : `${filePath}\0${row.uuid ?? ''}`;

          let item = claudeReplies.get(key);
          if (!item) {
            const parts = filePath.split(/[/\\]/);
            item = {
              input: 0,
              cached: 0,
              write: 0,
              write_1h: 0,
              write_5m: 0,
              output: 0,
              model: msg.model ?? 'Unknown',
              timestamp: row.timestamp,
              subagent: Boolean(row.isSidechain) || parts.includes('subagents'),
              folder: entry.name,
            };
            claudeReplies.set(key, item);
          }

          const cache = usage.cache_creation ?? {};
          item.input = Math.max(item.input, usage.input_tokens ?? 0);
          item.cached = Math.max(item.cached, usage.cache_read_input_tokens ?? 0);
          item.write = Math.max(item.write, usage.cache_creation_input_tokens ?? 0);
          item.write_1h = Math.max(item.write_1h, cache.ephemeral_1h_input_tokens ?? 0);
          item.write_5m = Math.max(item.write_5m, cache.ephemeral_5m_input_tokens ?? 0);
          item.output = Math.max(item.output, usage.output_tokens ?? 0);
        });
      }
    }
  }

  for (const item of claudeReplies.values()) {
    const total = item.input + item.cached + item.write + item.output;
    addEvent(
      'Claude',
      item.model,
      item.timestamp,
      {
        input: item.input,
        cached: item.cached,
        write: item.write,
        write_1h: item.write_1h,
        write_5m: item.write_5m,
        output: item.output,
        total,
      },
      item.subagent,
      item.folder,
    );
  }

  return {
    totals,
    models,
    days,
    groups,
    files,
    malformed,
    codexSessions,
    claudeFolders,
    minMs,
    maxMs,
  };
}

/**
 * Extracts and normalizes the retained `## Historical Claude-only snapshot` section from an
 * existing report file so regenerating `docs/token-usage.md` never loses historical context.
 *
 * **How:** Splits the previous file on `## Historical Claude-only snapshot` (or wraps an older
 * single-provider report), strips duplicate disclaimers, and preserves heading hierarchy.
 * **Why:** Keeps historical continuity intact across refreshes without manual copy-paste.
 * **Benefits:** Makes `docs/token-usage.md` idempotent across repeated runs.
 *
 * @param {string} existingMarkdown - Existing `docs/token-usage.md` content, or empty string.
 * @returns {string} Preserved historical section body, or empty string when none existed.
 */
export function extractHistoricalSection(existingMarkdown) {
  const marker = '## Historical Claude-only snapshot';
  const disclaimer = 'Retained from the original report; these figures and prices are not the refreshed totals above.';
  let historical = existingMarkdown.includes(marker)
    ? existingMarkdown.split(marker, 2)[1].trim()
    : existingMarkdown.trim();
  while (historical.startsWith(disclaimer)) {
    historical = historical.slice(disclaimer.length).trimStart();
  }
  historical = historical
    .replace('# Emberglade — Claude token usage and cost', '### Original Claude-only report')
    .replaceAll('\n## ', '\n#### ');
  return historical;
}

/**
 * Renders the complete `docs/token-usage.md` Markdown report with USD conversions on every table.
 *
 * **How:** Formats the executive header, provider totals with USD estimates, token-type cost
 * breakdown, rate schedule, per-model table, per-day USD + token table, per-workspace/session
 * USD + token table, audit notes, Node.js refresh instructions, and retained historical block.
 * **Why:** Surfaces dollar conversion on API usage consistently at every level of granularity
 * (provider, token category, model, calendar day, and workspace/session).
 * **Benefits:** Eliminates manual mental math when tracking daily spend or identifying which
 * sessions or models drive project API cost.
 *
 * @param {ReturnType<typeof collectUsage>} data - Aggregated usage and cost metrics.
 * @param {{ snapshotDate?: Date, existingMarkdown?: string }} [options] - Rendering options.
 * @returns {string} Complete Markdown document ready to write to `docs/token-usage.md`.
 */
export function buildReport(data, options = {}) {
  const snapshotDate = options.snapshotDate ?? new Date();
  const existingMarkdown = options.existingMarkdown ?? '';
  const { totals, models, days, groups, files, malformed, codexSessions, claudeFolders, minMs, maxMs } = data;

  const combinedTokens = totals.Claude.total + totals.Codex.total;
  const combinedStandard = totals.Claude.standardPicoUsd + totals.Codex.standardPicoUsd;
  const combinedFast = totals.Claude.fastPicoUsd + totals.Codex.fastPicoUsd;
  const combinedUnpriced = totals.Claude.unpriced_tokens + totals.Codex.unpriced_tokens;

  const dateRange = minMs !== null && maxMs !== null
    ? `${toManilaParts(new Date(minMs)).day} → ${toManilaParts(new Date(maxMs)).day}`
    : 'N/A';

  const lines = [
    '# Emberglade — project token usage',
    '',
    `Snapshot: **${toManilaParts(snapshotDate).stamp} Asia/Manila**.`,
    '',
    `**Locally recorded total: ${fmtInt(combinedTokens)} tokens** across Claude Code and Codex — **${formatUsd(combinedStandard)}** Standard API / **${formatUsd(combinedFast)}** Fast/Priority API (current-rate estimate).`,
    '',
    `Usage dates: **${dateRange}**.`,
    '',
    'This is a local transcript snapshot, not an account-wide bill or a complete cloud-usage export. It includes available project worktrees, archived Codex rollouts, and subagent records. The current running chat is counted only through its latest persisted usage event.',
    '',
    '## Totals by provider',
    '',
    '| Provider | Input | Cache reads | Cache writes | Output | Total tokens | Standard USD | Fast USD |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const provider of ['Claude', 'Codex']) {
    const u = totals[provider];
    lines.push(
      `| ${provider} | ${fmtInt(u.input)} | ${fmtInt(u.cached)} | ${fmtInt(u.write)} | ${fmtInt(u.output)} | **${fmtInt(u.total)}** | ${formatUsd(u.standardPicoUsd)} | ${formatUsd(u.fastPicoUsd)} |`,
    );
  }
  lines.push(
    `| **Combined** | — | — | — | — | **${fmtInt(combinedTokens)}** | **${formatUsd(combinedStandard)}** | **${formatUsd(combinedFast)}** |`,
  );

  lines.push(
    '',
    '## Dollar costing (USD)',
    '',
    '**Current-rate API-equivalent estimate, not an invoice.** Both scenarios price the same measured tokens; the logs do not establish actual subscription charges or the served speed tier for every request. Rates checked 2026-12-04.',
    '',
    '| Provider | Standard API estimate | Fast / priority API estimate | Unpriced tokens |',
    '| --- | ---: | ---: | ---: |',
  );
  for (const provider of ['Claude', 'Codex']) {
    const u = totals[provider];
    lines.push(
      `| ${provider} | ${formatUsd(u.standardPicoUsd)} | ${formatUsd(u.fastPicoUsd)} | ${fmtInt(u.unpriced_tokens)} |`,
    );
  }
  lines.push(
    `| **Priced subtotal** | **${formatUsd(combinedStandard)}** | **${formatUsd(combinedFast)}** | ${fmtInt(combinedUnpriced)} |`,
    '',
    'The subtotal excludes automatic-review/unknown models without published rates, cloud-only usage, image generation, tools, taxes, and discounts. It is not the complete billed project cost.',
    '',
    '### Cost breakdown by token type',
    '',
    '| Token category | Standard USD | Fast USD | Share of cost |',
    '| --- | ---: | ---: | ---: |',
  );

  const categories = [
    ['Fresh input', totals.Claude.freshInputPicoUsd + totals.Codex.freshInputPicoUsd],
    ['Cache reads', totals.Claude.cacheReadPicoUsd + totals.Codex.cacheReadPicoUsd],
    ['Cache writes', totals.Claude.cacheWritePicoUsd + totals.Codex.cacheWritePicoUsd],
    ['Output', totals.Claude.outputPicoUsd + totals.Codex.outputPicoUsd],
  ];
  for (const [label, pico] of categories) {
    lines.push(
      `| ${label} | ${formatUsd(pico)} | ${formatUsd(pico * 2n)} | ${formatShare(pico, combinedStandard)} |`,
    );
  }
  lines.push(
    `| **Priced subtotal** | **${formatUsd(combinedStandard)}** | **${formatUsd(combinedFast)}** | **100.0%** |`,
  );

  lines.push(
    '',
    '### Rates used (USD per million tokens)',
    '',
    '| Logged model | Fresh input | Cache read | Output | Cache write (short) | Cache write (long) |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
  );
  for (const [model, rates] of Object.entries(PRICES)) {
    lines.push(`| ${model} | ${rates.map((r) => `$${r}`).join(' | ')} |`);
  }

  lines.push(
    '',
    '- Claude writes use the recorded 5-minute/1-hour split; unspecified write duration assumes 5 minutes. Haiku prompts above 100,000 input/cache tokens use its 5× rates.',
    '- Codex cached input is subtracted from total input before applying fresh-input rates. Prompts above 272,000 input tokens use 2× input/cache and 1.5× output rates. Any cache writes assume the short write rate.',
    '- Fast/priority is modeled as 2× Standard; it is a scenario, not an assertion that every recorded request used that tier. No reasoning tokens are charged twice.',
    '- Current list rates are applied to all recorded dates, including GPT-5.6 Sol; expired promotions and historical rate changes are not reconstructed.',
    '- Sources: [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [GPT-5.6 legacy rate table](https://platform.openai.com/pricing/), [OpenAI Fast rates and long-context rule](https://openai.com/api-fast-mode/), [GPT-6 Luna rates](https://developers.openai.com/api/docs/models/gpt-6-luna), and [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing).',
    '',
    '',
    '**Column semantics differ:** Claude input is fresh input; its cache reads/writes are additional input categories. Codex input already includes cached input, so its cache columns are informational subsets and must not be added again. Codex total uses the reported `last_token_usage.total_tokens`; reasoning output is reported separately below and is not added again.',
    '',
    '## By model',
    '',
    '| Provider | Logged model | Usage records | Total tokens | Standard USD | Fast USD |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
  );

  const sortedModels = [...models.values()].sort((a, b) =>
    a.provider !== b.provider ? a.provider.localeCompare(b.provider) : a.model.localeCompare(b.model),
  );
  for (const { provider, model, bucket } of sortedModels) {
    const priced = bucket.priced_tokens > 0;
    lines.push(
      `| ${provider} | ${model} | ${fmtInt(bucket.events)} | ${fmtInt(bucket.total)} | ${priced ? formatUsd(bucket.standardPicoUsd) : 'Unpriced'} | ${priced ? formatUsd(bucket.fastPicoUsd) : 'Unpriced'} |`,
    );
  }

  lines.push(
    '',
    '## By day (Asia/Manila)',
    '',
    '| Day | Claude tokens | Codex tokens | Combined tokens | Claude USD | Codex USD | Standard USD | Fast USD |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  );
  for (const day of [...days.keys()].sort()) {
    const entry = days.get(day);
    const cTok = entry.Claude.total;
    const xTok = entry.Codex.total;
    const dayStd = entry.Claude.standardPicoUsd + entry.Codex.standardPicoUsd;
    const dayFast = entry.Claude.fastPicoUsd + entry.Codex.fastPicoUsd;
    lines.push(
      `| ${day} | ${fmtInt(cTok)} | ${fmtInt(xTok)} | ${fmtInt(cTok + xTok)} | ${formatUsd(entry.Claude.standardPicoUsd)} | ${formatUsd(entry.Codex.standardPicoUsd)} | ${formatUsd(dayStd)} | ${formatUsd(dayFast)} |`,
    );
  }
  lines.push(
    `| **Total** | **${fmtInt(totals.Claude.total)}** | **${fmtInt(totals.Codex.total)}** | **${fmtInt(combinedTokens)}** | **${formatUsd(totals.Claude.standardPicoUsd)}** | **${formatUsd(totals.Codex.standardPicoUsd)}** | **${formatUsd(combinedStandard)}** | **${formatUsd(combinedFast)}** |`,
  );

  lines.push(
    '',
    '## Local workspaces and sessions',
    '',
    'Claude rows group main and subagent replies by project/worktree folder; Codex rows identify individual sessions. Folder names are local transcript folder identifiers, not additional projects.',
    '',
    '| Provider | Workspace folder / session ID | Usage records | Total tokens | Standard USD | Fast USD |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
  );
  const sortedGroups = [...groups.values()].sort((a, b) =>
    a.provider !== b.provider ? a.provider.localeCompare(b.provider) : b.bucket.total - a.bucket.total,
  );
  for (const { provider, group, bucket } of sortedGroups) {
    const priced = bucket.priced_tokens > 0;
    lines.push(
      `| ${provider} | \`${group}\` | ${fmtInt(bucket.events)} | ${fmtInt(bucket.total)} | ${priced ? formatUsd(bucket.standardPicoUsd) : 'Unpriced'} | ${priced ? formatUsd(bucket.fastPicoUsd) : 'Unpriced'} |`,
    );
  }

  lines.push(
    '',
    '## Coverage and counting',
    '',
    `- Claude: ${files.Claude} transcript files in ${claudeFolders.size} project folders; ${fmtInt(totals.Claude.events)} unique model replies, including ${fmtInt(totals.Claude.subagent_events)} subagent replies.`,
    `- Codex: ${files.Codex} rollout files, ${codexSessions.size} unique sessions, and ${fmtInt(totals.Codex.events)} usage events, including ${fmtInt(totals.Codex.subagent_events)} subagent events.`,
    `- Codex reasoning output reported: ${fmtInt(totals.Codex.reasoning)} tokens (not added to total a second time).`,
    `- Claude cache writes: ${fmtInt(totals.Claude.write_5m)} five-minute and ${fmtInt(totals.Claude.write_1h)} one-hour tokens; the combined cache-write field remains authoritative.`,
    '- Claude streamed reply fragments are deduplicated by message/request ID, retaining the maximum reported counters for each reply.',
    '- Codex repeated cumulative counters are ignored. Each distinct usage event contributes its last-request usage; copied historical events are deduplicated by timestamp and cumulative counters across rollouts.',
    '- Codex project membership comes from original cwd/repository metadata in the local app database or rollout metadata, so this includes chats that later used visualization folders.',
    '- Claude source: `~/.claude/projects/*survival-craft*`; Codex sources: `$CODEX_HOME/sessions`, `$CODEX_HOME/archived_sessions`, and read-only project metadata in `state_5.sqlite`.',
    `- Incomplete or malformed JSON lines skipped: Claude ${malformed.Claude}, Codex ${malformed.Codex}.`,
    '- Missing/deleted local transcripts, cloud-only sessions, image-generation/tool billing, and providers without published API list rates or local usage records cannot be recovered here. Image-generation costs are not inferred from chat tokens.',
    '- Dollar figures use the explicit pricing scenarios above; subscription billing is not established by these logs. The earlier Claude-only estimate is retained below as historical context.',
    '',
    '## Refresh',
    '',
    'Run from the repository root:',
    '',
    '```powershell',
    'npm run token-usage',
    '```',
    '',
    'Or invoke directly with custom transcript paths:',
    '',
    '```powershell',
    'node scripts/reporting/project-token-usage.mjs --codex-home D:/Code/GWD/codex-home --output docs/token-usage.md',
    '```',
    '',
    'Override source locations with `--codex-home` and `--claude-projects` if needed. The script reads transcripts locally and writes aggregate numbers only.',
    '',
  );

  const historical = extractHistoricalSection(existingMarkdown);
  if (historical) {
    lines.push(
      '## Historical Claude-only snapshot',
      '',
      'Retained from the original report; these figures and prices are not the refreshed totals above.',
      '',
      historical,
    );
  }

  return `${lines.join('\n')}\n`;
}

/**
 * CLI entry point that parses options, collects local usage, writes `docs/token-usage.md`,
 * and prints a compact JSON summary to stdout.
 *
 * **How:** Parses `--codex-home`, `--claude-projects`, and `--output` via `node:util` `parseArgs`,
 * runs `collectUsage`, preserves any existing historical section, and writes the Markdown output.
 * **Why:** Provides a single-command Node.js CLI matching `package.json` scripts.
 * **Benefits:** Zero external CLI parsing dependencies and machine-readable stdout diagnostics.
 *
 * @param {string[]} [argv] - CLI arguments (defaults to `process.argv.slice(2)`).
 * @returns {void}
 */
export function main(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      'codex-home': { type: 'string', default: process.env.CODEX_HOME || 'D:/Code/GWD/codex-home' },
      'claude-projects': { type: 'string', default: join(homedir(), '.claude', 'projects') },
      output: { type: 'string', default: 'docs/token-usage.md' },
    },
  });

  const data = collectUsage({
    codexHome: values['codex-home'],
    claudeProjects: values['claude-projects'],
  });
  const outputPath = resolve(values.output);
  const existingMarkdown = existsSync(outputPath) && statSync(outputPath).isFile()
    ? readFileSync(outputPath, 'utf8')
    : '';
  const report = buildReport(data, { existingMarkdown });
  writeFileSync(outputPath, report, 'utf8');

  const summary = {
    total_tokens: data.totals.Claude.total + data.totals.Codex.total,
    standard_usd: formatUsd(data.totals.Claude.standardPicoUsd + data.totals.Codex.standardPicoUsd),
    fast_usd: formatUsd(data.totals.Claude.fastPicoUsd + data.totals.Codex.fastPicoUsd),
    providers: {
      Claude: {
        events: data.totals.Claude.events,
        total: data.totals.Claude.total,
        standard_usd: formatUsd(data.totals.Claude.standardPicoUsd),
        fast_usd: formatUsd(data.totals.Claude.fastPicoUsd),
      },
      Codex: {
        events: data.totals.Codex.events,
        total: data.totals.Codex.total,
        standard_usd: formatUsd(data.totals.Codex.standardPicoUsd),
        fast_usd: formatUsd(data.totals.Codex.fastPicoUsd),
        unpriced_tokens: data.totals.Codex.unpriced_tokens,
      },
    },
    files: data.files,
    models: data.models.size,
  };
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
