# Emberglade — project token usage

Snapshot: **2026-12-05 08:52 Asia/Manila**.

**Locally recorded total: 5,843,714,857 tokens** across Claude Code and Codex — **$2,055.08** Standard API / **$4,110.16** Fast/Priority API (current-rate estimate).

Usage dates: **2026-11-27 → 2026-12-04**.

This is a local transcript snapshot, not an account-wide bill or a complete cloud-usage export. It includes available project worktrees, archived Codex rollouts, and subagent records. The current running chat is counted only through its latest persisted usage event.

## Totals by provider

| Provider | Input | Cache reads | Cache writes | Output | Total tokens | Standard USD | Fast USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Claude | 40,840 | 5,510,957,624 | 60,548,223 | 18,179,807 | **5,589,726,494** | $1,958.55 | $3,917.09 |
| Codex | 253,267,255 | 247,662,976 | 0 | 721,108 | **253,988,363** | $96.53 | $193.07 |
| **Combined** | — | — | — | — | **5,843,714,857** | **$2,055.08** | **$4,110.16** |

## Dollar costing (USD)

**Current-rate API-equivalent estimate, not an invoice.** Both scenarios price the same measured tokens; the logs do not establish actual subscription charges or the served speed tier for every request. Rates checked 2026-12-04.

| Provider | Standard API estimate | Fast / priority API estimate | Unpriced tokens |
| --- | ---: | ---: | ---: |
| Claude | $1,958.55 | $3,917.09 | 0 |
| Codex | $96.53 | $193.07 | 127,085 |
| **Priced subtotal** | **$2,055.08** | **$4,110.16** | 127,085 |

The subtotal excludes automatic-review/unknown models without published rates, cloud-only usage, image generation, tools, taxes, and discounts. It is not the complete billed project cost.

### Cost breakdown by token type

| Token category | Standard USD | Fast USD | Share of cost |
| --- | ---: | ---: | ---: |
| Fresh input | $17.89 | $35.78 | 0.9% |
| Cache reads | $1,121.52 | $2,243.05 | 54.6% |
| Cache writes | $496.25 | $992.51 | 24.1% |
| Output | $419.41 | $838.83 | 20.4% |
| **Priced subtotal** | **$2,055.08** | **$4,110.16** | **100.0%** |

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
| Claude | claude-fable-5-2 | 2,166 | 909,731,683 | $451.74 | $903.49 |
| Claude | claude-haiku-5-5 | 152 | 15,827,429 | $1.14 | $2.28 |
| Claude | claude-opus-5-5 | 15,572 | 4,199,826,497 | $1,426.06 | $2,852.12 |
| Claude | claude-sonnet-5-5 | 1,539 | 464,340,885 | $79.60 | $159.20 |
| Codex | codex-auto-review | 4 | 127,085 | Unpriced | Unpriced |
| Codex | gpt-5.6-sol | 715 | 104,076,092 | $54.97 | $109.94 |
| Codex | gpt-6-astra | 76 | 7,643,123 | $10.23 | $20.46 |
| Codex | gpt-6-luna | 351 | 48,849,868 | $0.70 | $1.41 |
| Codex | gpt-6.1-sol | 274 | 73,480,568 | $17.83 | $35.67 |
| Codex | gpt-6.2-astra | 210 | 16,252,519 | $11.67 | $23.34 |
| Codex | gpt-6.2-sol | 48 | 3,559,108 | $1.12 | $2.25 |

## By day (Asia/Manila)

| Day | Claude tokens | Codex tokens | Combined tokens | Claude USD | Codex USD | Standard USD | Fast USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-11-27 | 269,639,884 | 0 | 269,639,884 | $110.25 | $0.00 | $110.25 | $220.50 |
| 2026-11-28 | 316,827,073 | 6,540,075 | 323,367,148 | $157.31 | $4.70 | $162.01 | $324.02 |
| 2026-11-29 | 1,207,924,836 | 42,036,676 | 1,249,961,512 | $435.15 | $22.76 | $457.90 | $915.80 |
| 2026-11-30 | 1,383,792,296 | 0 | 1,383,792,296 | $406.20 | $0.00 | $406.20 | $812.40 |
| 2026-12-01 | 74,457,647 | 0 | 74,457,647 | $21.77 | $0.00 | $21.77 | $43.54 |
| 2026-12-02 | 400,341,149 | 21,607,277 | 421,948,426 | $120.88 | $10.90 | $131.77 | $263.55 |
| 2026-12-03 | 387,090,385 | 101,395,633 | 488,486,018 | $146.75 | $34.47 | $181.21 | $362.42 |
| 2026-12-04 | 1,549,653,224 | 82,408,702 | 1,632,061,926 | $560.25 | $23.71 | $583.96 | $1,167.92 |
| **Total** | **5,589,726,494** | **253,988,363** | **5,843,714,857** | **$1,958.55** | **$96.53** | **$2,055.08** | **$4,110.16** |

## Local workspaces and sessions

Claude rows group main and subagent replies by project/worktree folder; Codex rows identify individual sessions. Folder names are local transcript folder identifiers, not additional projects.

| Provider | Workspace folder / session ID | Usage records | Total tokens | Standard USD | Fast USD |
| --- | --- | ---: | ---: | ---: | ---: |
| Claude | `D--Code-GameDev-survival-craft` | 11,302 | 3,188,864,947 | $1,161.44 | $2,322.89 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-castle-village-scaling-4a54fd` | 348 | 212,270,156 | $63.17 | $126.33 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-game-storyline-exploration-6c9e3d` | 530 | 164,850,414 | $46.34 | $92.68 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-instagram-reel-review-ae8861` | 587 | 154,771,805 | $53.84 | $107.68 |
| Claude | `D--Code-GameDev-survival-craft--claude-worktrees-quest-ranks-guilds` | 311 | 140,222,777 | $39.58 | $79.16 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-objective-heyrovsky-5e9e1a` | 258 | 115,876,986 | $38.93 | $77.87 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-emberglade-skills-effects-56b1fe` | 422 | 104,147,055 | $35.07 | $70.13 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-npc-hover-stats-e45b56` | 273 | 94,902,162 | $27.42 | $54.84 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-adventurer-rank-promotion-ex-856905` | 257 | 87,476,154 | $30.11 | $60.22 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-meteor-skill-series-dc4c62` | 348 | 87,050,401 | $28.29 | $56.58 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-monster-combat-skills-1383bb` | 209 | 84,724,800 | $26.04 | $52.09 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-dungeon-item-bugs-267edf` | 341 | 82,326,046 | $25.85 | $51.71 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-job-quest-navigation-655e94` | 203 | 70,284,391 | $20.68 | $41.36 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-plane-landing-f-key-1138c3` | 174 | 69,076,119 | $20.94 | $41.88 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-mobile-responsiveness-skill-wheel-481fc9` | 276 | 68,799,029 | $21.59 | $43.18 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-game-arena-location-532942` | 237 | 58,118,888 | $19.31 | $38.62 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-creature-raid-mechanics-77b483` | 191 | 55,473,106 | $17.80 | $35.60 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-obsidian-vault-context-31cf63` | 227 | 53,213,519 | $22.21 | $44.42 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-watering-plants-mobile-909157` | 171 | 51,181,968 | $15.81 | $31.62 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-voxel-art-creation-5cdc56` | 187 | 48,860,236 | $25.98 | $51.96 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-combat-testing-playground-52a17e` | 202 | 48,432,609 | $17.67 | $35.34 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-giant-creatures-physics-f09bba` | 163 | 48,153,707 | $15.71 | $31.41 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-castle-soldiers-npc-mechanics-4fac03` | 129 | 41,615,127 | $14.09 | $28.19 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-camera-collision-tight-spaces-c94e36` | 151 | 39,935,220 | $13.07 | $26.13 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-starfall-runic-circle-stars-752ebc` | 166 | 39,794,383 | $11.83 | $23.67 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-ex-armor-quests-tier-filters-a84995` | 132 | 34,641,959 | $10.50 | $21.00 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-drop-pack-voxel-redesign-0f127d` | 139 | 33,995,321 | $10.77 | $21.54 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-new-creatures-50-500-5df0be` | 100 | 30,551,492 | $10.96 | $21.92 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-voxel-box-hexagon-0e78ee` | 129 | 27,378,659 | $12.23 | $24.46 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-mobile-ui-ux-redesign-a90e4d` | 89 | 25,749,269 | $9.64 | $19.28 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-water-overflow-bucket-7dc617` | 104 | 22,781,552 | $7.58 | $15.16 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-game-optimization-check-77b75e` | 90 | 20,736,391 | $7.38 | $14.76 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-journal-hud-design-0ea0c5` | 90 | 18,199,254 | $6.38 | $12.76 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-mobile-double-click-creature-actions-3b7a23` | 81 | 17,820,118 | $6.38 | $12.77 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-chest-inventory-overflow-d70159` | 83 | 16,901,847 | $5.85 | $11.71 |
| Claude | `D--Code-GameDev-survival-craft--claude-worktrees-treasure-map-read` | 92 | 16,844,193 | $8.22 | $16.44 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-combat-mode-hud-removal-fbae2b` | 82 | 15,603,765 | $5.39 | $10.78 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-instagram-reel-review-1d0e68` | 64 | 15,291,938 | $10.46 | $20.92 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-emberglade-world-lore-fc7218` | 65 | 11,873,345 | $4.64 | $9.27 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-camera-systems-tune-2e474c` | 64 | 10,942,204 | $3.85 | $7.71 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-skill-animation-sword-knockback-28c3f8` | 59 | 10,808,794 | $4.19 | $8.38 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-coal-placement-arena-entry-62bc9f` | 62 | 10,436,783 | $3.92 | $7.83 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-game-currency-item-purchase-6cb0ed` | 51 | 8,041,385 | $2.93 | $5.87 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-project-token-usage-f63569` | 33 | 5,964,700 | $2.81 | $5.61 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-hespers-hut-map-marker-745e65` | 37 | 5,627,032 | $2.41 | $4.82 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-hungry-knuth-4349b5` | 31 | 5,467,119 | $2.77 | $5.55 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-new-session-21d14c` | 35 | 5,309,598 | $2.28 | $4.57 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-heros-descent-skill-control-80f549` | 29 | 4,911,342 | $2.38 | $4.76 |
| Claude | `D--Code-GWD-idealife-idealife-front--claude-survival-craft-asd-ste-100-integration-8e768a` | 25 | 3,426,429 | $1.85 | $3.70 |
| Codex | `01a23aa5-b061-71b1-83d9-86161dfe3b3d` | 281 | 70,211,125 | $25.64 | $51.28 |
| Codex | `01a23658-5263-78f3-8461-b962671aa011` | 239 | 35,316,226 | $19.14 | $38.28 |
| Codex | `01a224de-274d-7f12-95fc-770b99a730e7` | 169 | 24,598,318 | $13.06 | $26.12 |
| Codex | `01a23658-14cc-7911-8dc1-962bb278b27f` | 163 | 24,038,500 | $11.84 | $23.67 |
| Codex | `01a23af6-bc38-70c1-ba26-e5166dc77769` | 111 | 17,328,676 | $0.23 | $0.46 |
| Codex | `01a225ad-07fc-7511-9ae5-2be032f3382b` | 105 | 16,462,337 | $8.51 | $17.02 |
| Codex | `01a23ae6-5b2a-79d0-8312-01eeada63bed` | 116 | 16,348,178 | $0.22 | $0.43 |
| Codex | `01a23e8d-6aba-71d0-b8c5-4ed12733b0e5` | 93 | 14,195,745 | $2.17 | $4.34 |
| Codex | `01a23afa-3a44-7af2-8039-e6411480bb09` | 62 | 9,414,789 | $0.14 | $0.27 |
| Codex | `01a220e0-6d4e-7813-8b8c-5fd2e2da5200` | 62 | 6,540,075 | $4.70 | $9.40 |
| Codex | `01a23ff8-5446-7e10-9632-ce7e64409dde` | 67 | 4,646,425 | $2.82 | $5.65 |
| Codex | `01a24000-037a-7611-ae97-ee701a0ce0c0` | 57 | 4,366,129 | $3.00 | $5.99 |
| Codex | `01a23a20-9f20-7231-a88b-a6f669ac55ed` | 32 | 3,791,129 | $2.12 | $4.25 |
| Codex | `01a23659-85ca-7843-a32f-8416e8cb48f2` | 20 | 1,746,376 | $0.45 | $0.89 |
| Codex | `01a23b28-a634-77f3-8de2-019e7222abdb` | 19 | 1,221,739 | $0.03 | $0.05 |
| Codex | `01a23659-9436-71a0-9c16-f34aab096489` | 12 | 840,563 | $0.29 | $0.59 |
| Codex | `01a23659-6fc3-76e2-8e67-fdc5a89ad1ed` | 11 | 791,064 | $0.33 | $0.65 |
| Codex | `01a225e5-d204-7182-88ad-fa1ba93bc041` | 10 | 545,895 | $0.51 | $1.02 |
| Codex | `01a23b07-ec0e-7262-9a70-c386a547ba44` | 9 | 386,484 | $0.01 | $0.02 |
| Codex | `01a224bb-6b36-7f72-9724-45048c9b3d2c` | 10 | 352,310 | $0.55 | $1.11 |
| Codex | `01a23fa5-c979-7a42-a666-3a16773905b4` | 11 | 261,335 | $0.38 | $0.76 |
| Codex | `01a2365c-e628-7ea3-895b-a04074190fc2` | 5 | 181,105 | $0.06 | $0.12 |
| Codex | `01a23af1-4a9d-74b3-8c5d-e2372c5a7d3f` | 4 | 127,085 | Unpriced | Unpriced |
| Codex | `01a23b2e-fdd2-7cf1-8aa2-65a711608a0a` | 4 | 112,694 | $0.00 | $0.01 |
| Codex | `01a23903-6399-7980-b335-89578cb7a4fd` | 3 | 86,245 | $0.21 | $0.43 |
| Codex | `01a225b1-b36e-72a2-ad0d-f69b3a1cab38` | 3 | 77,816 | $0.12 | $0.24 |

## Coverage and counting

- Claude: 308 transcript files in 54 project folders; 19,429 unique model replies, including 2,736 subagent replies.
- Codex: 26 rollout files, 26 unique sessions, and 1,678 usage events, including 99 subagent events.
- Codex reasoning output reported: 260,488 tokens (not added to total a second time).
- Claude cache writes: 12,800,437 five-minute and 47,747,786 one-hour tokens; the combined cache-write field remains authoritative.
- Claude streamed reply fragments are deduplicated by message/request ID, retaining the maximum reported counters for each reply.
- Codex repeated cumulative counters are ignored. Each distinct usage event contributes its last-request usage; copied historical events are deduplicated by timestamp and cumulative counters across rollouts.
- Codex project membership comes from original cwd/repository metadata in the local app database or rollout metadata, so this includes chats that later used visualization folders.
- Claude source: `~/.claude/projects/*survival-craft*`; Codex sources: `$CODEX_HOME/sessions`, `$CODEX_HOME/archived_sessions`, and read-only project metadata in `state_5.sqlite`.
- Incomplete or malformed JSON lines skipped: Claude 2, Codex 0.
- Missing/deleted local transcripts, cloud-only sessions, image-generation/tool billing, and providers without published API list rates or local usage records cannot be recovered here. Image-generation costs are not inferred from chat tokens.
- Dollar figures use the explicit pricing scenarios above; subscription billing is not established by these logs. The earlier Claude-only estimate is retained below as historical context.

## Refresh

Run from the repository root:

```powershell
npm run token-usage
```

Or invoke directly with custom transcript paths:

```powershell
node scripts/reporting/project-token-usage.mjs --codex-home D:/Code/GWD/codex-home --output docs/token-usage.md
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
