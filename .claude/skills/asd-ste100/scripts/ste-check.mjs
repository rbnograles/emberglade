// Flags text that breaks the ASD-STE100 sentence and word rules in ../SKILL.md.
// Patterns only, not grammar: a flag is a thing to look at, not always a fault.
// node ste-check.mjs [--strict] [--json] <file...>   (no file: reads stdin)
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const json = args.includes('--json');
const files = args.filter((a) => !a.startsWith('--'));

const SWAPS = {
  utilize: 'use', utilise: 'use', 'make use of': 'use', perform: 'do (or the real verb)', 'carry out': 'do',
  conduct: 'do', ensure: 'make sure', 'make certain': 'make sure', 'prior to': 'before', 'subsequent to': 'after',
  'in order to': 'to', commence: 'start', initiate: 'start', terminate: 'stop', cease: 'stop',
  approximately: 'about', additional: 'more', sufficient: 'enough', obtain: 'get', acquire: 'get',
  retrieve: 'get', facilitate: 'let, help', 'in the event that': 'if', 'due to the fact that': 'because',
  'a number of': 'some, many (or the number)', 'at this point in time': 'now', leverage: 'use',
  'figure out': 'find', 'set up': 'install, prepare, make', 'check out': 'examine, look at',
  'get rid of': 'remove', 'kick off': 'start', 'shut down': 'stop', 'end up': '(remove, or name the result)',
  'go ahead and': '(remove)', just: '(remove unless it means "only")', simply: '(remove)',
  basically: '(remove)', actually: '(remove)', 'pretty much': '(remove)',
};
const swapRe = new RegExp(`\\b(${Object.keys(SWAPS).sort((a, b) => b.length - a.length).map((w) => w.replace(/ /g, '\\s+')).join('|')})\\b`, 'gi');
const passiveRe = /\b(is|are|was|were|be|been|being|gets|got)\s+(\w+ly\s+)?(\w+ed|built|made|done|given|taken|shown|seen|known|found|kept|held|left|set|put|sent|run|written|drawn|thrown|broken|chosen|hidden|spawned)\b/i;
const tenseRe = /\b(has|have|had)\s+been\s+\w+ing\b|\bwould\s+have\s+\w+|\b(is|are|was|were)\s+being\s+\w+/i;
const imperativeStart = /^(add|open|press|hold|click|tap|run|stop|start|use|put|make|go|read|write|set|keep|do|don't|do not|remove|find|get|select|move|close|equip|craft|walk|jump|look|check|install|type|save|load|send|change|turn|give|take|wait|let|call|test)\b/i;

// Prose only: drop frontmatter, code fences, tables, inline code, links' URLs and headings' marks.
function prose(text) {
  const out = [];
  let inFence = false;
  text.replace(/\r/g, '').split('\n').forEach((line, i) => {
    if (i === 0 && line === '---') inFence = 'front';
    else if (inFence === 'front') { if (line === '---') inFence = false; return; }
    if (inFence === 'front') return;
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; return; }
    if (inFence || /^\s*\|/.test(line) || /^\s*<!--/.test(line)) return;
    const clean = line.replace(/`[^`]*`/g, 'CODE').replace(/\]\([^)]*\)/g, ']').replace(/^\s*(#+|>|[-*+]|\d+\.)\s*/, '').replace(/\*\*|__/g, '');
    out.push({ line: i + 1, text: clean });
  });
  return out;
}

function sentences(lines) {
  const list = [];
  let buf = '', start = 0;
  const flush = () => { if (buf.trim()) list.push({ line: start, text: buf.trim() }); buf = ''; };
  for (const { line, text } of lines) {
    if (!text.trim()) { flush(); continue; }
    if (!buf) start = line;
    // a list item or heading line is its own unit
    for (const part of text.split(/(?<=[.!?])\s+(?=[A-Z"'(])/)) {
      if (!buf) start = line;
      buf += (buf ? ' ' : '') + part;
      if (/[.!?]["')]?$/.test(part.trim())) flush();
    }
  }
  flush();
  return list;
}

function check(name, text) {
  const flags = [];
  for (const s of sentences(prose(text))) {
    const words = s.text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
    const max = strict || imperativeStart.test(s.text) ? 20 : 25;
    const add = (rule, detail) => flags.push({ file: name, line: s.line, rule, detail, text: s.text.length > 120 ? s.text.slice(0, 117) + '...' : s.text });
    if (words > max) add('length', `${words} words (max ${max})`);
    // quoted text is an example or a name, so only its length counts
    const own = s.text.replace(/"[^"]*"|“[^”]*”/g, 'QUOTE');
    if (/;/.test(own)) add('semicolon', 'split into two sentences');
    if (passiveRe.test(own)) add('passive', `"${own.match(passiveRe)[0]}": name who does it`);
    if (tenseRe.test(own)) add('tense', `"${own.match(tenseRe)[0]}": use a simple tense`);
    for (const m of own.matchAll(swapRe)) add('word', `"${m[0]}" -> ${SWAPS[m[0].toLowerCase().replace(/\s+/g, ' ')]}`);
  }
  return flags;
}

const inputs = files.length ? files.map((f) => [f, readFileSync(f, 'utf8')]) : [['stdin', readFileSync(0, 'utf8')]];
const flags = inputs.flatMap(([n, t]) => check(n, t));
if (json) console.log(JSON.stringify(flags, null, 2));
else {
  for (const f of flags) console.log(`${f.file}:${f.line}  [${f.rule}] ${f.detail}\n    ${f.text}`);
  console.log(`${flags.length} flag${flags.length === 1 ? '' : 's'}${strict ? ' (strict)' : ''}`);
}
process.exitCode = flags.length ? 1 : 0;
