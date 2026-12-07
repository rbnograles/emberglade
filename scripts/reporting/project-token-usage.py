"""Refresh the local Claude/Codex usage snapshot without publishing transcript content."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta
from decimal import Decimal
import json
import os
from pathlib import Path
import sqlite3

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--codex-home', type=Path, default=Path(os.environ.get('CODEX_HOME', 'D:/Code/GWD/codex-home')))
parser.add_argument('--claude-projects', type=Path, default=Path.home() / '.claude/projects')
parser.add_argument('--output', type=Path, default=Path('docs/token-usage.md'))
args = parser.parse_args()
manila = timezone(timedelta(hours=8))
snapshot = datetime.now(timezone.utc)
models, days = defaultdict(Counter), defaultdict(Counter)
totals = defaultdict(Counter)
groups = defaultdict(Counter)
timestamps = []
sessions = defaultdict(set)
files = Counter()
malformed = Counter()

# USD per million tokens, verified 2026-12-04 against the official pricing pages
# linked in the report. These are current-rate scenarios, not historical invoices.
# Fields: fresh input, cache read, output, short cache write, long cache write.
PRICES = {
    'claude-opus-5-5': (4, .2, 20, 5, 8),
    'claude-fable-5-2': (8, .2, 40, 10, 16),
    'claude-sonnet-5-5': (2, .1, 10, 2.5, 4),
    'claude-haiku-5-5': (.1, .01, .5, .125, .2),
    'gpt-5.6-sol': (4, .4, 20, 5, 10),
    'gpt-6-astra': (10, 1, 50, 12.5, 25),
    'gpt-6-luna': (.1, .01, .5, .125, .25),
    'gpt-6.1-sol': (2, .1, 10, 2.5, 5),
    'gpt-6.2-astra': (8, .4, 40, 10, 20),
    'gpt-6.2-sol': (2, .1, 10, 2.5, 5),
}

def price_usage(provider, model, u):
    if model not in PRICES:
        return {'unpriced_tokens': u['total']}
    inp, read, out, short_write, long_write = map(lambda n: Decimal(str(n)), PRICES[model])
    if provider == 'Claude':
        prompt = u['input'] + u['cached'] + u['write']
        multiplier = 5 if model == 'claude-haiku-5-5' and prompt > 100000 else 1
        unknown_write = max(0, u['write'] - u['write_5m'] - u['write_1h'])
        cost = (u['input']*inp + u['cached']*read + (u['write_5m']+unknown_write)*short_write + u['write_1h']*long_write + u['output']*out)*multiplier
    else:
        long_context = u['input'] > 272000
        input_multiplier, output_multiplier = (2, Decimal('1.5')) if long_context else (1, 1)
        cost = ((u['input']-u['cached'])*inp + u['cached']*read + u['write']*short_write)*input_multiplier + u['output']*out*output_multiplier
    return {'standard_micro_usd': cost, 'fast_micro_usd': cost*2, 'priced_tokens': u['total']}

def records(path, provider):
    with path.open(encoding='utf-8', errors='replace') as stream:
        for line in stream:
            try:
                yield json.loads(line)
            except (ValueError, TypeError):
                malformed[provider] += 1

def project_path(value):
    return 'survival-craft' in str(value).lower().replace('\\', '/')

def add(provider, model, stamp, usage, subagent=False, group=''):
    amounts = Counter(usage)
    assert all(v >= 0 for v in amounts.values())
    assert amounts['cached'] <= amounts['input'] if provider == 'Codex' else True
    amounts.update(price_usage(provider, model, amounts))
    amounts['events'] = 1
    amounts['subagent_events'] = int(subagent)
    totals[provider].update(amounts)
    groups[(provider, group)].update(amounts)
    models[(provider, model)].update(amounts)
    day = 'Unknown'
    if stamp:
        dt = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
        day = dt.astimezone(manila).date().isoformat()
        timestamps.append(dt)
    days[(day, provider)].update(amounts)

# Resolve project association using the app's original cwd/repository metadata,
# even when a task later moves to a visualization directory.
associated = set()
db = args.codex_home / 'state_5.sqlite'
if db.exists():
    with sqlite3.connect(db.resolve().as_uri() + '?mode=ro', uri=True) as conn:
        for thread_id, cwd, origin in conn.execute('select id,cwd,git_origin_url from threads'):
            if project_path(cwd) or 'rbnograles/emberglade' in (origin or '').lower():
                associated.add(thread_id)

codex_seen = set()
for folder in ['sessions', 'archived_sessions']:
    for path in sorted((args.codex_home / folder).rglob('*.jsonl')):
        meta = None
        for row in records(path, 'Codex'):
            if row.get('type') == 'session_meta':
                meta = row.get('payload', {})
                break
        if not meta or not (meta.get('id') in associated or project_path(meta.get('cwd'))):
            continue
        files['Codex'] += 1
        session_id = meta.get('id', str(path))
        sessions['Codex'].add(session_id)
        source = meta.get('source', {})
        subagent = isinstance(source, dict) and 'subagent' in source
        model = 'Unspecified in log'
        previous = None
        for row in records(path, 'Codex'):
            payload = row.get('payload') or {}
            if row.get('type') == 'turn_context':
                model = payload.get('model', model)
            if row.get('type') != 'event_msg' or payload.get('type') != 'token_count':
                continue
            info = payload.get('info') or {}
            total = info.get('total_token_usage')
            last = info.get('last_token_usage')
            if not total or not last:
                continue
            current = tuple(total.get(k, 0) for k in ['input_tokens', 'output_tokens', 'total_tokens'])
            if current == previous:
                continue
            previous = current
            # Forks can copy complete historical event records. Count an identical
            # timestamp + counters only once across active and archived rollouts.
            signature = (row.get('timestamp'), json.dumps(total, sort_keys=True))
            if signature in codex_seen:
                continue
            codex_seen.add(signature)
            inp, out = last.get('input_tokens', 0), last.get('output_tokens', 0)
            add('Codex', model, row.get('timestamp'), {
                'input': inp, 'cached': last.get('cached_input_tokens', 0),
                'output': out, 'reasoning': last.get('reasoning_output_tokens', 0),
                'write': last.get('cache_write_input_tokens', 0),
                'total': last.get('total_tokens', inp + out),
            }, subagent, session_id)

claude_replies = {}
claude_folders = set()
for folder in args.claude_projects.iterdir():
    if not folder.is_dir() or not project_path(folder):
        continue
    for path in sorted(folder.rglob('*.jsonl')):
        files['Claude'] += 1
        claude_folders.add(folder.name)
        for row in records(path, 'Claude'):
            msg = row.get('message') or {}
            usage = msg.get('usage')
            if row.get('type') != 'assistant' or not usage or msg.get('model') == '<synthetic>':
                continue
            key = (msg.get('id'), row.get('requestId'))
            if not key[0]:
                key = (str(path), row.get('uuid'))
            item = claude_replies.setdefault(key, {
                'usage': Counter(), 'model': msg.get('model', 'Unknown'),
                'timestamp': row.get('timestamp'), 'session': row.get('sessionId', path.stem),
                'subagent': bool(row.get('isSidechain')) or 'subagents' in path.parts,
                'path': str(path),
                'folder': folder.name,
            })
            cache = usage.get('cache_creation') or {}
            values = {
                'input': usage.get('input_tokens', 0),
                'cached': usage.get('cache_read_input_tokens', 0),
                'write': usage.get('cache_creation_input_tokens', 0),
                'write_1h': cache.get('ephemeral_1h_input_tokens', 0),
                'write_5m': cache.get('ephemeral_5m_input_tokens', 0),
                'output': usage.get('output_tokens', 0),
            }
            for k, value in values.items():
                item['usage'][k] = max(item['usage'][k], value or 0)
for item in claude_replies.values():
    u = item['usage']
    u['total'] = sum(u[k] for k in ['input', 'cached', 'write', 'output'])
    sessions['Claude'].add(item['path'])
    add('Claude', item['model'], item['timestamp'], u, item['subagent'], item['folder'])

fmt = lambda n: f'{n:,}'
money = lambda n: f'${Decimal(n)/Decimal(1000000):,.2f}'
combined = sum(u['total'] for u in totals.values())
lines = [
    '# Emberglade — project token usage', '',
    f'Snapshot: **{snapshot.astimezone(manila):%Y-%m-%d %H:%M} Asia/Manila**.', '',
    f'**Locally recorded total: {fmt(combined)} tokens** across Claude Code and Codex.', '',
    f'Usage dates: **{min(timestamps).astimezone(manila):%Y-%m-%d} → {max(timestamps).astimezone(manila):%Y-%m-%d}**.', '',
    'This is a local transcript snapshot, not an account-wide bill or a complete cloud-usage export. '
    'It includes available project worktrees, archived Codex rollouts, and subagent records. '
    'The current running chat is counted only through its latest persisted usage event.', '',
    '## Totals by provider', '',
    '| Provider | Input | Cache reads | Cache writes | Output | Total |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
]
for provider in ['Claude', 'Codex']:
    u = totals[provider]
    lines.append(f'| {provider} | {fmt(u["input"])} | {fmt(u["cached"])} | {fmt(u["write"])} | {fmt(u["output"])} | **{fmt(u["total"])}** |')
lines += ['', '## Dollar costing (USD)', '',
          '**Current-rate API-equivalent estimate, not an invoice.** Both scenarios price the same measured tokens; the logs do not establish actual subscription charges or the served speed tier for every request. Rates checked 2026-12-04.', '',
          '| Provider | Standard API estimate | Fast / priority API estimate | Unpriced tokens |',
          '| --- | ---: | ---: | ---: |']
for provider in ['Claude', 'Codex']:
    u = totals[provider]
    lines.append(f'| {provider} | {money(u["standard_micro_usd"])} | {money(u["fast_micro_usd"])} | {fmt(u["unpriced_tokens"])} |')
lines.append(f'| **Priced subtotal** | **{money(sum(u["standard_micro_usd"] for u in totals.values()))}** | **{money(sum(u["fast_micro_usd"] for u in totals.values()))}** | {fmt(sum(u["unpriced_tokens"] for u in totals.values()))} |')
lines += ['', 'The subtotal excludes automatic-review/unknown models without published rates, cloud-only usage, image generation, tools, taxes, and discounts. It is not the complete billed project cost.', '',
          '### Rates used (USD per million tokens)', '',
          '| Logged model | Fresh input | Cache read | Output | Cache write (short) | Cache write (long) |',
          '| --- | ---: | ---: | ---: | ---: | ---: |']
for model, rates in PRICES.items():
    lines.append('| '+model+' | '+' | '.join(f'${v:g}' for v in rates)+' |')
lines += ['', '- Claude writes use the recorded 5-minute/1-hour split; unspecified write duration assumes 5 minutes. Haiku prompts above 100,000 input/cache tokens use its 5× rates.',
          '- Codex cached input is subtracted from total input before applying fresh-input rates. Prompts above 272,000 input tokens use 2× input/cache and 1.5× output rates. Any cache writes assume the short write rate.',
          '- Fast/priority is modeled as 2× Standard; it is a scenario, not an assertion that every recorded request used that tier. No reasoning tokens are charged twice.',
          '- Current list rates are applied to all recorded dates, including GPT-5.6 Sol; expired promotions and historical rate changes are not reconstructed.',
          '- Sources: [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [GPT-5.6 legacy rate table](https://platform.openai.com/pricing/), [OpenAI Fast rates and long-context rule](https://openai.com/api-fast-mode/), [GPT-6 Luna rates](https://developers.openai.com/api/docs/models/gpt-6-luna), and [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing).', '']
lines += ['', '**Column semantics differ:** Claude input is fresh input; its cache reads/writes are additional input categories. '
          'Codex input already includes cached input, so its cache columns are informational subsets and must not be added again. '
          'Codex total uses the reported `last_token_usage.total_tokens`; reasoning output is reported separately below and is not added again.', '',
          '## By model', '', '| Provider | Logged model | Usage records | Total tokens | Standard USD | Fast USD |', '| --- | --- | ---: | ---: | ---: | ---: |']
for (provider, model), u in sorted(models.items()):
    priced = u['priced_tokens'] > 0
    lines.append(f'| {provider} | {model} | {fmt(u["events"])} | {fmt(u["total"])} | {money(u["standard_micro_usd"]) if priced else "Unpriced"} | {money(u["fast_micro_usd"]) if priced else "Unpriced"} |')
lines += ['', '## By day (Asia/Manila)', '', '| Day | Claude tokens | Codex tokens | Combined |', '| --- | ---: | ---: | ---: |']
for day in sorted({day for day, _ in days}):
    c, x = days[(day, 'Claude')]['total'], days[(day, 'Codex')]['total']
    lines.append(f'| {day} | {fmt(c)} | {fmt(x)} | {fmt(c+x)} |')
lines += ['', '## Local workspaces and sessions', '',
          'Claude rows group main and subagent replies by project/worktree folder; Codex rows identify individual sessions. '
          'Folder names are local transcript folder identifiers, not additional projects.', '',
          '| Provider | Workspace folder / session ID | Usage records | Total tokens |',
          '| --- | --- | ---: | ---: |']
for (provider, group), u in sorted(groups.items(), key=lambda item: (item[0][0], -item[1]['total'])):
    lines.append(f'| {provider} | `{group}` | {fmt(u["events"])} | {fmt(u["total"])} |')
lines += ['', '## Coverage and counting', '',
          f'- Claude: {files["Claude"]} transcript files in {len(claude_folders)} project folders; {fmt(totals["Claude"]["events"])} unique model replies, including {fmt(totals["Claude"]["subagent_events"])} subagent replies.',
          f'- Codex: {files["Codex"]} rollout files, {len(sessions["Codex"])} unique sessions, and {fmt(totals["Codex"]["events"])} usage events, including {fmt(totals["Codex"]["subagent_events"])} subagent events.',
          f'- Codex reasoning output reported: {fmt(totals["Codex"]["reasoning"])} tokens (not added to total a second time).',
          f'- Claude cache writes: {fmt(totals["Claude"]["write_5m"])} five-minute and {fmt(totals["Claude"]["write_1h"])} one-hour tokens; the combined cache-write field remains authoritative.',
          '- Claude streamed reply fragments are deduplicated by message/request ID, retaining the maximum reported counters for each reply.',
          '- Codex repeated cumulative counters are ignored. Each distinct usage event contributes its last-request usage; copied historical events are deduplicated by timestamp and cumulative counters across rollouts.',
          '- Codex project membership comes from original cwd/repository metadata in the local app database or rollout metadata, so this includes chats that later used visualization folders.',
          '- Claude source: `~/.claude/projects/*survival-craft*`; Codex sources: `$CODEX_HOME/sessions`, `$CODEX_HOME/archived_sessions`, and read-only project metadata in `state_5.sqlite`.',
          f'- Incomplete or malformed JSON lines skipped: Claude {malformed["Claude"]}, Codex {malformed["Codex"]}.',
          '- Missing/deleted local transcripts, cloud-only sessions, image-generation/tool billing, and providers without local usage records cannot be recovered here. Image-generation costs are not inferred from chat tokens.',
          '- Dollar figures use the explicit pricing scenarios above; subscription billing is not established by these logs. The earlier Claude-only estimate is retained below as historical context.', '',
          '## Refresh', '', 'Run from the repository root:', '', '```powershell', 'python scripts/reporting/project-token-usage.py', '```', '',
          'Override source locations with `--codex-home` and `--claude-projects` if needed. The script reads transcripts locally and writes aggregate numbers only.', '']
historical_marker = '## Historical Claude-only snapshot'
old = args.output.read_text(encoding='utf-8') if args.output.exists() else ''
historical = old.split(historical_marker, 1)[1].strip() if historical_marker in old else old.strip()
disclaimer = 'Retained from the original report; these figures and prices are not the refreshed totals above.'
while historical.startswith(disclaimer):
    historical = historical[len(disclaimer):].lstrip()
historical = historical.replace('# Emberglade — Claude token usage and cost', '### Original Claude-only report').replace('\n## ', '\n#### ')
if historical:
    lines += [historical_marker, '', disclaimer, '', historical]
args.output.write_text('\n'.join(lines) + '\n', encoding='utf-8')
print(json.dumps({'total_tokens': combined, 'providers': totals, 'files': files, 'models': len(models)}, indent=2, default=str))
