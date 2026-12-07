/**
 * @fileoverview Unit and integration tests for `scripts/reporting/project-token-usage.mjs`.
 *
 * **How it works:**
 * Verifies exact `BigInt` pico-USD rate conversion, Claude and Codex provider billing rules
 * (including long-context multipliers and unpriced models), round-half-even cent formatting,
 * synthetic transcript deduplication (using `node:sqlite` + JSONL fixtures), and full
 * Markdown report rendering with USD columns across every breakdown section.
 *
 * **Why it exists:**
 * Ensures the Node.js token-usage reporter maintains exact pricing parity and never introduces
 * floating-point rounding drift or regressions in report generation.
 *
 * **Benefits:**
 * - Runs completely inside the sandbox against temporary fixture directories.
 * - Guards against accidental double-counting of Codex cached input or Claude streamed chunks.
 */

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildReport,
  collectUsage,
  extractHistoricalSection,
  formatShare,
  formatUsd,
  PICO_PER_USD,
  priceUsage,
  rateToPicoPerToken,
} from '../../scripts/reporting/project-token-usage.mjs';

const tempDirs = [];

/**
 * Creates an isolated temporary directory tracked for automatic cleanup after each test.
 *
 * **How:** Calls `mkdtempSync` inside the OS temp directory and pushes the path to `tempDirs`.
 * **Why:** Fixture SQLite databases and JSONL transcripts must never pollute the repository.
 * **Benefits:** Guarantees clean test teardown even when an assertion fails.
 *
 * @returns {string} Absolute path to a new temporary directory.
 */
function makeTempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'emberglade-token-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('project-token-usage pricing and formatting', () => {
  it('converts fractional per-million rates to exact pico-USD per token', () => {
    expect(rateToPicoPerToken(4)).toBe(4_000_000n);
    expect(rateToPicoPerToken(0.125)).toBe(125_000n);
    expect(rateToPicoPerToken(0.01)).toBe(10_000n);
  });

  it('rounds pico-USD to cents using round-half-even semantics', () => {
    // $1.005 -> round half to even -> $1.00; $1.015 -> round half to even -> $1.02
    expect(formatUsd(1_005_000_000_000n)).toBe('$1.00');
    expect(formatUsd(1_015_000_000_000n)).toBe('$1.02');
    expect(formatUsd(2_055_080_045_120_000n)).toBe('$2,055.08');
    expect(formatShare(50n, 200n)).toBe('25.0%');
    expect(formatShare(0n, 200n)).toBe('0.0%');
  });

  it('prices Claude 5m/1h cache writes and applies Haiku 5x long-prompt multiplier', () => {
    const opus = priceUsage('Claude', 'claude-opus-5-5', {
      input: 1_000_000,
      cached: 1_000_000,
      write: 1_000_000,
      write_5m: 400_000,
      write_1h: 500_000, // 100k unspecified -> short rate ($5)
      output: 1_000_000,
      total: 4_000_000,
    });
    // 4 + 0.2 + (0.5*5 + 0.5*8) + 20 = 30.70 USD
    expect(opus.standardPicoUsd).toBe(30_700_000_000_000n);
    expect(opus.fastPicoUsd).toBe(61_400_000_000_000n);

    const haikuLong = priceUsage('Claude', 'claude-haiku-5-5', {
      input: 100_001,
      cached: 0,
      write: 0,
      write_5m: 0,
      write_1h: 0,
      output: 1_000_000,
      total: 1_100_001,
    });
    // Base: 0.100001 * 0.1 + 1 * 0.5 = 0.5100001 -> 5x = $2.5500005
    expect(haikuLong.standardPicoUsd).toBe(2_550_000_500_000n);
  });

  it('subtracts Codex cached input, applies >272k multipliers, and skips unpriced models', () => {
    const codexStandard = priceUsage('Codex', 'gpt-6.1-sol', {
      input: 100_000,
      cached: 80_000,
      output: 10_000,
      write: 0,
      total: 110_000,
    });
    // Fresh = 20k @ $2 = $0.04; Cached = 80k @ $0.1 = $0.008; Output = 10k @ $10 = $0.10 -> $0.148
    expect(codexStandard.standardPicoUsd).toBe(148_000_000_000n);
    expect(formatUsd(codexStandard.standardPicoUsd)).toBe('$0.15');

    const codexLong = priceUsage('Codex', 'gpt-6.1-sol', {
      input: 300_000,
      cached: 200_000,
      output: 100_000,
      write: 0,
      total: 400_000,
    });
    // Fresh = 100k @ $2 * 2 = $0.40; Cached = 200k @ $0.1 * 2 = $0.04; Output = 100k @ $10 * 1.5 = $1.50 -> $1.94
    expect(codexLong.standardPicoUsd).toBe(1_940_000_000_000n);

    const unpriced = priceUsage('Codex', 'codex-auto-review', { total: 50_000 });
    expect(unpriced.unpriced_tokens).toBe(50_000);
    expect(unpriced.standardPicoUsd).toBe(0n);
  });

  it('deduplicates transcripts and renders USD conversions across all report tables', () => {
    const root = makeTempDir();
    const codexHome = join(root, 'codex');
    const claudeProjects = join(root, 'claude');
    mkdirSync(join(codexHome, 'sessions', '2026', '12', '04'), { recursive: true });
    mkdirSync(join(codexHome, 'archived_sessions'), { recursive: true });
    mkdirSync(join(claudeProjects, 'D--Code-GameDev-survival-craft'), { recursive: true });

    const db = new DatabaseSync(join(codexHome, 'state_5.sqlite'));
    db.exec('CREATE TABLE threads (id TEXT, cwd TEXT, git_origin_url TEXT)');
    db.prepare('INSERT INTO threads (id, cwd, git_origin_url) VALUES (?, ?, ?)').run(
      'sess-codex-1',
      'D:/tmp/other-dir',
      'https://github.com/rbnograles/emberglade.git',
    );
    db.close();

    // Codex rollout with repeated cumulative event and one distinct event
    const codexLines = [
      JSON.stringify({ type: 'session_meta', payload: { id: 'sess-codex-1', cwd: 'D:/tmp/other' } }),
      JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6.1-sol' } }),
      JSON.stringify({
        type: 'event_msg',
        timestamp: '2026-12-04T17:00:00Z', // 2026-12-05 01:00 Asia/Manila
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: { input_tokens: 1_000_000, output_tokens: 100_000, total_tokens: 1_100_000 },
            last_token_usage: { input_tokens: 1_000_000, cached_input_tokens: 500_000, output_tokens: 100_000, total_tokens: 1_100_000 },
          },
        },
      }),
      // Duplicate cumulative counter must be ignored
      JSON.stringify({
        type: 'event_msg',
        timestamp: '2026-12-04T17:00:01Z',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: { input_tokens: 1_000_000, output_tokens: 100_000, total_tokens: 1_100_000 },
            last_token_usage: { input_tokens: 1_000_000, cached_input_tokens: 500_000, output_tokens: 100_000, total_tokens: 1_100_000 },
          },
        },
      }),
    ];
    writeFileSync(join(codexHome, 'sessions', '2026', '12', '04', 'rollout.jsonl'), codexLines.join('\n'));

    // Claude transcript with two streamed chunks sharing (message.id, requestId)
    const claudeLines = [
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-12-04T02:00:00Z', // 2026-12-04 10:00 Asia/Manila
        requestId: 'req-1',
        message: {
          id: 'msg-1',
          model: 'claude-opus-5-5',
          usage: { input_tokens: 100_000, cache_read_input_tokens: 500_000, cache_creation_input_tokens: 0, output_tokens: 50_000 },
        },
      }),
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-12-04T02:00:02Z',
        requestId: 'req-1',
        message: {
          id: 'msg-1',
          model: 'claude-opus-5-5',
          usage: { input_tokens: 100_000, cache_read_input_tokens: 500_000, cache_creation_input_tokens: 0, output_tokens: 200_000 },
        },
      }),
    ];
    writeFileSync(join(claudeProjects, 'D--Code-GameDev-survival-craft', 'chat.jsonl'), claudeLines.join('\n'));

    const data = collectUsage({ codexHome, claudeProjects });
    expect(data.totals.Claude.events).toBe(1);
    expect(data.totals.Claude.output).toBe(200_000);
    expect(data.totals.Codex.events).toBe(1);
    expect(data.totals.Codex.total).toBe(1_100_000);

    // Claude: 100k*$4 + 500k*$0.2 + 200k*$20 = $0.40 + $0.10 + $4.00 = $4.50
    expect(data.totals.Claude.standardPicoUsd).toBe(4_500_000_000_000n);
    // Codex (input > 272k -> 2x input/cache, 1.5x output):
    // Fresh 500k*$2*2 = $2.00; Cached 500k*$0.1*2 = $0.10; Output 100k*$10*1.5 = $1.50 -> $3.60
    expect(data.totals.Codex.standardPicoUsd).toBe((36n * PICO_PER_USD) / 10n);

    const existing = [
      '# Emberglade — project token usage',
      '',
      '## Historical Claude-only snapshot',
      '',
      'Retained from the original report; these figures and prices are not the refreshed totals above.',
      '',
      '### Original Claude-only report',
      'Old details',
    ].join('\n');

    const md = buildReport(data, {
      snapshotDate: new Date('2026-12-05T00:50:00Z'),
      existingMarkdown: existing,
    });

    expect(md).toContain('Snapshot: **2026-12-05 08:50 Asia/Manila**.');
    expect(md).toContain('**$8.10** Standard API / **$16.20** Fast/Priority API');
    expect(md).toContain('### Cost breakdown by token type');
    expect(md).toContain('| 2026-12-04 | 800,000 | 0 | 800,000 | $4.50 | $0.00 | $4.50 | $9.00 |');
    expect(md).toContain('| 2026-12-05 | 0 | 1,100,000 | 1,100,000 | $0.00 | $3.60 | $3.60 | $7.20 |');
    expect(md).toContain('| Claude | `D--Code-GameDev-survival-craft` | 1 | 800,000 | $4.50 | $9.00 |');
    expect(md).toContain('| Codex | `sess-codex-1` | 1 | 1,100,000 | $3.60 | $7.20 |');
    expect(md).toContain('## Historical Claude-only snapshot');
    expect(extractHistoricalSection(md)).toContain('### Original Claude-only report');
  });
});
