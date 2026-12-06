#!/usr/bin/env node
// Prints a "new pull request" (GitHub) or "new merge request" (GitLab) link with the title and
// description already filled in, for the current branch against a base branch.
//
//   node pr-link.mjs --title "..." --body-file body.md [--base main] [--head branch] [--remote origin]
//
// Needs no login: the link opens the host's own form, and the person submits it there.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const tryGit = (...a) => { try { return git(...a); } catch { return ''; } };
const fail = (msg) => { console.error(msg); process.exit(1); };

const remote = opt('remote') ?? 'origin';
const head = opt('head') ?? git('rev-parse', '--abbrev-ref', 'HEAD');
const base = opt('base') || tryGit('symbolic-ref', '--short', `refs/remotes/${remote}/HEAD`).replace(`${remote}/`, '');
const title = opt('title') ?? '';
const bodyFile = opt('body-file');
let body = bodyFile ? readFileSync(bodyFile, 'utf8').replace(/\r\n/g, '\n').trim() : '';

if (!base) fail('No base branch: pass --base (the remote has no default branch recorded).');
if (head === 'HEAD') fail('Detached HEAD: check out a branch first.');
if (head === base) fail(`You are on the base branch "${base}": create a feature branch first.`);

// https://host/owner/repo(.git), git@host:owner/repo(.git), ssh://git@host[:port]/owner/repo(.git)
const url = git('remote', 'get-url', remote);
const m = url.match(/^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/(?:[^@/]+@)?|[^@/]+@)([^/:]+)(?::\d+)?[/:](.+?)(?:\.git)?\/?$/);
if (!m) fail(`Cannot read host and repository from remote URL: ${url}`);
const [, host, path] = m;

const e = encodeURIComponent;
const ref = (branch) => branch.split('/').map(e).join('/'); // a branch in a URL path keeps its slashes
const build = (b) => host.includes('gitlab')
  ? `https://${host}/${path}/-/merge_requests/new?` + [
      ['merge_request[source_branch]', head], ['merge_request[target_branch]', base],
      ['merge_request[title]', title], ['merge_request[description]', b],
    ].map(([k, v]) => `${e(k)}=${e(v)}`).join('&')
  : `https://${host}/${path}/compare/${ref(base)}...${ref(head)}?quick_pull=1&title=${e(title)}&body=${e(b)}`;

// Browsers and hosts reject very long URLs: keep the link under ~7.5 KB, and say so if the body was cut.
const LIMIT = 7500;
let link = build(body), trimmed = false;
while (link.length > LIMIT && body.length) {
  body = body.slice(0, Math.floor(body.length * 0.9));
  trimmed = true;
  link = build(body + '\n\n…(description shortened to fit the link)');
}
console.log(JSON.stringify({ host, repo: path, base, head, trimmed, link }, null, 2));
