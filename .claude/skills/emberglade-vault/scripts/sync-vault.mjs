#!/usr/bin/env node
// Rebuilds the generated half of the Emberglade context vault from a checkout of the repository:
// one note per repo file (what it does, imports, importers, tests, docs that mention it), folder and
// system maps, the brain canvas and a sync report. Text outside the vault-sync markers is never touched.
//
//   node .claude/skills/emberglade-vault/scripts/sync-vault.mjs              write the vault
//   ... --check                       report drift since the last sync and lint links; write nothing
//   ... --prune                       move notes whose repo file is gone to <base>/Archive
//   ... --vault <dir> --repo <dir>    other locations (default vault: $EMBERGLADE_VAULT, else Ryan's)
//   ... --digest <file.json>          also dump a JSON digest of every source file (for agents)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const git = (args, cwd = REPO) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim();

const CHECK = flag('check');
const PRUNE = flag('prune');
const DIGEST = opt('digest');
const REPO = path.resolve(opt('repo') ?? git(['rev-parse', '--show-toplevel'], process.cwd()));
const CONFIG = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'systems.json'), 'utf8'));
const VAULT = path.resolve(opt('vault') ?? process.env.EMBERGLADE_VAULT ?? CONFIG.vault);
const BASE = CONFIG.base ?? 'Emberglade';
const NOW = new Date();
const TODAY = NOW.toISOString().slice(0, 10);
const NOTES_TAIL = '\n## Notes\n\n_Your own notes go here. A vault sync rewrites everything above this heading and keeps everything below it._\n';
const MANIFEST = `${BASE}/Maps/.vault-sync.json`;

if (!fs.existsSync(VAULT)) {
  console.error(`Vault not found: ${VAULT}`);
  process.exit(1);
}

// ---------- helpers ----------
const read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8').replace(/^﻿/, '');
const lineCount = (t) => (t ? t.split('\n').length - (t.endsWith('\n') ? 1 : 0) : 0);
const sha = (t) => createHash('sha1').update(t).digest('hex').slice(0, 12);
const clean = (s) => String(s ?? '').replace(/[|[\]#^]/g, ' ').replace(/\s+/g, ' ').trim();
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const link = (target, label) => `[[${target}|${clean(label)}]]`;
const num = (n) => n.toLocaleString('en-US');
const yamlStr = (s) => JSON.stringify(String(s ?? ''));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const plainSummary = (s) => String(s ?? '')
  .replace(/^\s*[=\-~*]{3,}\s*|\s*[=\-~*]{3,}\s*$/gm, '')
  .replace(/^\s*#+\s*\w+\s*:?\s*$/gm, '')
  .replace(/^\s*#+\s*/gm, '')
  .replace(/\{@link\s+([^}|\s]+)[^}]*\}/g, '$1')
  .replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/^\s*(What|How|Why|How it works|Overview|Purpose)\s*:\s*/i, '')
  .replace(/^\s*[-*]\s+/, '')
  .trim();
const firstSentence = (s) => {
  const flat = plainSummary(s).replace(/\s+/g, ' ').trim();
  const m = flat.match(/^(.{20,}?[.!?])(\s|$)/);
  const out = m ? m[1] : flat;
  return out.length > 240 ? `${out.slice(0, 237).trimEnd()}...` : out;
};
const globRe = (g) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);
const slug = (s) => s.replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
const idOf = (s) => sha(s).slice(0, 16);

const noteOf = (f) => `${BASE}/Repo/${f}${f.endsWith('.md') ? '' : '.md'}`;
const folderKey = (dir) => (dir === '.' ? 'root' : dir.replace(/\//g, '-'));
const folderNote = (dir) => `${BASE}/Maps/Folder ${folderKey(dir)}.md`;
const systemNote = (name) => `${BASE}/Systems/${name}.md`;
const skillNote = (name) => `${BASE}/Skills/${name}.md`;
const mapNote = (name) => `${BASE}/Maps/${name}.md`;
const hasNote = (f) => entries.has(f) && !['asset', 'dotfile'].includes(entries.get(f).kind);
const fileLink = (f) => link(noteOf(f), entries.get(f)?.title ?? path.posix.basename(f));
// 'clusters' keeps Obsidian's graph view readable: a note links only to files of its own system(s),
// and names files of other systems as plain paths. 'full' links every reference.
const GRAPH = CONFIG.graph ?? 'clusters';
const homeOf = (f) => entries.get(f)?.system ?? entries.get(f)?.systems?.[0] ?? null;
const ref = (from, f) => {
  const home = homeOf(f);
  if (GRAPH === 'full' || (home && [from].flat().includes(home))) return fileLink(f);
  return `\`${f}\`${home ? ` _(${home})_` : ''}`;
};
const refList = (from, paths, extra = () => '') => paths.slice().sort((a, b) => a.localeCompare(b)).map((p) => `- ${ref(from, p)}${extra(p)}`).join('\n');
const mentionRef = (from, m) => (m.path ? ref(from, m.path) : GRAPH === 'full' ? link(m.note, m.label) : m.label);

// ---------- collect files ----------
const listed = git(['ls-files', '--cached', '--others', '--exclude-standard']).split('\n').filter(Boolean);
const repoFiles = [...new Set(listed)].filter((f) => !f.startsWith('.claude/') && !f.startsWith('.agents/') && fs.existsSync(path.join(REPO, f))).sort();
const fileSet = new Set(repoFiles);
const basenameCount = new Map();
for (const f of repoFiles) basenameCount.set(path.posix.basename(f), (basenameCount.get(path.posix.basename(f)) ?? 0) + 1);

const ASSET_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.log', '.vox', '.glb', '.gltf', '.mp3', '.ogg', '.wav', '.txt']);
function kindOf(f) {
  const base = path.posix.basename(f);
  if (/^src\/.*\.(js|mjs|css)$/.test(f)) return 'code';
  if (/^tests\/.*\.js$/.test(f)) return 'test';
  if (/^docs\/.*\.md$/.test(f)) return 'doc';
  if (base.startsWith('.') || base === 'package-lock.json') return 'dotfile';
  if (f.startsWith('assets/') || ASSET_EXT.has(path.posix.extname(f).toLowerCase())) return 'asset';
  return 'project';
}
function layerOf(f) {
  if (f.startsWith('src/')) {
    const parts = f.split('/');
    return parts.length > 2 ? parts[1] : 'app';
  }
  if (f.startsWith('tests/')) return 'tests';
  if (f.startsWith('docs/')) return 'docs';
  return 'project';
}

// ---------- git history ----------
const history = new Map();
{
  const log = git(['log', '--format=%x1e%h%x1f%ad%x1f%s', '--date=short', '--name-only', '--no-renames']);
  for (const chunk of log.split('\x1e').slice(1)) {
    const [head, ...names] = chunk.split('\n');
    const [hash, date, subject] = head.split('\x1f');
    for (const n of names.map((s) => s.trim()).filter(Boolean)) {
      const h = history.get(n);
      if (h) h.commits++;
      else history.set(n, { hash, date, subject, commits: 1 });
    }
  }
}
const BRANCH = git(['rev-parse', '--abbrev-ref', 'HEAD']);
const HEAD = git(['log', '-1', '--format=%h %ad %s', '--date=short']);
const DIRTY = git(['status', '--porcelain']).split('\n').filter(Boolean).length;

// ---------- parsing ----------
function commentBlock(lines, i) {
  const t = lines[i]?.trim() ?? '';
  if (t.startsWith('//')) {
    const out = [];
    while (i < lines.length && lines[i].trim().startsWith('//')) out.push(lines[i++].trim().replace(/^\/\/+\s?/, ''));
    return { text: out.join('\n'), end: i };
  }
  if (t.startsWith('/*')) {
    const out = [];
    while (i < lines.length) {
      const l = lines[i++];
      out.push(l);
      if (l.includes('*/')) break;
    }
    const text = out.join('\n').replace(/^\s*\/\*+!?\s?/, '').replace(/\s*\*+\/\s*$/, '')
      .split('\n').map((l) => l.replace(/^\s*\*\s?/, '')).join('\n');
    return { text, end: i };
  }
  if (t.startsWith('--')) {
    const out = [];
    while (i < lines.length && lines[i].trim().startsWith('--')) out.push(lines[i++].trim().replace(/^--+\s?/, ''));
    return { text: out.join('\n'), end: i };
  }
  return null;
}
const tidy = (s) => s.replace(/^\s*@(fileoverview|file|overview|module|description)\b\s*/gim, '').split('\n').filter((l) => !/^\s*@\w+/.test(l) && !/^\s*eslint|^\s*@ts-|^\s*prettier/i.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();

// The comment that describes a whole module: one at the very top, or a standalone one right after the imports.
function headerComment(text) {
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length && (!lines[i].trim() || lines[i].startsWith('#!'))) i++;
  const top = commentBlock(lines, i);
  if (top && tidy(top.text)) return tidy(top.text);
  let lastImport = -1;
  let early = null; // a comment among the imports, near the top: a file comment that an import was later put above
  i = 0;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) { i++; continue; }
    const c = commentBlock(lines, i);
    if (c) {
      if (!early && i <= 2) early = c;
      i = c.end;
      continue;
    }
    if (/^import\b/.test(t) || /^export\s*(\*|\{)[^=]*\bfrom\b/.test(t) || /^export\s*\{\s*$/.test(t)) {
      while (i < lines.length && !/['"]\s*;?\s*$/.test(lines[i].replace(/\/\/.*$/, '').trim())) i++;
      lastImport = ++i;
      continue;
    }
    break;
  }
  if (lastImport >= 0) {
    i = lastImport;
    while (i < lines.length && !lines[i].trim()) i++;
    const after = commentBlock(lines, i);
    const next = (after && lines[after.end]?.trim()) ?? '';
    // a one-line comment sitting right on a declaration documents that declaration, not the module
    const standalone = !next || /^(export\s+)?(default\s+)?class\b/.test(next) || after?.text.split('\n').length > 1;
    if (after && standalone && tidy(after.text)) return tidy(after.text);
  }
  if (early && tidy(early.text)) return tidy(early.text);
  const classDoc = text.match(/\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*\r?\n\s*export\s+(?:default\s+)?class\s+\w+/);
  if (classDoc) return tidy(classDoc[1].split(/\r?\n/).map((l) => l.replace(/^\s*\*\s?/, '')).join('\n'));
  return '';
}

function inComment(text, idx) {
  const start = text.lastIndexOf('\n', idx - 1) + 1;
  const pre = text.slice(start, idx).trim();
  return pre.startsWith('*') || pre.startsWith('//') || pre.startsWith('/*');
}
const namesOf = (clause) => clause.replace(/[{}]/g, ' ').split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean).join(', ');

function resolveSpec(from, spec) {
  const bare = spec.split('?')[0];
  if (!bare.startsWith('.') && !bare.startsWith('/')) return { external: bare.startsWith('@') ? bare.split('/').slice(0, 2).join('/') : bare.split('/')[0] };
  const p = bare.startsWith('/') ? bare.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(from), bare));
  for (const c of [p, `${p}.js`, `${p}/index.js`]) if (fileSet.has(c)) return { file: c };
  return { missing: p };
}

function parseImports(f, text) {
  const out = [];
  const add = (spec, names, how) => out.push({ ...resolveSpec(f, spec), names, how });
  for (const m of text.matchAll(/\b(import|export)\s+([\w$*\s{},]*?)\s*from\s*['"]([^'"\n]+)['"]/g)) {
    if (!inComment(text, m.index)) add(m[3], namesOf(m[2]), m[1] === 'export' ? 're-export' : 'import');
  }
  for (const m of text.matchAll(/\bimport\s*['"]([^'"\n]+)['"]/g)) if (!inComment(text, m.index)) add(m[1], '', 'side effect');
  for (const m of text.matchAll(/\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g)) if (!inComment(text, m.index)) add(m[1], '', 'dynamic');
  for (const m of text.matchAll(/new\s+URL\(\s*['"]([^'"\n]+)['"]\s*,\s*import\.meta\.url\s*\)/g)) if (!inComment(text, m.index)) add(m[1], '', 'worker');
  const seen = new Map();
  for (const imp of out) {
    const key = imp.file ?? imp.external ?? imp.missing;
    const prev = seen.get(key);
    if (!prev) seen.set(key, imp);
    else if (imp.names) prev.names = [prev.names, imp.names].filter(Boolean).join(', ');
  }
  return [...seen.values()];
}

function parseHtmlRefs(f, text) {
  const out = [];
  for (const m of text.matchAll(/\b(?:src|href)\s*=\s*["']([^"'#?]+\.(?:js|mjs|css|webmanifest|svg|png))["']/g)) {
    if (/^https?:/.test(m[1])) continue;
    const r = resolveSpec(f, m[1].startsWith('/') || m[1].startsWith('.') ? m[1] : `./${m[1]}`);
    if (!r.file && r.missing && fileSet.has(`public/${r.missing}`)) r.file = `public/${r.missing}`;
    if (r.file) out.push({ file: r.file, names: '', how: 'html' });
  }
  return out;
}

function parseExports(text) {
  const out = new Set();
  for (const m of text.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function\s*\*?|class|const|let|var)\s+([\w$]+)/gm)) out.add(m[1]);
  for (const m of text.matchAll(/^export\s*\{([^}]*)\}(?!\s*from)/gm)) {
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/).pop().trim();
      if (n) out.add(n);
    }
  }
  if (/^export\s+default\s+(?!(async\s+)?(function|class)\b)/m.test(text)) out.add('default');
  return [...out];
}

function mdTitle(text, fallback) {
  const m = text.match(/^#\s+(.+)$/m);
  return m ? m[1].replace(/[*_`]/g, '').trim() : fallback;
}
function mdOutline(text) {
  const out = [];
  let fence = false;
  for (const l of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (!fence && /^##\s+/.test(l)) out.push(l.replace(/^##\s+/, '').replace(/[*_`]/g, '').trim());
  }
  return out;
}
function mdMeta(text) {
  const meta = {};
  for (const m of text.matchAll(/^\*{0,2}(Date|Status|Goal|Spec|Architecture|Tech Stack)\*{0,2}\s*:\s*\*{0,2}\s*(.+)$/gim)) {
    const k = m[1].toLowerCase().replace(/\s+/g, '_');
    if (!meta[k]) meta[k] = m[2].replace(/\*\*/g, '').trim();
  }
  return meta;
}
function mdSummary(text, meta) {
  if (meta.goal) return meta.goal;
  const blocks = text.replace(/```[\s\S]*?```/g, '').split(/\r?\n\s*\r?\n/).map((b) => b.trim()).filter(Boolean);
  const goalAt = blocks.findIndex((b) => /^##\s+(goal|summary|overview|purpose|why)\b/i.test(b));
  const pool = goalAt >= 0 ? blocks.slice(goalAt + 1) : blocks;
  const para = pool.find((b) => !/^(#|>|\||-|\*|\d+\.|<|!\[|---)/.test(b) && !/^(Date|Status|Spec)\s*:/i.test(b) && b.length > 40);
  return para ? para.replace(/\s+/g, ' ') : '';
}

// Repo paths named in prose: full paths, paths under src/, or a file name that only one repo file has.
function mentionsIn(text, self) {
  const found = new Set();
  for (const m of text.matchAll(/[\w./@-]*?[\w-]+\.(?:js|mjs|css|md|sql|html|json)\b/g)) {
    let token = m[0].replace(/^\.?\//, '');
    let hit = null;
    if (fileSet.has(token)) hit = token;
    else if (fileSet.has(`src/${token}`)) hit = `src/${token}`;
    else if (!token.includes('/') && basenameCount.get(token) === 1) hit = repoFiles.find((f) => path.posix.basename(f) === token);
    if (hit && hit !== self && !hit.endsWith('package-lock.json')) found.add(hit);
  }
  return [...found];
}

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const fm = {};
  if (!m) return fm;
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let [, k, v] = kv;
    if (/^[>|][-+]?$/.test(v.trim())) {
      const parts = [];
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) parts.push(lines[++i].trim());
      v = parts.join(' ');
    }
    fm[k] = v.replace(/^["']|["']$/g, '').trim();
  }
  return fm;
}

// ---------- build entries ----------
const entries = new Map();
for (const f of repoFiles) {
  const kind = kindOf(f);
  const e = { path: f, kind, layer: layerOf(f), folder: path.posix.dirname(f), title: path.posix.basename(f), imports: [], importedBy: new Set(), mentions: [], mentionedIn: [], tests: new Set(), history: history.get(f) };
  entries.set(f, e);
  if (kind === 'asset' || kind === 'dotfile') continue;
  const text = read(f);
  e.hash = sha(text);
  e.lines = lineCount(text);
  const ext = path.posix.extname(f);
  if (['.js', '.mjs', '.cjs'].includes(ext)) {
    e.header = headerComment(text);
    e.imports = parseImports(f, text);
    e.exports = parseExports(text);
  } else if (ext === '.css') {
    e.header = headerComment(text);
    e.imports = [...text.matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]/g)].map((m) => ({ ...resolveSpec(f, m[1]), names: '', how: 'css import' }));
  } else if (ext === '.html') {
    e.header = (text.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '').trim();
    e.imports = parseHtmlRefs(f, text);
  } else if (ext === '.sql') {
    e.header = tidy(commentBlock(text.split(/\r?\n/), 0)?.text ?? '');
  } else if (ext === '.md') {
    e.title = mdTitle(text, path.posix.basename(f, '.md'));
    e.meta = mdMeta(text);
    e.header = mdSummary(text, e.meta);
    e.outline = mdOutline(text);
    e.mentions = mentionsIn(text, f);
  } else if (f === 'package.json') {
    const pkg = JSON.parse(text);
    e.header = `npm package "${pkg.name}" ${pkg.version}: scripts ${Object.keys(pkg.scripts ?? {}).join(', ')}.`;
    e.pkg = pkg;
  } else if (ext === '.json' || ext === '.webmanifest') {
    e.header = '';
  }
  if (kind === 'test') {
    e.describes = [...new Set([...text.matchAll(/\bdescribe(?:\.\w+)?\(\s*(['"`])((?:(?!\1).)+)\1/g)].map((m) => m[2]))];
    e.testCount = [...text.matchAll(/\b(?:it|test)(?:\.(?:skip|only|todo|concurrent|each\([^)]*\)))?\s*\(\s*['"`]/g)].length;
  }
  if (kind === 'doc') {
    const name = path.posix.basename(f, '.md');
    e.date = name.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? e.meta.date ?? '';
    e.docKind = f.includes('/specs/') ? 'spec' : f.includes('/plans/') ? 'plan' : f.includes('/handoffs/') ? 'handoff' : 'brief';
  }
  const override = CONFIG.summaries?.[f];
  if (override) e.header = override;
  e.summary = firstSentence(e.header);
}

// import graph
for (const e of entries.values()) for (const imp of e.imports) if (imp.file && entries.has(imp.file)) entries.get(imp.file).importedBy.add(e.path);

// tests: what they import, and the module their name points at
const stemOf = (f) => path.posix.basename(f).replace(/\.(test|spec)\.js$/, '').replace(/\.(js|mjs|css)$/, '');
const codeByStem = new Map();
for (const e of entries.values()) if (e.kind === 'code') codeByStem.set(stemOf(e.path), [...(codeByStem.get(stemOf(e.path)) ?? []), e.path]);
for (const t of entries.values()) {
  if (t.kind !== 'test') continue;
  t.tested = new Set(t.imports.filter((i) => i.file?.startsWith('src/')).map((i) => i.file));
  const byName = codeByStem.get(stemOf(t.path));
  if (byName?.length === 1) t.tested.add(byName[0]);
  for (const f of t.tested) entries.get(f)?.tests.add(t.path);
}

// skills (read from disk: .claude is git-ignored apart from force-added files)
const skills = [];
for (const root of ['.claude/skills', '.agents/skills']) {
  const dir = path.join(REPO, root);
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name, 'SKILL.md');
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const fm = parseFrontmatter(text);
    const refsDir = path.join(dir, name, 'references');
    const refs = fs.existsSync(refsDir) ? fs.readdirSync(refsDir).filter((r) => r.endsWith('.md')).sort().map((r) => {
      const t = fs.readFileSync(path.join(refsDir, r), 'utf8');
      return { file: `${root}/${name}/references/${r}`, title: mdTitle(t, r), outline: mdOutline(t), mentions: mentionsIn(t) };
    }) : [];
    const scripts = fs.existsSync(path.join(dir, name, 'scripts')) ? fs.readdirSync(path.join(dir, name, 'scripts')).sort() : [];
    const s = { name: fm.name || name, root, source: `${root}/${name}/SKILL.md`, description: fm.description ?? '', outline: mdOutline(text), refs, scripts, lines: lineCount(text), hash: sha(text) };
    s.mentions = [...new Set([...mentionsIn(text), ...refs.flatMap((r) => r.mentions)])];
    skills.push(s);
  }
}

// who mentions whom
for (const e of entries.values()) for (const m of e.mentions) entries.get(m)?.mentionedIn.push({ note: noteOf(e.path), path: e.path, label: e.title, kind: e.docKind ?? e.kind, date: e.date });
for (const s of skills) for (const m of s.mentions) entries.get(m)?.mentionedIn.push({ note: skillNote(s.name), label: `${s.name} skill`, kind: 'skill' });

// ---------- systems ----------
const systems = (CONFIG.systems ?? []).map((s) => ({ ...s, files: [], tests: [], docs: [], skills: [], out: new Map(), in: new Map() }));
const systemByName = new Map(systems.map((s) => [s.name, s]));
const matchers = systems.flatMap((s) => (s.match ?? []).map((g) => ({ re: globRe(g), system: s, exact: !g.includes('*') })));
matchers.sort((a, b) => Number(b.exact) - Number(a.exact) || b.re.source.length - a.re.source.length);
const unassigned = [];
for (const e of entries.values()) {
  if (e.kind !== 'code' && e.kind !== 'project') continue;
  const hit = matchers.find((m) => m.re.test(e.path));
  if (hit) {
    e.system = hit.system.name;
    hit.system.files.push(e.path);
  } else if (e.kind === 'code') unassigned.push(e.path);
}
const tally = (paths) => {
  const counts = new Map();
  for (const p of paths) {
    const sys = entries.get(p)?.system;
    if (sys) counts.set(sys, (counts.get(sys) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || systems.findIndex((s) => s.name === a[0]) - systems.findIndex((s) => s.name === b[0]));
};
for (const t of entries.values()) {
  if (t.kind !== 'test') continue;
  const forced = CONFIG.testSystems?.[t.path];
  const byName = codeByStem.get(stemOf(t.path));
  const named = byName?.length === 1 ? entries.get(byName[0]).system : null;
  const hub = new Set(CONFIG.hubs ?? []);
  const top = tally([...t.tested].filter((f) => !hub.has(f)))[0]?.[0] ?? tally([...t.tested])[0]?.[0];
  t.system = forced ?? named ?? top ?? null;
  if (t.system && systemByName.has(t.system)) systemByName.get(t.system).tests.push(t.path);
}
for (const d of entries.values()) {
  if (d.kind !== 'doc') continue;
  const counts = tally(d.mentions);
  d.systems = CONFIG.docSystems?.[d.path] ?? counts.filter(([, n], i) => i === 0 || n >= 3).map(([name]) => name);
  for (const name of d.systems) systemByName.get(name)?.docs.push(d.path);
}
for (const s of skills) {
  s.systems = tally(s.mentions).filter(([, n], i) => i === 0 || n >= 3).map(([name]) => name);
  for (const name of s.systems) systemByName.get(name)?.skills.push(s.name);
}
for (const e of entries.values()) {
  if (!e.system) continue;
  for (const imp of e.imports) {
    const other = imp.file && entries.get(imp.file)?.system;
    if (!other || other === e.system) continue;
    const a = systemByName.get(e.system), b = systemByName.get(other);
    if (!a || !b) continue;
    a.out.set(other, (a.out.get(other) ?? 0) + 1);
    b.in.set(e.system, (b.in.get(e.system) ?? 0) + 1);
  }
}

// ---------- rendering notes ----------
const writes = new Map(); // vault path -> full text (generated notes) or { block } updates
const sortByPath = (a, b) => a.localeCompare(b);
const linksList = (paths, extra = () => '') => paths.slice().sort(sortByPath).map((p) => `- ${fileLink(p)}${extra(p)}`).join('\n');
const callout = (kind, title, body) => `> [!${kind}] ${title}\n${body.split('\n').map((l) => `> ${l}`).join('\n')}`;
const frontmatter = (obj) => `---\n${Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.map((x) => yamlStr(x)).join(', ')}]` : typeof v === 'number' ? v : yamlStr(v)}`).join('\n')}\n---\n`;
const lastChange = (h) => (h ? `${h.date} \`${h.hash}\` ${h.subject}` : 'not committed yet');
const extDeps = (imps) => [...new Set(imps.filter((i) => i.external).map((i) => i.external))];

function generated(vpath, fm, body) {
  writes.set(vpath, { fm: frontmatter({ ...fm, project: 'Emberglade', generated: 'vault-sync' }), body: `<!-- vault-sync:start -->\n${body.trim()}\n<!-- vault-sync:end -->\n` });
}

function codeBody(e) {
  const parts = [`# ${e.title}`, ''];
  parts.push(e.header ? callout('abstract', 'What it does', (e.header.length > 1600 ? `${e.header.slice(0, 1600).trimEnd()} ...` : e.header).replace(/^#+\s*(.+)$/gm, '**$1**')) : '> [!warning] No header comment\n> Add one to the file, or a line under `summaries` in the skill\'s systems.json.');
  parts.push('');
  parts.push(`- **Path** \`${e.path}\``);
  parts.push(`- **Folder** ${link(folderNote(e.folder), e.folder === '.' ? 'repo root' : e.folder)}`);
  if (e.kind === 'test') parts.push(`- **System** ${e.system ? link(systemNote(e.system), e.system) : '_unassigned_'}`);
  else if (e.kind === 'code' || e.system) parts.push(`- **System** ${e.system ? link(systemNote(e.system), e.system) : '_unassigned (add it to systems.json)_'}`);
  if (e.lines !== undefined) parts.push(`- **Size** ${plural(e.lines, 'line')}`);
  parts.push(`- **Last change** ${lastChange(e.history)}${e.history ? ` (${plural(e.history.commits, 'commit')} touch it)` : ''}`);
  if (e.kind === 'test') {
    parts.push(`- **Tests** ${e.testCount ?? 0} cases`);
    if (e.describes?.length) parts.push('', '## Suites', ...e.describes.slice(0, 30).map((d) => `- ${d}`));
    const tested = [...e.tested].sort(sortByPath);
    if (tested.length) parts.push('', `## Covers (${tested.length})`, refList(e.system, tested, (p) => (entries.get(p).summary ? ` — ${entries.get(p).summary}` : '')));
  }
  if (e.exports?.length) parts.push('', `## Exports (${e.exports.length})`, e.exports.map((x) => `\`${x}\``).join(' · '));
  if (e.pkg) {
    parts.push('', '## Scripts', ...Object.entries(e.pkg.scripts ?? {}).map(([k, v]) => `- \`npm run ${k}\` → \`${v}\``));
    parts.push('', '## Dependencies', ...Object.entries({ ...e.pkg.dependencies }).map(([k, v]) => `- \`${k}\` ${v}`), ...Object.entries({ ...e.pkg.devDependencies }).map(([k, v]) => `- \`${k}\` ${v} (dev)`));
  }
  const local = e.imports.filter((i) => i.file && hasNote(i.file));
  const files = e.imports.filter((i) => i.file && !hasNote(i.file));
  const ext = extDeps(e.imports);
  if (e.kind !== 'test' && (local.length || ext.length || files.length)) {
    parts.push('', `## Imports (${local.length + ext.length})`);
    for (const i of local.sort((a, b) => sortByPath(a.file, b.file))) parts.push(`- ${ref(e.system, i.file)}${i.names ? ` — ${i.names.length > 140 ? `${i.names.slice(0, 137)}...` : i.names}` : ''}${['import', 're-export'].includes(i.how) ? '' : ` _(${i.how})_`}`);
    for (const x of ext) parts.push(`- \`${x}\` _(package)_`);
    for (const i of files) parts.push(`- \`${i.file}\` _(asset)_`);
  }
  const missing = e.imports.filter((i) => i.missing);
  if (missing.length) parts.push('', '> [!bug] Unresolved imports', ...missing.map((i) => `> - \`${i.missing}\``));
  const by = [...e.importedBy];
  if (by.length) parts.push('', `## Imported by (${by.length})`, refList(e.system, by));
  const tests = [...e.tests];
  if (tests.length) parts.push('', `## Tests (${tests.length})`, refList(e.system, tests));
  else if (e.kind === 'code' && !e.path.endsWith('.css')) parts.push('', '## Tests', '_No test imports this file directly._');
  if (e.mentionedIn.length) parts.push('', `## Mentioned in (${e.mentionedIn.length})`, ...e.mentionedIn.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.label.localeCompare(b.label)).map((m) => `- ${mentionRef(e.system, m)} _(${m.kind}${m.date ? `, ${m.date}` : ''})_`));
  return parts.join('\n');
}

function docBody(d) {
  const parts = [`# ${d.title}`, ''];
  if (d.header) parts.push(callout('abstract', d.docKind === 'plan' ? 'Goal' : 'Summary', d.header.length > 1600 ? `${d.header.slice(0, 1600)} ...` : d.header), '');
  parts.push(`- **Source** \`${d.path}\``);
  parts.push(`- **Kind** ${d.docKind}${d.date ? ` · ${d.date}` : ''}${d.meta?.status ? ` · status: ${d.meta.status}` : ''}`);
  parts.push(`- **Folder** ${link(folderNote(d.folder), d.folder)}`);
  // a doc hangs off its main system in the graph view; the others are named
  if (d.systems?.length) parts.push(`- **Systems** ${d.systems.map((s, i) => (GRAPH === 'full' || i === 0 ? link(systemNote(s), s) : s)).join(', ')}`);
  parts.push(`- **Last change** ${lastChange(d.history)}`);
  if (d.meta?.architecture) parts.push('', '## Architecture', d.meta.architecture);
  const pair = docPairs.get(d.path);
  if (pair?.length) parts.push('', '## Related docs', refList(d.systems?.[0], pair));
  if (d.outline?.length) parts.push('', '## Outline', ...d.outline.map((h) => `- ${h}`));
  const code = d.mentions.filter((m) => entries.get(m)?.kind !== 'doc');
  const docs = d.mentions.filter((m) => entries.get(m)?.kind === 'doc');
  if (code.length) parts.push('', `## Files it names (${code.length})`, refList(d.systems?.[0], code, (p) => ` \`${entries.get(p).folder}\``));
  if (docs.length) parts.push('', '## Docs it names', refList(d.systems?.[0], docs));
  if (d.mentionedIn.length) parts.push('', '## Mentioned in', ...d.mentionedIn.map((m) => `- ${mentionRef(d.systems?.[0], m)} _(${m.kind})_`));
  parts.push('', `_The full text is in the repo at \`${d.path}\`._`);
  return parts.join('\n');
}

// spec <-> plan <-> handoff pairing by date and slug
const docPairs = new Map();
{
  const docs = [...entries.values()].filter((e) => e.kind === 'doc' && e.date);
  const key = (e) => path.posix.basename(e.path, '.md').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-(design|codex|handoff|scope|phase-?\d.*)$/, '');
  for (const a of docs) {
    const rel = docs.filter((b) => b !== a && (key(b) === key(a) || key(b).startsWith(`${key(a)}-`) || key(a).startsWith(`${key(b)}-`)));
    if (rel.length) docPairs.set(a.path, rel.map((b) => b.path));
  }
}

for (const e of entries.values()) {
  if (e.kind === 'asset' || e.kind === 'dotfile') continue;
  const tags = ['emberglade', `emberglade/${e.kind}`];
  if (e.kind === 'code') tags.push(`emberglade/layer/${e.layer}`);
  const fm = { type: e.kind, path: e.path, layer: e.layer, system: e.system ?? (e.systems?.[0]), lines: e.lines, summary: e.summary, imports: e.imports.length || undefined, imported_by: e.importedBy.size || undefined, tests: e.tests.size || e.testCount || undefined, last_change: e.history?.date, date: e.date, status: e.meta?.status, tags };
  generated(noteOf(e.path), fm, e.kind === 'doc' ? docBody(e) : codeBody(e));
}

for (const s of skills) {
  const parts = [`# ${s.name}`, '', callout('abstract', 'When it applies', s.description || '_No description._'), '', `- **Source** \`${s.source}\` (${plural(s.lines, 'line')})`, `- **Kind** ${s.root.startsWith('.claude') ? 'Claude Code project skill' : 'agent skill (.agents)'}`];
  if (s.systems.length) parts.push(`- **Systems** ${s.systems.map((n) => link(systemNote(n), n)).join(', ')}`);
  parts.push(`- **Index** ${link(mapNote('Skills Map'), 'Skills Map')}`);
  if (s.outline.length) parts.push('', '## Outline', ...s.outline.map((h) => `- ${h}`));
  if (s.refs.length) parts.push('', '## References', ...s.refs.map((r) => `- **${r.title}** \`${r.file}\`${r.outline.length ? `: ${r.outline.slice(0, 8).join(' · ')}` : ''}`));
  if (s.scripts.length) parts.push('', '## Scripts', ...s.scripts.map((x) => `- \`${path.posix.dirname(s.source)}/scripts/${x}\``));
  if (s.mentions.length) parts.push('', `## Files it names (${s.mentions.length})`, refList(null, s.mentions, (p) => ` \`${entries.get(p).folder}\``));
  generated(skillNote(s.name), { type: 'skill', path: s.source, summary: firstSentence(s.description), tags: ['emberglade', 'emberglade/skill'] }, parts.join('\n'));
}

// folder maps
const folders = new Map();
for (const e of entries.values()) {
  if (e.kind === 'asset' || e.kind === 'dotfile') continue;
  if (!folders.has(e.folder)) folders.set(e.folder, []);
  folders.get(e.folder).push(e.path);
}
const parentOf = (dir) => (dir === '.' ? null : path.posix.dirname(dir));
for (const dir of [...folders.keys()]) for (let p = parentOf(dir); p !== null; p = parentOf(p)) if (!folders.has(p)) folders.set(p, []);
for (const [dir, files] of [...folders.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const children = [...folders.keys()].filter((d) => d !== dir && parentOf(d) === dir).sort();
  const parent = parentOf(dir);
  const lines = files.reduce((n, f) => n + (entries.get(f).lines ?? 0), 0);
  const parts = [`# ${dir === '.' ? 'Repo root' : `${dir}/`}`, ''];
  parts.push(`- **Up** ${parent !== null ? link(folderNote(parent), parent === '.' ? 'repo root' : parent) : link(mapNote('Repo Map'), 'Repo Map')}`);
  parts.push(`- **Holds** ${plural(files.length, 'file')}, ${num(lines)} lines`);
  if (children.length) parts.push('', '## Folders', ...children.map((c) => `- ${link(folderNote(c), `${c}/`)} — ${plural(folders.get(c).length, 'file')}`));
  if (files.length) {
    parts.push('', '## Files', '', '| File | What it does | Lines | System |', '| --- | --- | ---: | --- |');
    for (const f of files.sort(sortByPath)) {
      const e = entries.get(f);
      const sys = e.system ?? e.systems?.[0];
      parts.push(`| ${fileLink(f)} | ${cell(e.summary || '—')} | ${num(e.lines ?? 0)} | ${sys ? link(systemNote(sys), sys) : '—'} |`);
    }
  }
  generated(folderNote(dir), { type: 'folder-map', path: dir, tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}

// system notes: only the generated block is ours; the prose around it is hand-written
const systemBlocks = new Map();
for (const s of systems) {
  const parts = [];
  const lines = s.files.reduce((n, f) => n + (entries.get(f).lines ?? 0), 0);
  parts.push(`**${plural(s.files.length, 'file')}** · ${num(lines)} lines · ${plural(s.tests.length, 'test file')} · ${plural(s.docs.length, 'design doc')} · back to ${link(mapNote('Systems Map'), 'Systems Map')} · ${link(`${BASE}/Emberglade Brain.canvas`, 'Brain canvas')}`);
  parts.push('', '### Files', '', '| File | What it does | Lines | Used by |', '| --- | --- | ---: | ---: |');
  for (const f of s.files.slice().sort((a, b) => entries.get(b).importedBy.size - entries.get(a).importedBy.size || sortByPath(a, b))) {
    const e = entries.get(f);
    parts.push(`| ${fileLink(f)} | ${cell(e.summary || '—')} | ${num(e.lines ?? 0)} | ${e.importedBy.size} |`);
  }
  const deps = [...s.out.entries()].sort((a, b) => b[1] - a[1]);
  const users = [...s.in.entries()].sort((a, b) => b[1] - a[1]);
  // in the graph view only the three strongest dependencies draw an edge between systems
  const sysRef = (n, i) => (GRAPH === 'full' || i < 3 ? link(systemNote(n), n) : n);
  if (deps.length) parts.push('', '### Depends on', ...deps.map(([n, c], i) => `- ${sysRef(n, i)} — ${plural(c, 'import')}`));
  if (users.length) parts.push('', '### Used by', ...users.map(([n, c]) => `- ${sysRef(n, GRAPH === 'full' ? 0 : 3)} — ${plural(c, 'import')}`));
  if (s.tests.length) parts.push('', `### Tests (${s.tests.length})`, linksList(s.tests, (p) => ` — ${entries.get(p).testCount ?? 0} cases`));
  if (s.docs.length) parts.push('', `### Design docs (${s.docs.length})`, ...s.docs.slice().sort((a, b) => (entries.get(b).date ?? '').localeCompare(entries.get(a).date ?? '')).map((p) => `- ${ref(s.name, p)} _(${entries.get(p).docKind}, ${entries.get(p).date})_`));
  if (s.skills.length) parts.push('', '### Skills', ...s.skills.map((n) => `- ${link(skillNote(n), n)}`));
  systemBlocks.set(systemNote(s.name), parts.join('\n'));
}

// maps
const codeEntries = [...entries.values()].filter((e) => e.kind === 'code');
const testEntries = [...entries.values()].filter((e) => e.kind === 'test');
const docEntries = [...entries.values()].filter((e) => e.kind === 'doc');
const totalLines = (list) => list.reduce((n, e) => n + (e.lines ?? 0), 0);
{
  const tree = [...folders.keys()].sort().map((d) => {
    const depth = d === '.' ? 0 : d.split('/').length;
    return `${'  '.repeat(depth)}- ${link(folderNote(d), d === '.' ? 'repo root' : `${path.posix.basename(d)}/`)} — ${plural(folders.get(d).length, 'file')}`;
  });
  const dot = repoFiles.filter((f) => kindOf(f) === 'dotfile');
  const pkg = entries.get('package.json')?.pkg;
  const parts = ['# Repo Map', '', `Every file of the repository has a note under \`${BASE}/Repo/\`, at the same path. Folders below link to them.`, ''];
  parts.push('| Code files | Lines of code | Test files | Test cases | Design docs | Skills | Assets |', '| ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  parts.push(`| ${codeEntries.length} | ${num(totalLines(codeEntries))} | ${testEntries.length} | ${num(testEntries.reduce((n, t) => n + (t.testCount ?? 0), 0))} | ${docEntries.length} | ${skills.length} | ${repoFiles.filter((f) => kindOf(f) === 'asset').length} |`);
  parts.push('', '## Tree', ...tree);
  if (pkg) parts.push('', '## Packages', ...Object.entries({ ...pkg.dependencies, ...pkg.devDependencies }).map(([k, v]) => `- \`${k}\` ${v}`));
  parts.push('', '## Other maps', `- ${link(mapNote('Systems Map'), 'Systems Map')}`, `- ${link(mapNote('Hotspots'), 'Hotspots')}`, `- ${link(mapNote('Test Coverage'), 'Test Coverage')}`, `- ${link(mapNote('Docs Timeline'), 'Docs Timeline')}`, `- ${link(mapNote('Skills Map'), 'Skills Map')}`, `- ${link(mapNote('Assets'), 'Assets')}`);
  if (dot.length) parts.push('', '## Files without notes', ...dot.map((f) => `- \`${f}\``));
  generated(mapNote('Repo Map'), { type: 'map', tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}
{
  const parts = ['# Systems Map', '', 'Each system groups the files that make one part of the game, across `src/game`, `src/world`, `src/render` and `src/ui`. Arrows count imports from one system into another.', ''];
  parts.push('| System | Files | Lines | Tests | Docs | Leans on most |', '| --- | ---: | ---: | ---: | ---: | --- |');
  for (const s of systems) {
    const top = [...s.out.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, c]) => `${n} (${c})`).join(', ');
    parts.push(`| ${link(systemNote(s.name), s.name)} | ${s.files.length} | ${num(s.files.reduce((n, f) => n + (entries.get(f).lines ?? 0), 0))} | ${s.tests.length} | ${s.docs.length} | ${cell(top || '—')} |`);
  }
  if (unassigned.length) parts.push('', '## Not in any system yet', linksList(unassigned));
  parts.push('', '## Strongest links between systems', ...systems.flatMap((s) => [...s.out.entries()].map(([n, c]) => ({ from: s.name, to: n, c }))).sort((a, b) => b.c - a.c).slice(0, 30).map((l) => `- ${link(systemNote(l.from), l.from)} → ${link(systemNote(l.to), l.to)} — ${plural(l.c, 'import')}`));
  generated(mapNote('Systems Map'), { type: 'map', tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}
{
  const code = codeEntries.filter((e) => !e.path.endsWith('.css'));
  const top = (list, by, n = 25) => list.slice().sort((a, b) => by(b) - by(a)).slice(0, n);
  const parts = ['# Hotspots', '', 'The files the rest of the code leans on most, the biggest, and the ones changed most often. Start reading here.', ''];
  parts.push('## Most imported', '| File | Imported by | System |', '| --- | ---: | --- |', ...top(code, (e) => e.importedBy.size).map((e) => `| ${fileLink(e.path)} | ${e.importedBy.size} | ${e.system ? link(systemNote(e.system), e.system) : '—'} |`));
  parts.push('', '## Largest', '| File | Lines | System |', '| --- | ---: | --- |', ...top(code, (e) => e.lines ?? 0).map((e) => `| ${fileLink(e.path)} | ${num(e.lines)} | ${e.system ? link(systemNote(e.system), e.system) : '—'} |`));
  parts.push('', '## Changed most often', '| File | Commits | Last change |', '| --- | ---: | --- |', ...top([...code, ...testEntries], (e) => e.history?.commits ?? 0).map((e) => `| ${fileLink(e.path)} | ${e.history?.commits ?? 0} | ${e.history?.date ?? '—'} |`));
  parts.push('', '## Imports the most', '| File | Imports |', '| --- | ---: |', ...top(code, (e) => e.imports.filter((i) => i.file).length, 15).map((e) => `| ${fileLink(e.path)} | ${e.imports.filter((i) => i.file).length} |`));
  generated(mapNote('Hotspots'), { type: 'map', tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}
{
  const untested = codeEntries.filter((e) => !e.path.endsWith('.css') && !e.tests.size && !e.path.startsWith('src/dev/'));
  const parts = ['# Test Coverage', '', `${testEntries.length} test files with ${num(testEntries.reduce((n, t) => n + (t.testCount ?? 0), 0))} cases (Vitest, \`npm test\`). A file counts as covered when a test imports it directly or is named after it. Most tests drive the whole \`Game\`, so a file with no direct test may still be exercised.`, ''];
  for (const s of systems) if (s.tests.length) parts.push(`## ${s.name}`, linksList(s.tests, (p) => ` — ${entries.get(p).testCount ?? 0} cases`), '');
  const orphans = testEntries.filter((t) => !t.system);
  if (orphans.length) parts.push('## Tests in no system', linksList(orphans.map((t) => t.path)), '');
  parts.push(`## Source files no test imports (${untested.length})`, linksList(untested.map((e) => e.path)));
  generated(mapNote('Test Coverage'), { type: 'map', tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}
{
  const parts = ['# Docs Timeline', '', 'Design specs, implementation plans and handoffs under `docs/`, newest first. Specs say what and why; plans say how, task by task.', ''];
  const byDate = docEntries.slice().sort((a, b) => (b.date || '0').localeCompare(a.date || '0') || a.path.localeCompare(b.path));
  let current = null;
  for (const d of byDate) {
    const day = d.date || 'undated';
    if (day !== current) parts.push('', `## ${day}`), (current = day);
    parts.push(`- ${fileLink(d.path)} _(${d.docKind})_${d.systems?.length ? ` · ${d.systems.map((n) => link(systemNote(n), n)).join(', ')}` : ''}${d.summary ? ` — ${d.summary}` : ''}`);
  }
  generated(mapNote('Docs Timeline'), { type: 'map', tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}
{
  const parts = ['# Skills Map', '', 'Project skills tell an agent how to do one kind of work in this repo. `.claude/skills` load in Claude Code; `.agents/skills` are the shared rulebooks.', ''];
  for (const s of skills) parts.push(`- ${link(skillNote(s.name), s.name)} \`${s.root}\` — ${firstSentence(s.description)}`);
  generated(mapNote('Skills Map'), { type: 'map', tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}
{
  const assets = repoFiles.filter((f) => kindOf(f) === 'asset');
  const groups = new Map();
  for (const f of assets) groups.set(path.posix.dirname(f), [...(groups.get(path.posix.dirname(f)) ?? []), f]);
  const parts = ['# Assets', '', 'Images, logos, portraits and other binary files. They stay in the repo; this note lists where they are.', ''];
  for (const [dir, list] of [...groups.entries()].sort()) parts.push(`## ${dir}/`, ...list.map((f) => `- \`${f}\`${history.get(f) ? ` — ${history.get(f).date}` : ''}`), '');
  generated(mapNote('Assets'), { type: 'map', tags: ['emberglade', 'emberglade/map'] }, parts.join('\n'));
}

// ---------- brain canvas ----------
function brainCanvas() {
  const nodes = [];
  const edges = [];
  const R = 1250, R2 = 2050;
  const hub = `${BASE}/00 - Start Here.md`;
  nodes.push({ id: idOf('hub'), type: 'file', file: hub, x: -260, y: -170, width: 520, height: 340, color: '#ffb347' });
  const n = systems.length;
  const pos = new Map();
  systems.forEach((s, k) => {
    const a = (2 * Math.PI * k) / n - Math.PI / 2;
    const w = 360, h = 190;
    const x = Math.round(R * Math.cos(a) - w / 2), y = Math.round(R * Math.sin(a) * 0.82 - h / 2);
    pos.set(s.name, { x, y, a });
    nodes.push({ id: idOf(`sys:${s.name}`), type: 'file', file: systemNote(s.name), x, y, width: w, height: h, color: s.color });
    edges.push({ id: idOf(`hub>${s.name}`), fromNode: idOf('hub'), toNode: idOf(`sys:${s.name}`), toEnd: 'none', color: s.color });
    const key = s.files.filter((f) => !f.endsWith('.css')).sort((a2, b2) => entries.get(b2).importedBy.size - entries.get(a2).importedBy.size).slice(0, 3);
    const spread = (2 * Math.PI) / n / 3.2;
    key.forEach((f, j) => {
      const b = a + (j - (key.length - 1) / 2) * spread;
      const fw = 250, fh = 64;
      const fx = Math.round(R2 * Math.cos(b) - fw / 2), fy = Math.round(R2 * Math.sin(b) * 0.82 - fh / 2);
      nodes.push({ id: idOf(`file:${f}`), type: 'file', file: noteOf(f), x: fx, y: fy, width: fw, height: fh, color: s.color });
      edges.push({ id: idOf(`${s.name}>${f}`), fromNode: idOf(`sys:${s.name}`), toNode: idOf(`file:${f}`), toEnd: 'none', color: s.color });
    });
  });
  for (const s of systems) {
    const top = [...s.out.entries()].sort((a, b) => b[1] - a[1]).slice(0, CONFIG.canvasLinksPerSystem ?? 3);
    for (const [to, c] of top) {
      if (!systemByName.has(to)) continue;
      edges.push({ id: idOf(`${s.name}=>${to}`), fromNode: idOf(`sys:${s.name}`), toNode: idOf(`sys:${to}`), label: `${c}`, color: s.color });
    }
  }
  const legend = ['**Emberglade brain**', '', 'Centre: the hub note. Ring: the game\'s systems. Outer ring: the three files each system leans on most. Arrows between systems: imports, labelled with their count (top links per system).', '', `Synced ${TODAY} from \`${BRANCH}\` @ ${HEAD.split(' ')[0]}. Regenerated by the emberglade-vault skill; edits here are overwritten.`];
  nodes.push({ id: idOf('legend'), type: 'text', text: legend.join('\n'), x: -R2 - 760, y: -R2 * 0.82, width: 520, height: 260 });
  return JSON.stringify({ nodes, edges }, null, '\t');
}

// ---------- write ----------
const vaultPath = (p) => path.join(VAULT, ...p.split('/'));
const exists = (p) => fs.existsSync(vaultPath(p));
const readVault = (p) => fs.readFileSync(vaultPath(p), 'utf8');
const changed = [];
const created = [];
function put(p, text) {
  const full = vaultPath(p);
  const before = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  if (before === text) return;
  (before === null ? created : changed).push(p);
  if (CHECK) return;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
}
const blockRe = (name) => new RegExp(`<!-- vault-sync:start${name ? `:${name}` : ''} -->[\\s\\S]*?<!-- vault-sync:end${name ? `:${name}` : ''} -->`);
function replaceBlock(text, name, body) {
  const fresh = `<!-- vault-sync:start${name ? `:${name}` : ''} -->\n${body.trim()}\n<!-- vault-sync:end${name ? `:${name}` : ''} -->`;
  return blockRe(name).test(text) ? text.replace(blockRe(name), () => fresh) : null;
}

for (const [p, note] of writes) {
  let tail = NOTES_TAIL;
  if (exists(p)) {
    const old = readVault(p);
    const at = old.indexOf('<!-- vault-sync:end -->');
    if (at >= 0) tail = old.slice(at + '<!-- vault-sync:end -->'.length).replace(/^\r?\n/, '');
  }
  put(p, `${note.fm}${note.body}${tail.startsWith('\n') ? tail : `\n${tail}`}`);
}

const notesWithoutBlock = [];
for (const s of systems) {
  const p = systemNote(s.name);
  const block = systemBlocks.get(p);
  if (exists(p)) {
    const next = replaceBlock(readVault(p), 'system', block);
    if (next === null) notesWithoutBlock.push(p);
    else put(p, next);
  } else {
    put(p, `${frontmatter({ type: 'system', project: 'Emberglade', color: s.color, tags: ['emberglade', 'emberglade/system'] })}\n# ${s.name}\n\n${s.blurb ?? ''}\n\n_Hand-written overview still to come: what the system does, its main flow, rules and pitfalls._\n\n## Map\n\n<!-- vault-sync:start:system -->\n${block}\n<!-- vault-sync:end:system -->\n`);
  }
}

const snapshot = [
  `- **Synced** ${NOW.toISOString().replace('T', ' ').slice(0, 16)} UTC from \`${REPO.replace(/\\/g, '/')}\``,
  `- **Branch** \`${BRANCH}\` at \`${HEAD}\`${DIRTY ? ` (${plural(DIRTY, 'uncommitted change')})` : ''}`,
  `- **Code** ${codeEntries.length} files, ${num(totalLines(codeEntries))} lines · **Tests** ${testEntries.length} files, ${num(testEntries.reduce((n, t) => n + (t.testCount ?? 0), 0))} cases · **Docs** ${docEntries.length} · **Skills** ${skills.length}`,
  `- **Maps** ${['Repo Map', 'Systems Map', 'Hotspots', 'Test Coverage', 'Docs Timeline', 'Skills Map', 'Assets', 'Vault Sync Report'].map((m) => link(mapNote(m), m)).join(' · ')}`,
].join('\n');
for (const p of CONFIG.snapshotNotes ?? []) {
  if (!exists(p)) continue;
  const next = replaceBlock(readVault(p), 'snapshot', snapshot);
  if (next !== null) put(p, next);
}

put(`${BASE}/Emberglade Brain.canvas`, brainCanvas());

// ---------- drift, prune, lint, report ----------
const previous = exists(MANIFEST) ? JSON.parse(readVault(MANIFEST)) : null;
const manifest = { synced: NOW.toISOString(), branch: BRANCH, head: HEAD, files: Object.fromEntries([...entries.values()].filter((e) => e.hash).map((e) => [e.path, e.hash])), skills: Object.fromEntries(skills.map((s) => [s.source, s.hash])) };
const drift = { added: [], removed: [], modified: [] };
if (previous) {
  const all = { ...manifest.files, ...manifest.skills };
  const old = { ...previous.files, ...previous.skills };
  for (const [f, h] of Object.entries(all)) if (!(f in old)) drift.added.push(f); else if (old[f] !== h) drift.modified.push(f);
  for (const f of Object.keys(old)) if (!(f in all)) drift.removed.push(f);
}

const stale = [];
const expected = new Set([...writes.keys(), mapNote('Vault Sync Report'), mapNote('Vault Sync Log')]);
for (const dir of [`${BASE}/Repo`, `${BASE}/Skills`, `${BASE}/Maps`]) {
  const walk = (d) => {
    if (!fs.existsSync(vaultPath(d))) return;
    for (const ent of fs.readdirSync(vaultPath(d), { withFileTypes: true })) {
      const p = `${d}/${ent.name}`;
      if (ent.isDirectory()) walk(p);
      else if (p.endsWith('.md') && !expected.has(p) && /generated: "?vault-sync/.test(readVault(p)) && !p.endsWith('Vault Sync Report.md') && !p.endsWith('Vault Sync Log.md')) stale.push(p);
    }
  };
  walk(dir);
}
if (PRUNE && !CHECK) {
  for (const p of stale) {
    const to = vaultPath(p.replace(`${BASE}/`, `${BASE}/Archive/`));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(vaultPath(p), to);
  }
}

/**
 * Checks active Emberglade vault notes and canvases for broken wikilinks or missing file nodes.
 *
 * How: Walks the vault tree, collects all existing and pending note paths, then scans active
 * Markdown and `.canvas` files under `<base>/` (excluding `<base>/Archive/`) plus `lintFolders`.
 * Why: Archived notes moved by `--prune` hold historical links to other deleted repo files that
 * should not trigger false broken-link errors on active vault syncs.
 * Benefits:
 * - Keeps active hand-written notes and generated maps 100% link-verified.
 * - Preserves pruned historical notes in `<base>/Archive/` without breaking `--check`.
 *
 * @returns {Array<{in: string, to: string}>} List of broken link targets in active notes.
 */
function lint() {
  const mdFiles = [];
  const walk = (d) => {
    for (const ent of fs.readdirSync(vaultPath(d), { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue;
      const p = d ? `${d}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(p);
      else mdFiles.push(p);
    }
  };
  walk('');
  const all = new Set(mdFiles);
  const byBase = new Map();
  for (const p of mdFiles) {
    const b = path.posix.basename(p).replace(/\.md$/, '').toLowerCase();
    byBase.set(b, (byBase.get(b) ?? 0) + 1);
  }
  const broken = [];
  for (const p of mdFiles.filter((f) => (f.startsWith(`${BASE}/`) && !f.startsWith(`${BASE}/Archive/`)) || (CONFIG.lintFolders ?? []).some((d) => f.startsWith(`${d}/`)))) {
    if (!p.endsWith('.md') && !p.endsWith('.canvas')) continue;
    const text = CHECK && writes.has(p) ? `${writes.get(p).body}` : readVault(p);
    if (p.endsWith('.canvas')) {
      for (const node of JSON.parse(text).nodes ?? []) if (node.file && !all.has(node.file) && !expected.has(node.file)) broken.push({ in: p, to: node.file });
      continue;
    }
    const body = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const m of body.matchAll(/!?\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|[^\]]*)?\]\]/g)) {
      const t = m[1].trim().replace(/\\$/, ''); // a table cell escapes the pipe: [[note\|label]]
      const ok = all.has(t) || all.has(`${t}.md`) || expected.has(t) || expected.has(`${t}.md`) || (!t.includes('/') && byBase.has(t.replace(/\.md$/, '').toLowerCase()));
      if (!ok) broken.push({ in: p, to: t });
    }
  }
  return broken;
}
const broken = lint();

const report = [
  '# Vault Sync Report',
  '',
  snapshot,
  '',
  `## This run${CHECK ? ' (check only, nothing written)' : ''}`,
  `- ${plural(created.length, 'note')} created, ${plural(changed.length, 'note')} updated`,
  previous ? `- Since the sync of ${previous.synced.slice(0, 10)} (\`${previous.head.split(' ')[0]}\`): ${drift.added.length} added, ${drift.modified.length} modified, ${drift.removed.length} removed` : '- First sync: no earlier manifest to compare with',
  '',
  '## Needs attention',
  unassigned.length ? `- **Files in no system** (add them to \`systems.json\`):\n${unassigned.map((f) => `  - ${fileLink(f)}`).join('\n')}` : '- Every source file belongs to a system.',
  (() => {
    const bare = codeEntries.filter((e) => !e.summary && !e.path.endsWith('.css'));
    return bare.length ? `- **No summary** (${bare.length}; add a header comment or a \`summaries\` entry):\n${bare.map((e) => `  - ${fileLink(e.path)}`).join('\n')}` : '- Every source file has a summary.';
  })(),
  notesWithoutBlock.length ? `- **System notes missing their \`vault-sync:system\` block**: ${notesWithoutBlock.map((p) => `\`${p}\``).join(', ')}` : '',
  stale.length ? `- **Notes whose file is gone** (${PRUNE ? 'moved to Archive' : 'run with --prune to archive'}):\n${stale.map((p) => `  - \`${p}\``).join('\n')}` : '- No stale notes.',
  broken.length ? `- **Broken links** (${broken.length}):\n${broken.slice(0, 60).map((b) => `  - \`${b.in}\` → \`${b.to}\``).join('\n')}` : '- No broken links.',
  '',
  '## Changed files since the last sync',
  previous ? [...drift.added.map((f) => `- added \`${f}\``), ...drift.modified.map((f) => `- modified \`${f}\``), ...drift.removed.map((f) => `- removed \`${f}\``)].join('\n') || '- none' : '- (first sync)',
].filter((l) => l !== '').join('\n');

if (!CHECK) {
  put(mapNote('Vault Sync Report'), `${frontmatter({ type: 'report', project: 'Emberglade', generated: 'vault-sync', tags: ['emberglade', 'emberglade/map'] })}${report}\n`);
  const logPath = mapNote('Vault Sync Log');
  const entry = `| ${NOW.toISOString().slice(0, 16).replace('T', ' ')} | \`${BRANCH}\` | \`${HEAD.split(' ')[0]}\` | ${created.length} | ${changed.length} | ${previous ? `+${drift.added.length} ~${drift.modified.length} -${drift.removed.length}` : 'first sync'} |`;
  const log = exists(logPath) ? readVault(logPath) : `${frontmatter({ type: 'log', project: 'Emberglade', generated: 'vault-sync', tags: ['emberglade', 'emberglade/map'] })}# Vault Sync Log\n\nOne row per sync, newest first.\n\n| When (UTC) | Branch | HEAD | Created | Updated | Repo drift |\n| --- | --- | --- | ---: | ---: | --- |\n`;
  const at = log.indexOf('| --- |');
  const lineEnd = log.indexOf('\n', at);
  put(logPath, `${log.slice(0, lineEnd + 1)}${entry}\n${log.slice(lineEnd + 1)}`);
  put(MANIFEST, JSON.stringify(manifest, null, 1));
}

if (DIGEST) {
  const digest = [...entries.values()].filter((e) => e.kind === 'code' || e.kind === 'test' || e.kind === 'project').map((e) => ({ path: e.path, system: e.system, lines: e.lines, summary: e.summary, exports: e.exports?.slice(0, 12), imports: e.imports.filter((i) => i.file).map((i) => i.file), importedBy: e.importedBy.size, tested: e.tested ? [...e.tested] : undefined }));
  fs.writeFileSync(path.resolve(DIGEST), JSON.stringify({ skills: skills.map((s) => ({ name: s.name, description: s.description, mentions: s.mentions })), docs: docEntries.map((d) => ({ path: d.path, title: d.title, summary: d.summary, systems: d.systems })), files: digest }, null, 1));
}

console.log(report.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1'));
