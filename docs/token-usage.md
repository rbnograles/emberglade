# Emberglade — project token usage

Snapshot: **2026-12-04 08:58 Asia/Manila**.

**Locally recorded total: 4,752,825,116 tokens** across Claude Code and Codex.

Usage dates: **2026-11-27 → 2026-12-04**.

This is a local transcript snapshot, not an account-wide bill or a complete cloud-usage export. It includes available project worktrees, archived Codex rollouts, and subagent records. The current running chat is counted only through its latest persisted usage event.

## Totals by provider

| Provider | Input | Cache reads | Cache writes | Output | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Claude | 31,064 | 4,442,261,392 | 47,944,136 | 14,702,171 | **4,504,938,763** |
| Codex | 247,109,960 | 241,912,704 | 0 | 776,393 | **247,886,353** |

## Dollar costing (USD)

**Current-rate API-equivalent estimate, not an invoice.** Both scenarios price the same measured tokens; the logs do not establish actual subscription charges or the served speed tier for every request. Rates checked 2026-12-04.

| Provider | Standard API estimate | Fast / priority API estimate | Unpriced tokens |
| --- | ---: | ---: | ---: |
| Claude | $1,576.74 | $3,153.48 | 0 |
| Codex | $102.01 | $204.01 | 127,085 |
| **Priced subtotal** | **$1,678.75** | **$3,357.49** | 127,085 |

The subtotal excludes automatic-review/unknown models without published rates, cloud-only usage, image generation, tools, taxes, and discounts. It is not the complete billed project cost.

### Rates used (USD per million tokens)

| Logged model | Fresh input | Cache read | Output | Cache write (short) | Cache write (long) |
| --- | ---: | ---: | ---: | ---: | ---: |
| claude-opus-5-5 | $4 | $0.2 | $20 | $5 | $8 |
| claude-fable-5-2 | $8 | $0.2 | $40 | $10 | $16 |
| claude-sonnet-5-5 | $2 | $0.1 | $10 | $2.5 | $4 |
| claude-haiku-5-5 | $0.1 | $0.01 | $0.5 | $0.125 | $0.2 |
| gpt-5.6-sol | $4 | $0.4 | $20 | $5 | $10 |
| gpt-6-astra | $10 | $1 | $50 | $12.5 | $25 |
| gpt-6-luna | $0.1 | $0.01 | $0.5 | $0.125 | $0.25 |
| gpt-6.1-sol | $2 | $0.1 | $10 | $2.5 | $5 |
| gpt-6.2-astra | $8 | $0.4 | $40 | $10 | $20 |
| gpt-6.2-sol | $2 | $0.1 | $10 | $2.5 | $5 |

- Claude writes use the recorded 5-minute/1-hour split; unspecified write duration assumes 5 minutes. Haiku prompts above 100,000 input/cache tokens use its 5× rates.
- Codex cached input is subtracted from total input before applying fresh-input rates. Prompts above 272,000 input tokens use 2× input/cache and 1.5× output rates. Any cache writes assume the short write rate.
- Fast/priority is modeled as 2× Standard; it is a scenario, not an assertion that every recorded request used that tier. No reasoning tokens are charged twice.
- Current list rates are applied to all recorded dates, including GPT-5.6 Sol; expired promotions and historical rate changes are not reconstructed.
- Sources: [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [GPT-5.6 legacy rate table](https://platform.openai.com/pricing/), [OpenAI Fast rates and long-context rule](https://openai.com/api-fast-mode/), [GPT-6 Luna rates](https://developers.openai.com/api/docs/models/gpt-6-luna), and [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing).


**Column semantics differ:** Claude input is fresh input; its cache reads/writes are additional input categories. Codex input already includes cached input, so its cache columns are informational subsets and must not be added again. Codex total uses the reported `last_token_usage.total_tokens`; reasoning output is reported separately below and is not added again.

## By model

| Provider | Logged model | Usage records | Total tokens | Standard USD | Fast USD |
| --- | --- | ---: | ---: | ---: | ---: |
| Claude | claude-fable-5-2 | 2,070 | 884,760,822 | $433.10 | $866.19 |
| Claude | claude-haiku-5-5 | 149 | 15,716,606 | $1.13 | $2.26 |
| Claude | claude-opus-5-5 | 10,993 | 3,140,120,450 | $1,062.91 | $2,125.83 |
| Claude | claude-sonnet-5-5 | 1,539 | 464,340,885 | $79.60 | $159.20 |
| Codex | codex-auto-review | 4 | 127,085 | Unpriced | Unpriced |
| Codex | gpt-5.6-sol | 879 | 128,385,957 | $67.21 | $134.43 |
| Codex | gpt-6-astra | 76 | 7,643,123 | $10.23 | $20.46 |
| Codex | gpt-6-luna | 351 | 48,849,868 | $0.70 | $1.41 |
| Codex | gpt-6.1-sol | 152 | 45,412,178 | $10.96 | $21.92 |
| Codex | gpt-6.2-astra | 164 | 13,909,034 | $11.77 | $23.54 |
| Codex | gpt-6.2-sol | 48 | 3,559,108 | $1.12 | $2.25 |

## By day (Asia/Manila)

| Day | Claude tokens | Codex tokens | Combined |
| --- | ---: | ---: | ---: |
| 2026-11-27 | 269,639,884 | 6,930,404 | 276,570,288 |
| 2026-11-28 | 316,827,073 | 30,849,940 | 347,677,013 |
| 2026-11-29 | 1,207,924,836 | 42,036,676 | 1,249,961,512 |
| 2026-11-30 | 1,383,792,296 | 0 | 1,383,792,296 |
| 2026-12-01 | 74,457,647 | 0 | 74,457,647 |
| 2026-12-02 | 400,341,149 | 21,607,277 | 421,948,426 |
| 2026-12-03 | 387,090,385 | 101,395,633 | 488,486,018 |
| 2026-12-04 | 464,865,493 | 45,066,423 | 509,931,916 |

## Local workspaces and sessions

Claude rows group main and subagent replies by project/worktree folder; Codex rows identify individual sessions. Folder names are local transcript folder identifiers, not additional projects.

| Provider | Workspace folder / session ID | Usage records | Total tokens |
| --- | --- | ---: | ---: |
| Claude | `D--Code-GameDev-survival-craft` | 9,600 | 2,823,004,140 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-castle-village-scaling-4a54fd` | 348 | 212,270,156 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-game-storyline-exploration-6c9e3d` | 530 | 164,850,414 |
| Claude | `D--Code-GameDev-survival-craft--claude-worktrees-quest-ranks-guilds` | 311 | 140,222,777 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-objective-heyrovsky-5e9e1a` | 258 | 115,876,986 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-npc-hover-stats-e45b56` | 273 | 94,902,162 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-adventurer-rank-promotion-ex-856905` | 257 | 87,476,154 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-monster-combat-skills-1383bb` | 209 | 84,724,800 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-job-quest-navigation-655e94` | 203 | 70,284,391 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-plane-landing-f-key-1138c3` | 174 | 69,076,119 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-instagram-reel-review-ae8861` | 253 | 62,621,913 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-creature-raid-mechanics-77b483` | 191 | 55,473,106 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-obsidian-vault-context-31cf63` | 227 | 53,213,519 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-watering-plants-mobile-909157` | 171 | 51,181,968 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-combat-testing-playground-52a17e` | 202 | 48,432,609 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-giant-creatures-physics-f09bba` | 163 | 48,153,707 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-castle-soldiers-npc-mechanics-4fac03` | 129 | 41,615,127 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-camera-collision-tight-spaces-c94e36` | 151 | 39,935,220 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-drop-pack-voxel-redesign-0f127d` | 139 | 33,995,321 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-new-creatures-50-500-5df0be` | 100 | 30,551,492 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-voxel-box-hexagon-0e78ee` | 129 | 27,378,659 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-mobile-ui-ux-redesign-a90e4d` | 89 | 25,749,269 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-game-optimization-check-77b75e` | 90 | 20,736,391 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-mobile-double-click-creature-actions-3b7a23` | 81 | 17,820,118 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-chest-inventory-overflow-d70159` | 83 | 16,901,847 |
| Claude | `D--Code-GameDev-survival-craft--claude-worktrees-treasure-map-read` | 92 | 16,844,193 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-combat-mode-hud-removal-fbae2b` | 82 | 15,603,765 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-camera-systems-tune-2e474c` | 64 | 10,942,204 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-game-currency-item-purchase-6cb0ed` | 51 | 8,041,385 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-project-token-usage-f63569` | 33 | 5,964,700 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-hespers-hut-map-marker-745e65` | 37 | 5,627,032 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-hungry-knuth-4349b5` | 31 | 5,467,119 |
| Codex | `01a23aa5-b061-71b1-83d9-86161dfe3b3d` | 242 | 55,930,106 |
| Codex | `01a23658-5263-78f3-8461-b962671aa011` | 239 | 35,316,226 |
| Codex | `01a224de-274d-7f12-95fc-770b99a730e7` | 169 | 24,598,318 |
| Codex | `01a21f85-ee26-7601-ba2d-cc6342bdfc79` | 164 | 24,309,865 |
| Codex | `01a23658-14cc-7911-8dc1-962bb278b27f` | 163 | 24,038,500 |
| Codex | `01a23af6-bc38-70c1-ba26-e5166dc77769` | 111 | 17,328,676 |
| Codex | `01a225ad-07fc-7511-9ae5-2be032f3382b` | 105 | 16,462,337 |
| Codex | `01a23ae6-5b2a-79d0-8312-01eeada63bed` | 116 | 16,348,178 |
| Codex | `01a23afa-3a44-7af2-8039-e6411480bb09` | 62 | 9,414,789 |
| Codex | `01a220e0-6d4e-7813-8b8c-5fd2e2da5200` | 62 | 6,540,075 |
| Codex | `01a23a20-9f20-7231-a88b-a6f669ac55ed` | 32 | 3,791,129 |
| Codex | `01a21cc2-df33-7ab3-9b78-5ead9aa64ed4` | 54 | 3,716,101 |
| Codex | `01a23659-85ca-7843-a32f-8416e8cb48f2` | 20 | 1,746,376 |
| Codex | `01a23b28-a634-77f3-8de2-019e7222abdb` | 19 | 1,221,739 |
| Codex | `01a21ccd-1c53-7311-b853-66a4cdc96431` | 10 | 1,083,077 |
| Codex | `01a21ccd-2fb0-73a3-abc8-f0f439202f57` | 9 | 1,031,737 |
| Codex | `01a23659-9436-71a0-9c16-f34aab096489` | 12 | 840,563 |
| Codex | `01a21ccd-039f-7f40-b1fa-0d520dcf68b6` | 8 | 822,159 |
| Codex | `01a23659-6fc3-76e2-8e67-fdc5a89ad1ed` | 11 | 791,064 |
| Codex | `01a225e5-d204-7182-88ad-fa1ba93bc041` | 10 | 545,895 |
| Codex | `01a23e8d-6aba-71d0-b8c5-4ed12733b0e5` | 10 | 408,374 |
| Codex | `01a23b07-ec0e-7262-9a70-c386a547ba44` | 9 | 386,484 |
| Codex | `01a224bb-6b36-7f72-9724-45048c9b3d2c` | 10 | 352,310 |
| Codex | `01a21cc2-148f-7223-9322-8e2844dc7985` | 8 | 277,330 |
| Codex | `01a2365c-e628-7ea3-895b-a04074190fc2` | 5 | 181,105 |
| Codex | `01a23af1-4a9d-74b3-8c5d-e2372c5a7d3f` | 4 | 127,085 |
| Codex | `01a23b2e-fdd2-7cf1-8aa2-65a711608a0a` | 4 | 112,694 |
| Codex | `01a23903-6399-7980-b335-89578cb7a4fd` | 3 | 86,245 |
| Codex | `01a225b1-b36e-72a2-ad0d-f69b3a1cab38` | 3 | 77,816 |

## Coverage and counting

- Claude: 281 transcript files in 37 project folders; 14,751 unique model replies, including 2,035 subagent replies.
- Codex: 29 rollout files, 29 unique sessions, and 1,674 usage events, including 126 subagent events.
- Codex reasoning output reported: 268,468 tokens (not added to total a second time).
- Claude cache writes: 9,865,728 five-minute and 38,078,408 one-hour tokens; the combined cache-write field remains authoritative.
- Claude streamed reply fragments are deduplicated by message/request ID, retaining the maximum reported counters for each reply.
- Codex repeated cumulative counters are ignored. Each distinct usage event contributes its last-request usage; copied historical events are deduplicated by timestamp and cumulative counters across rollouts.
- Codex project membership comes from original cwd/repository metadata in the local app database or rollout metadata, so this includes chats that later used visualization folders.
- Claude source: `~/.claude/projects/*survival-craft*`; Codex sources: `$CODEX_HOME/sessions`, `$CODEX_HOME/archived_sessions`, and read-only project metadata in `state_5.sqlite`.
- Incomplete or malformed JSON lines skipped: Claude 0, Codex 0.
- Missing/deleted local transcripts, cloud-only sessions, image-generation/tool billing, and providers without local usage records cannot be recovered here. Image-generation costs are not inferred from chat tokens.
- Dollar figures use the explicit pricing scenarios above; subscription billing is not established by these logs. The earlier Claude-only estimate is retained below as historical context.

## Refresh

Run from the repository root:

```powershell
python scripts/project-token-usage.py
```

Override source locations with `--codex-home` and `--claude-projects` if needed. The script reads transcripts locally and writes aggregate numbers only.

## Historical Claude-only snapshot

Retained from the original report; these figures and prices are not the refreshed totals above.

### Original Claude-only report

Snapshot taken **2026-12-04**, covering **2026-11-27 → 2026-12-04**.

**Total: ~4.42 billion tokens ≈ $1,545 at Claude API list prices.**

This is what the same work would cost billed per token on the API. On a
Claude subscription plan the work is covered by the plan's usage limits, so
this is not an invoice — it is a measure of how much model work went into the
project.

#### Where the numbers come from

- Every Claude Code session transcript for this project on this computer
  (`~/.claude/projects/*survival-craft*`): 82 sessions and 200 subagent runs
  across 38 worktree folders, 14,326 model replies.
- Each reply is counted once (Claude Code writes one reply over several
  transcript lines; they are de-duplicated by message and request id).
- Cloud sessions are **not** included — their transcripts are not stored
  locally.
- Every reply ran at standard speed (no fast mode).

#### Prices used ($ per million tokens)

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

#### Totals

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

#### By model

| Model | Replies | Output tokens | Cache reads | Cost |
| --- | ---: | ---: | ---: | ---: |
| Opus 5.5 | 10,568 | 9.8 M | 3.01 B | $1,030.78 |
| Fable 5.2 | 2,070 | 2.9 M | 873 M | $433.10 |
| Sonnet 5.5 | 1,539 | 1.5 M | 457 M | $79.60 |
| Haiku 5.5 | 149 | 0.1 M | 14.5 M | $1.13 |

#### Main sessions vs subagents

| | Replies | Cost |
| --- | ---: | ---: |
| Main sessions | 12,317 | $1,423.73 |
| Subagents | 2,009 | $120.88 |

#### By day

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

#### By session / worktree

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

#### What drives the cost

- **Long sessions.** Every turn re-reads the whole conversation from cache, so
  cost grows with session length. The main checkout's sessions alone are 65%
  of the bill.
- **Opus 5.5 is the workhorse** at two-thirds of the cost. Fable 5.2 costs
  twice Opus per token on input and output and was used for about 15% of
  replies, yet it is 28% of the cost.
- **Subagents are cheap** — 14% of replies for 8% of the cost — because they
  start with a short context.
