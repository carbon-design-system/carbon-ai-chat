#!/usr/bin/env node
/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * close-issues-on-next.mjs — close the issues named by PRs merged into `next`.
 *
 * Temporary: GitHub closes "Closes #N" issues only for PRs into the default
 * branch. Remove this script, its test, and its workflow after 2.0.0 ships.
 *
 * For each first-parent commit in a push, it finds the merged PR into `next`
 * whose merge commit is that commit, reads the PR body with GitHub's
 * closing-keyword rules, and comments on and closes each open issue it names.
 *
 * Usage:
 *   node scripts/close-issues-on-next.mjs --before <sha> --after <sha>
 *     [--dry-run] [--base next,...] [--repo owner/name]
 *
 * The token comes from GITHUB_TOKEN or GH_TOKEN. --dry-run makes no writes.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const DEFAULT_REPO = 'carbon-design-system/carbon-ai-chat';
export const BOT_LOGIN = 'github-actions[bot]';
const COMMIT_LIMIT = 100;

const SHA = /^[0-9a-f]{40}$/;
const ZERO_SHA = /^0{40}$/;
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
const BRANCH = /^[A-Za-z0-9._/-]+$/;

const FENCE_OPEN = /^ {0,3}(`{3,}(?!.*`)|~{3,})/;
const LIST_ITEM = /^ {0,3}(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
const INDENTED = /^(?: {4}|\t)/;

// Inline code spans and HTML comments, leftmost first, so neither hides the
// other's delimiters. A code span stops at a blank line.
const INLINE_HIDDEN =
  /<!--[\s\S]*?(?:-->|$)|(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\1(?!`)/g;

const CLOSING =
  /(?<![A-Za-z0-9_])(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?[ \t]+(?:#(\d+)|([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)#(\d+)|https?:\/\/github\.com\/([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)\/issues\/(\d+))(?![A-Za-z0-9_])/gi;

/**
 * Drops fenced and indented code blocks. Indented lines inside a list stay,
 * since list content is indented too; this errs toward reading a reference.
 */
function stripCodeBlocks(text) {
  const kept = [];
  let fence = null;
  let previousBlank = true;
  let inCodeBlock = false;
  let inList = false;
  for (const line of text.split('\n')) {
    const blank = line.trim() === '';
    if (fence) {
      const close = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (
        close &&
        close[1][0] === fence[0] &&
        close[1].length >= fence.length
      ) {
        fence = null;
      }
      kept.push('');
      continue;
    }
    const open = line.match(FENCE_OPEN);
    if (open) {
      fence = open[1];
      kept.push('');
      previousBlank = false;
      inCodeBlock = false;
      continue;
    }
    if (
      !blank &&
      INDENTED.test(line) &&
      !inList &&
      (previousBlank || inCodeBlock)
    ) {
      inCodeBlock = true;
      kept.push('');
      continue;
    }
    if (!blank) {
      inCodeBlock = false;
      if (LIST_ITEM.test(line)) {
        inList = true;
      } else if (!/^[ \t]/.test(line)) {
        inList = false;
      }
    }
    previousBlank = blank;
    kept.push(line);
  }
  return kept.join('\n');
}

/**
 * Returns the issues a PR body closes under GitHub's rules: one keyword per
 * reference, outside code and HTML comments. Same-repo references come back as
 * numbers; other repositories as `owner/repo#N`. Both deduped, in body order.
 */
export function parseClosingRefs(body, repo) {
  const local = [];
  const external = [];
  if (typeof body !== 'string') {
    return { local, external };
  }
  const text = stripCodeBlocks(body.replace(/\r\n?/g, '\n')).replace(
    INLINE_HIDDEN,
    ' '
  );
  for (const match of text.matchAll(CLOSING)) {
    const [, shortNumber, slugRepo, slugNumber, urlRepo, urlNumber] = match;
    const targetRepo = slugRepo ?? urlRepo;
    const number = Number(shortNumber ?? slugNumber ?? urlNumber);
    if (!targetRepo || targetRepo.toLowerCase() === repo.toLowerCase()) {
      if (!local.includes(number)) {
        local.push(number);
      }
    } else {
      const ref = `${targetRepo}#${number}`;
      if (!external.includes(ref)) {
        external.push(ref);
      }
    }
  }
  return { local, external };
}

/**
 * Returns the merged PR into one of `bases` whose merge commit is `sha`, or
 * undefined. A PR whose head is this repo's `main` is a sync and never counts.
 */
export function pickMergedPull(sha, pulls, { bases, repo }) {
  const sameRepo = (r) => r?.full_name?.toLowerCase() === repo.toLowerCase();
  return pulls.find(
    (pull) =>
      pull.merged_at &&
      pull.merge_commit_sha === sha &&
      bases.includes(pull.base?.ref) &&
      sameRepo(pull.base?.repo) &&
      !(pull.head?.ref === 'main' && sameRepo(pull.head?.repo))
  );
}

/**
 * Returns the first-parent commits of `before..after`, oldest first. A new
 * branch, a force push, or a git failure falls back to `after` alone.
 */
export function listFirstParentCommits({
  before,
  after,
  git,
  limit = COMMIT_LIMIT,
  warn = () => {},
}) {
  if (ZERO_SHA.test(before)) {
    return [after];
  }
  let shas;
  try {
    git(['merge-base', '--is-ancestor', before, after]);
    shas = git([
      'rev-list',
      '--first-parent',
      '--reverse',
      `${before}..${after}`,
    ])
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    warn(`Could not walk ${before}..${after}; processing ${after} alone.`);
    return [after];
  }
  if (shas.length > limit) {
    warn(`${shas.length} commits pushed; processing the newest ${limit}.`);
    return shas.slice(-limit);
  }
  return shas;
}

async function closeIssue({ number, pr, repo, dryRun, api, markerAuthors }) {
  const found = await api.getIssue(number);
  if (found.skip) {
    return { result: `skipped: ${found.skip}` };
  }
  const { issue } = found;
  if (issue.pull_request) {
    return { result: 'skipped: pull request' };
  }
  if (
    !issue.repository_url
      ?.toLowerCase()
      .endsWith(`/repos/${repo.toLowerCase()}`)
  ) {
    return { result: 'skipped: transferred' };
  }
  if (issue.state !== 'open') {
    return { result: 'skipped: already closed' };
  }
  const marker = `<!-- close-on-next pr=${pr} -->`;
  const comments = await api.listIssueComments(number);
  if (
    comments.some(
      (comment) =>
        markerAuthors.includes(comment.user?.login) &&
        comment.body?.includes(marker)
    )
  ) {
    return { result: 'skipped: already commented' };
  }
  if (dryRun) {
    return { result: 'would close' };
  }
  try {
    await api.createComment(
      number,
      `Closed by #${pr}, which merged into \`next\`.\n\n${marker}`
    );
  } catch {
    return { result: 'comment failed', failed: true };
  }
  try {
    await api.closeIssue(number);
  } catch {
    return { result: 'commented, close failed: close by hand', failed: true };
  }
  return { result: 'closed' };
}

/**
 * Processes one push range. Returns one row per (PR, reference), plus a row
 * for each commit with no merged PR, and whether any read or write failed.
 */
export async function run({
  before,
  after,
  repo = DEFAULT_REPO,
  bases = ['next'],
  dryRun = false,
  git,
  api,
  log = () => {},
  markerAuthors = [BOT_LOGIN],
}) {
  const rows = [];
  let failed = false;
  const commits = listFirstParentCommits({ before, after, git, warn: log });
  for (const commit of commits) {
    let pull;
    try {
      pull = pickMergedPull(commit, await api.getCommitPulls(commit), {
        bases,
        repo,
      });
    } catch {
      rows.push({ commit, result: 'failed to read PRs' });
      failed = true;
      continue;
    }
    if (!pull) {
      rows.push({ commit, result: `no merged PR into ${bases.join(', ')}` });
      continue;
    }
    const pr = pull.number;
    const { local, external } = parseClosingRefs(pull.body, repo);
    if (local.length === 0 && external.length === 0) {
      rows.push({ commit, pr, result: 'no closing references' });
    }
    for (const ref of external) {
      rows.push({ commit, pr, ref, result: 'not closed: other repository' });
    }
    for (const number of local) {
      let outcome;
      try {
        outcome = await closeIssue({
          number,
          pr,
          repo,
          dryRun,
          api,
          markerAuthors,
        });
      } catch {
        outcome = { result: 'failed to read issue', failed: true };
      }
      rows.push({ commit, pr, ref: `#${number}`, result: outcome.result });
      failed ||= Boolean(outcome.failed);
    }
  }
  return { rows, failed };
}

function formatSummary(rows, { dryRun }) {
  const lines = [
    `### Close issues merged into next${dryRun ? ' (dry run)' : ''}`,
    '',
    '| Commit | PR | Issue | Result |',
    '| --- | --- | --- | --- |',
  ];
  for (const row of rows) {
    const pr = row.pr ? `#${row.pr}` : '';
    lines.push(
      `| ${row.commit.slice(0, 9)} | ${pr} | ${row.ref ?? ''} | ${row.result} |`
    );
  }
  if (rows.length === 0) {
    lines.push('| | | | no commits |');
  }
  return `${lines.join('\n')}\n`;
}

/**
 * A GitHub REST client over fetch. Redirects are not followed, so a
 * transferred issue's 301 reads as a skip.
 */
export function createApi({ token, repo, fetch: send = fetch }) {
  const base = 'https://api.github.com';
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'close-issues-on-next',
  };
  function request(method, url, body) {
    const target = url.startsWith('/') ? `${base}${url}` : url;
    // Paging follows Link headers; the token never leaves the API host.
    if (!target.startsWith(`${base}/`)) {
      throw new Error('Refusing a request outside api.github.com.');
    }
    return send(target, {
      method,
      headers: body
        ? { ...headers, 'Content-Type': 'application/json' }
        : headers,
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
  }
  async function expectOk(response, what) {
    if (!response.ok) {
      throw new Error(`${what} failed with HTTP ${response.status}`);
    }
    return response.json();
  }
  async function write(method, path, body, what) {
    await expectOk(await request(method, path, body), what);
  }
  async function paged(path, what) {
    const items = [];
    let next = `${path}${path.includes('?') ? '&' : '?'}per_page=100`;
    while (next) {
      const response = await request('GET', next);
      items.push(...(await expectOk(response, what)));
      next = response.headers
        .get('link')
        ?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    }
    return items;
  }
  return {
    getCommitPulls: (sha) =>
      paged(`/repos/${repo}/commits/${sha}/pulls`, 'Reading PRs'),
    async getIssue(number) {
      const response = await request('GET', `/repos/${repo}/issues/${number}`);
      if (response.status === 404 || response.status === 410) {
        return { skip: 'not found' };
      }
      if (response.status === 301) {
        return { skip: 'transferred' };
      }
      return { issue: await expectOk(response, 'Reading an issue') };
    },
    listIssueComments: (number) =>
      paged(`/repos/${repo}/issues/${number}/comments`, 'Reading comments'),
    createComment: (number, body) =>
      write(
        'POST',
        `/repos/${repo}/issues/${number}/comments`,
        { body },
        'Commenting'
      ),
    closeIssue: (number) =>
      write(
        'PATCH',
        `/repos/${repo}/issues/${number}`,
        { state: 'closed', state_reason: 'completed' },
        'Closing'
      ),
    async getViewerLogin() {
      const response = await request('GET', '/user');
      return (await expectOk(response, 'Reading the token user')).login;
    },
  };
}

/**
 * Parses and validates CLI arguments. Throws on anything a shell or git could
 * read as more than a value.
 */
function parseCli(argv, env = {}) {
  const { values } = parseArgs({
    args: argv,
    options: {
      before: { type: 'string' },
      after: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      base: { type: 'string', default: 'next' },
      repo: { type: 'string' },
    },
    strict: true,
  });
  for (const name of ['before', 'after']) {
    if (!SHA.test(values[name] ?? '')) {
      throw new Error(`--${name} must be a full 40-character commit SHA.`);
    }
  }
  const repo = values.repo ?? env.GITHUB_REPOSITORY ?? DEFAULT_REPO;
  if (!REPO.test(repo)) {
    throw new Error('--repo must look like owner/name.');
  }
  const bases = values.base.split(',').map((name) => name.trim());
  if (bases.some((name) => !BRANCH.test(name) || name.startsWith('-'))) {
    throw new Error('--base must be a comma-separated list of branch names.');
  }
  return {
    before: values.before,
    after: values.after,
    dryRun: values['dry-run'],
    bases,
    repo,
  };
}

async function main() {
  let options;
  try {
    options = parseCli(process.argv.slice(2), process.env);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!token) {
    console.error('Set GITHUB_TOKEN or GH_TOKEN.');
    process.exit(1);
  }
  const api = createApi({ token, repo: options.repo });
  const markerAuthors = [BOT_LOGIN];
  // Outside Actions, comments post as the token's user, so its markers count.
  if (process.env.GITHUB_ACTIONS !== 'true') {
    markerAuthors.push(await api.getViewerLogin());
  }
  const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
  const { rows, failed } = await run({
    ...options,
    git,
    api,
    markerAuthors,
    log: (message) => console.warn(message),
  });
  const summary = formatSummary(rows, options);
  process.stdout.write(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
  if (failed) {
    process.exit(1);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
