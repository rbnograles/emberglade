# Emberglade — Claude token usage and cost

Snapshot taken **2026-12-04**, covering **2026-11-27 → 2026-12-04**.

**Total: ~4.42 billion tokens ≈ $1,545 at Claude API list prices.**

This is what the same work would cost billed per token on the API. On a
Claude subscription plan the work is covered by the plan's usage limits, so
this is not an invoice — it is a measure of how much model work went into the
project.

## Where the numbers come from

- Every Claude Code session transcript for this project on this computer
  (`~/.claude/projects/*survival-craft*`): 82 sessions and 200 subagent runs
  across 38 worktree folders, 14,326 model replies.
- Each reply is counted once (Claude Code writes one reply over several
  transcript lines; they are de-duplicated by message and request id).
- Cloud sessions are **not** included — their transcripts are not stored
  locally.
- Every reply ran at standard speed (no fast mode).

## Prices used ($ per million tokens)

| Model | Input | Output | Cache write 5 min | Cache write 1 h | Cache read |
| --- | ---: | ---: | ---: | ---: | ---: |
| Opus 5.5 | 4.00 | 20.00 | 5.00 | 8.00 | 0.20 |
| Fable 5.2 | 8.00 | 40.00 | 10.00 | 16.00 | 0.20 |
| Sonnet 5.5 | 2.00 | 10.00 | 2.50 | 4.00 | 0.10 |
| Haiku 5.5 | 0.10 | 0.50 | 0.125 | 0.20 | 0.01* |

Cache writes are 1.25× input (5-minute) and 2× input (1-hour). Haiku 5.5 is
5× these rates when a prompt is over 100K tokens, applied per reply.
\*Haiku's cache-read rate is assumed at 0.1× input; it changes the total by
under a dollar.

## Totals

| Token type | Tokens | Cost | Share of cost |
| --- | ---: | ---: | ---: |
| Cache reads | 4,355,619,281 | $823.18 | 53% |
| Cache writes (1 h) | 37,280,836 | — | — |
| Cache writes (5 min) | 9,770,699 | — | — |
| Cache writes, combined | 47,051,535 | $393.47 | 25% |
| Output | 14,304,833 | $327.82 | 21% |
| Fresh input | 30,168 | $0.13 | 0% |
| **Total** | **4,417,005,817** | **$1,544.60** | |

Cache reads are 98.6% of the tokens but only half the cost. Output is 0.3% of
the tokens and a fifth of the cost.

## By model

| Model | Replies | Output tokens | Cache reads | Cost |
| --- | ---: | ---: | ---: | ---: |
| Opus 5.5 | 10,568 | 9.8 M | 3.01 B | $1,030.78 |
| Fable 5.2 | 2,070 | 2.9 M | 873 M | $433.10 |
| Sonnet 5.5 | 1,539 | 1.5 M | 457 M | $79.60 |
| Haiku 5.5 | 149 | 0.1 M | 14.5 M | $1.13 |

## Main sessions vs subagents

| | Replies | Cost |
| --- | ---: | ---: |
| Main sessions | 12,317 | $1,423.73 |
| Subagents | 2,009 | $120.88 |

## By day

| Day | Replies | Output tokens | Cache reads | Cost |
| --- | ---: | ---: | ---: | ---: |
| 2026-11-27 | 588 | 0.9 M | 267 M | $110.25 |
| 2026-11-28 | 1,227 | 1.7 M | 383 M | $209.52 |
| 2026-11-29 | 4,011 | 4.4 M | 1.42 B | $472.06 |
| 2026-11-30 | 3,455 | 3.1 M | 1.06 B | $317.07 |
| 2026-12-01 | 229 | 0.2 M | 74 M | $21.77 |
| 2026-12-02 | 1,253 | 1.0 M | 397 M | $120.88 |
| 2026-12-03 | 2,892 | 2.5 M | 586 M | $237.20 |
| 2026-12-04 | 671 | 0.5 M | 164 M | $55.85 |

## By session / worktree

| Session / worktree | Tokens | Cost |
| --- | ---: | ---: |
| Main checkout (`D:\Code\GameDev\survival-craft`) | 2.75 B | $1,004.58 |
| castle-village-scaling | 212 M | $63.17 |
| game-storyline-exploration | 165 M | $46.34 |
| quest-ranks-guilds | 140 M | $39.58 |
| objective-heyrovsky | 116 M | $38.93 |
| adventurer-rank-promotion-ex | 87.5 M | $30.11 |
| npc-hover-stats | 94.9 M | $27.42 |
| monster-combat-skills | 84.7 M | $26.04 |
| obsidian-vault-context | 53.2 M | $22.21 |
| plane-landing-f-key | 69.1 M | $20.94 |
| job-quest-navigation | 70.3 M | $20.68 |
| instagram-reel-review | 53.1 M | $20.08 |
| creature-raid-mechanics | 55.5 M | $17.80 |
| combat-testing-playground | 48.4 M | $17.67 |
| watering-plants-mobile | 51.2 M | $15.81 |
| giant-creatures-physics | 48.2 M | $15.71 |
| castle-soldiers-npc-mechanics | 41.6 M | $14.09 |
| camera-collision-tight-spaces | 39.9 M | $13.07 |
| voxel-box-hexagon | 27.4 M | $12.23 |
| new-creatures-50-500 | 30.6 M | $10.96 |
| drop-pack-voxel-redesign | 34.0 M | $10.77 |
| mobile-ui-ux-redesign | 25.7 M | $9.64 |
| treasure-map-read | 16.8 M | $8.22 |
| game-optimization-check | 20.7 M | $7.38 |
| mobile-double-click-creature-actions | 17.8 M | $6.38 |
| chest-inventory-overflow | 16.9 M | $5.85 |
| combat-mode-hud-removal | 15.6 M | $5.39 |
| camera-systems-tune | 10.9 M | $3.85 |
| game-currency-item-purchase | 8.0 M | $2.93 |
| hungry-knuth | 5.5 M | $2.77 |
| hespers-hut-map-marker | 5.6 M | $2.41 |
| project-token-usage (this report) | 1.9 M | $1.58 |

## What drives the cost

- **Long sessions.** Every turn re-reads the whole conversation from cache, so
  cost grows with session length. The main checkout's sessions alone are 65%
  of the bill.
- **Opus 5.5 is the workhorse** at two-thirds of the cost. Fable 5.2 costs
  twice Opus per token on input and output and was used for about 15% of
  replies, yet it is 28% of the cost.
- **Subagents are cheap** — 14% of replies for 8% of the cost — because they
  start with a short context.
