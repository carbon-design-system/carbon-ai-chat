/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BOT_LOGIN,
  createApi,
  listFirstParentCommits,
  parseClosingRefs,
  pickMergedPull,
  run,
} from './close-issues-on-next.mjs';

const REPO = 'carbon-design-system/carbon-ai-chat';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (c) => c.repeat(40);
const S = sha('a');
const BEFORE = sha('b');

function repoRef(fullName = REPO) {
  return { full_name: fullName };
}

function pull({
  number = 7,
  body = 'Closes #10',
  base = 'next',
  head = 'feature',
  headRepo = REPO,
  merged = true,
  mergeSha = S,
} = {}) {
  return {
    number,
    body,
    merged_at: merged ? '2026-12-05T00:00:00Z' : null,
    merge_commit_sha: mergeSha,
    base: { ref: base, repo: repoRef() },
    head: { ref: head, repo: repoRef(headRepo) },
  };
}

function issue(number, overrides = {}) {
  return {
    number,
    state: 'open',
    repository_url: `https://api.github.com/repos/${REPO}`,
    ...overrides,
  };
}

/** A fake API over fixed data that records every write. */
function fakeApi({
  pulls = {},
  issues = {},
  comments = {},
  failClose = [],
} = {}) {
  const writes = [];
  return {
    writes,
    getCommitPulls: async (commit) => pulls[commit] ?? [],
    getIssue: async (number) => issues[number] ?? { skip: 'not found' },
    listIssueComments: async (number) => comments[number] ?? [],
    async createComment(number, body) {
      writes.push({ type: 'comment', number, body });
    },
    async closeIssue(number) {
      if (failClose.includes(number)) {
        throw new Error('HTTP 500');
      }
      writes.push({ type: 'close', number, state_reason: 'completed' });
    },
  };
}

/** A fake git whose rev-list returns `shas`. */
function fakeGit(shas, { ancestor = true } = {}) {
  const calls = [];
  const git = (args) => {
    calls.push(args);
    if (args[0] === 'merge-base') {
      if (!ancestor) {
        throw new Error('not an ancestor');
      }
      return '';
    }
    if (args[0] === 'rev-list') {
      return `${shas.join('\n')}\n`;
    }
    throw new Error(`unexpected git ${args.join(' ')}`);
  };
  git.calls = calls;
  return git;
}

test('closes an open issue named by a PR merged into next', async () => {
  const api = fakeApi({
    pulls: { [S]: [pull({ number: 7, body: 'Closes #10' })] },
    issues: { 10: { issue: issue(10) } },
  });
  const { rows, failed } = await run({
    before: BEFORE,
    after: S,
    repo: REPO,
    git: fakeGit([S]),
    api,
  });
  assert.equal(failed, false);
  assert.deepEqual(api.writes, [
    {
      type: 'comment',
      number: 10,
      body: 'Closed by #7, which merged into `next`.\n\n<!-- close-on-next pr=7 -->',
    },
    { type: 'close', number: 10, state_reason: 'completed' },
  ]);
  assert.deepEqual(rows, [{ commit: S, pr: 7, ref: '#10', result: 'closed' }]);
});

test('parses each closing keyword and reference form', () => {
  const forms = [
    'close #10',
    'Closes: #10',
    'FIXED #10',
    'resolves #10',
    'Fix carbon-design-system/carbon-ai-chat#10',
    'Resolved Carbon-Design-System/Carbon-AI-Chat#10',
    'closed https://github.com/carbon-design-system/carbon-ai-chat/issues/10',
    'Some text.\n\n> Fixes #10 too.',
  ];
  for (const body of forms) {
    assert.deepEqual(
      parseClosingRefs(body, REPO),
      { local: [10], external: [] },
      body
    );
  }
  assert.deepEqual(
    parseClosingRefs('Closes #3, fixes #4\nResolves #3', REPO).local,
    [3, 4]
  );
});

test('ignores references without a closing keyword', () => {
  const none = [
    'Part of #10',
    'Closes #',
    'prefixes #10',
    'Closes #10abc',
    '```\nCloses #10\n```',
    '~~~md\nCloses #10\n~~~',
    'Intro.\n\n    Closes #10',
    'Use `Closes #10` to close.',
    'Use ``Closes #10 `x` `` here.',
    '<!-- Closes #10 -->',
    '<!--\nTemplate help.\nCloses #10\n-->',
  ];
  for (const body of none) {
    assert.deepEqual(
      parseClosingRefs(body, REPO),
      { local: [], external: [] },
      body
    );
  }
  assert.deepEqual(parseClosingRefs(null, REPO), { local: [], external: [] });
  assert.deepEqual(parseClosingRefs('Closes #1, #2', REPO).local, [1]);
  // Text after a closed fence or comment still counts.
  assert.deepEqual(
    parseClosingRefs(
      '```\nx\n```\n<!-- y -->\nCloses #5\n- item\n\n    Fixes #6',
      REPO
    ).local,
    [5, 6]
  );
});

test('selects a rebased PR only at its merge commit', async () => {
  const [c1, c2, c3] = [sha('1'), sha('2'), sha('3')];
  const rebased = pull({ number: 9, body: 'Fixes #10', mergeSha: c3 });
  const api = fakeApi({
    pulls: { [c1]: [rebased], [c2]: [rebased], [c3]: [rebased] },
    issues: { 10: { issue: issue(10) } },
  });
  const { rows } = await run({
    before: BEFORE,
    after: c3,
    repo: REPO,
    dryRun: true,
    git: fakeGit([c1, c2, c3]),
    api,
  });
  assert.deepEqual(
    rows.map((row) => [row.commit, row.pr, row.result]),
    [
      [c1, undefined, 'no merged PR into next'],
      [c2, undefined, 'no merged PR into next'],
      [c3, 9, 'would close'],
    ]
  );
  assert.equal(
    pickMergedPull(c1, [rebased], { bases: ['next'], repo: REPO }),
    undefined
  );
});

test('closes nothing for a main to next merge', async () => {
  const [s1, s2] = [sha('1'), sha('2')];
  const api = fakeApi({
    pulls: {
      [s1]: [pull({ number: 20, base: 'main', mergeSha: s1 })],
      [s2]: [pull({ number: 21, head: 'main', mergeSha: s2 })],
    },
    issues: { 10: { issue: issue(10) } },
  });
  const { rows, failed } = await run({
    before: BEFORE,
    after: s2,
    repo: REPO,
    git: fakeGit([s1, s2]),
    api,
  });
  assert.equal(failed, false);
  assert.deepEqual(api.writes, []);
  assert.deepEqual(rows, [
    { commit: s1, result: 'no merged PR into next' },
    { commit: s2, result: 'no merged PR into next' },
  ]);
  // A fork's branch named main is not a sync.
  assert.equal(
    pickMergedPull(
      s2,
      [pull({ head: 'main', headRepo: 'someone/fork', mergeSha: s2 })],
      {
        bases: ['next'],
        repo: REPO,
      }
    )?.number,
    7
  );
  // An open or unmerged PR never counts.
  assert.equal(
    pickMergedPull(S, [pull({ merged: false })], {
      bases: ['next'],
      repo: REPO,
    }),
    undefined
  );
});

test('skips closed, marked, and non-issue references', async () => {
  const marker = '<!-- close-on-next pr=7 -->';
  const api = fakeApi({
    pulls: {
      [S]: [
        pull({
          body: 'Closes #1\nCloses #2\nCloses #3\nCloses #4\nCloses #5\nCloses #6\nCloses #7',
        }),
      ],
    },
    issues: {
      1: { issue: issue(1, { state: 'closed' }) },
      2: { issue: issue(2) },
      3: { issue: issue(3) },
      4: { issue: issue(4, { pull_request: {} }) },
      6: { skip: 'transferred' },
      7: {
        issue: issue(7, {
          repository_url: 'https://api.github.com/repos/other/repo',
        }),
      },
    },
    comments: {
      2: [{ user: { login: BOT_LOGIN }, body: `Closed by #7.\n\n${marker}` }],
      3: [{ user: { login: 'someone' }, body: marker }],
    },
  });
  const { rows, failed } = await run({
    before: BEFORE,
    after: S,
    repo: REPO,
    git: fakeGit([S]),
    api,
  });
  assert.equal(failed, false);
  assert.deepEqual(
    rows.map((row) => [row.ref, row.result]),
    [
      ['#1', 'skipped: already closed'],
      ['#2', 'skipped: already commented'],
      ['#3', 'closed'],
      ['#4', 'skipped: pull request'],
      ['#5', 'skipped: not found'],
      ['#6', 'skipped: transferred'],
      ['#7', 'skipped: transferred'],
    ]
  );
  assert.deepEqual(
    api.writes.map((write) => [write.type, write.number]),
    [
      ['comment', 3],
      ['close', 3],
    ]
  );
});

test('reports other-repository references', async () => {
  const api = fakeApi({
    pulls: {
      [S]: [
        pull({
          body: 'Closes carbon-design-system/carbon#5\nFixes https://github.com/other/repo/issues/6',
        }),
      ],
    },
  });
  const { rows } = await run({
    before: BEFORE,
    after: S,
    repo: REPO,
    git: fakeGit([S]),
    api,
  });
  assert.deepEqual(
    rows.map((row) => [row.ref, row.result]),
    [
      ['carbon-design-system/carbon#5', 'not closed: other repository'],
      ['other/repo#6', 'not closed: other repository'],
    ]
  );
  assert.deepEqual(api.writes, []);
});

test('dry run makes no writes', async () => {
  const api = fakeApi({
    pulls: { [S]: [pull({ body: 'Closes #10' })] },
    issues: { 10: { issue: issue(10) } },
  });
  const { rows, failed } = await run({
    before: BEFORE,
    after: S,
    repo: REPO,
    dryRun: true,
    git: fakeGit([S]),
    api,
  });
  assert.equal(failed, false);
  assert.deepEqual(api.writes, []);
  assert.equal(rows[0].result, 'would close');
});

test('dry run sends only GET requests', async () => {
  const methods = [];
  const fetch = async (url, init) => {
    methods.push(init.method);
    assert.equal(init.redirect, 'manual');
    let body = issue(10);
    if (url.includes('/pulls')) {
      body = [pull({ body: 'Closes #10' })];
    } else if (url.includes('/comments')) {
      body = [];
    }
    return new Response(JSON.stringify(body), { status: 200 });
  };
  await run({
    before: BEFORE,
    after: S,
    repo: REPO,
    dryRun: true,
    git: fakeGit([S]),
    api: createApi({ token: 't', repo: REPO, fetch }),
  });
  assert.deepEqual([...new Set(methods)], ['GET']);
});

test('follows Link headers to read every page', async () => {
  const api = 'https://api.github.com';
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    const second = url.includes('page=2');
    return new Response(
      JSON.stringify([second ? { number: 2 } : { number: 1 }]),
      {
        status: 200,
        headers: second
          ? {}
          : {
              link: `<${api}/repos/${REPO}/commits/${S}/pulls?per_page=100&page=2>; rel="next"`,
            },
      }
    );
  };
  const pulls = await createApi({
    token: 't',
    repo: REPO,
    fetch,
  }).getCommitPulls(S);
  assert.deepEqual(
    pulls.map((item) => item.number),
    [1, 2]
  );
  assert.equal(urls.length, 2);
});

test('refuses a Link header that names another host, and sends nothing there', async () => {
  const urls = [];
  const tokens = [];
  const fetch = async (url, init) => {
    urls.push(url);
    tokens.push(init.headers.Authorization);
    // A missing guard would follow the link; stop it so the test fails, not hangs.
    if (urls.length > 3) {
      return new Response('[]', { status: 200 });
    }
    return new Response(JSON.stringify([{ number: 1 }]), {
      status: 200,
      headers: { link: '<https://example.com/steal?page=2>; rel="next"' },
    });
  };
  await assert.rejects(
    createApi({ token: 'secret', repo: REPO, fetch }).getCommitPulls(S),
    /outside api\.github\.com/
  );
  assert.deepEqual(
    urls.filter((url) => !url.startsWith('https://api.github.com/')),
    []
  );
  assert.equal(urls.length, 1);
  assert.deepEqual(tokens, ['Bearer secret']);
});

test('live run comments, then closes as completed, over REST', async () => {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push([
      init.method,
      url.replace(`https://api.github.com/repos/${REPO}`, ''),
      init.body,
    ]);
    if (url.includes('/issues/11')) {
      return new Response(null, { status: 301 });
    }
    let body = issue(10);
    if (url.includes('/pulls')) {
      body = [pull({ body: 'Closes #10\nCloses #11' })];
    } else if (url.includes('/comments')) {
      body = [];
    }
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const { rows } = await run({
    before: BEFORE,
    after: S,
    repo: REPO,
    git: fakeGit([S]),
    api: createApi({ token: 't', repo: REPO, fetch }),
  });
  assert.deepEqual(
    rows.map((row) => [row.ref, row.result]),
    [
      ['#10', 'closed'],
      ['#11', 'skipped: transferred'],
    ]
  );
  const writes = requests.filter(([method]) => method !== 'GET');
  assert.deepEqual(writes, [
    [
      'POST',
      '/issues/10/comments',
      JSON.stringify({
        body: 'Closed by #7, which merged into `next`.\n\n<!-- close-on-next pr=7 -->',
      }),
    ],
    [
      'PATCH',
      '/issues/10',
      JSON.stringify({ state: 'closed', state_reason: 'completed' }),
    ],
  ]);
});

test('keeps going after a failed write', async () => {
  const api = fakeApi({
    pulls: { [S]: [pull({ body: 'Closes #10\nCloses #11' })] },
    issues: { 10: { issue: issue(10) }, 11: { issue: issue(11) } },
    failClose: [10],
  });
  const { rows, failed } = await run({
    before: BEFORE,
    after: S,
    repo: REPO,
    git: fakeGit([S]),
    api,
  });
  assert.equal(failed, true);
  assert.deepEqual(
    rows.map((row) => [row.ref, row.result]),
    [
      ['#10', 'commented, close failed: close by hand'],
      ['#11', 'closed'],
    ]
  );
});

test('falls back to the pushed head for unusual ranges', () => {
  const after = sha('f');
  const unused = () => {
    throw new Error('git should not run');
  };
  assert.deepEqual(
    listFirstParentCommits({
      before: sha('0'),
      after,
      git: fakeGit([sha('1'), sha('2')]),
    }),
    [after]
  );
  assert.deepEqual(
    listFirstParentCommits({ before: BEFORE, after, git: unused }),
    [after]
  );
  assert.deepEqual(
    listFirstParentCommits({
      before: BEFORE,
      after,
      git: fakeGit([], { ancestor: false }),
    }),
    [after]
  );
  const many = Array.from({ length: 5 }, (_, i) => sha(String(i + 1)));
  const warnings = [];
  assert.deepEqual(
    listFirstParentCommits({
      before: BEFORE,
      after,
      git: fakeGit(many),
      limit: 3,
      warn: (message) => warnings.push(message),
    }),
    many.slice(-3)
  );
  assert.equal(warnings.length, 1);

  const cli = spawnSync(
    process.execPath,
    [
      'scripts/close-issues-on-next.mjs',
      '--before',
      'HEAD;touch x',
      '--after',
      after,
      '--dry-run',
    ],
    {
      cwd: root,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, GITHUB_TOKEN: 't' },
    }
  );
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /--before must be a full 40-character commit SHA/);
});

test('workflow keeps a push-only trigger and minimal permissions', () => {
  const text = readFileSync(
    join(root, '.github/workflows/close-issues-on-next.yml'),
    'utf8'
  );
  const lines = text.split('\n');
  const block = (header, indent) => {
    const start = lines.indexOf(header);
    assert.notEqual(start, -1, `missing ${header}`);
    const out = [];
    for (const line of lines.slice(start + 1)) {
      if (line.trim() && !line.startsWith(' '.repeat(indent + 2))) {
        break;
      }
      if (line.trim() && !line.trim().startsWith('#')) {
        out.push(line.trim());
      }
    }
    return out;
  };
  assert.deepEqual(block('on:', 0), ['push:', 'branches: [next]']);
  assert.ok(lines.includes('permissions: {}'), 'top-level permissions: {}');
  assert.equal(
    lines.filter((line) => /^\S/.test(line) && /^permissions:/.test(line))
      .length,
    1
  );
  assert.deepEqual(block('    permissions:', 4).sort(), [
    'contents: read',
    'issues: write',
    'pull-requests: read',
  ]);
  assert.equal(
    lines.filter((line) => /^\s+permissions:/.test(line)).length,
    1,
    'one job-level permissions block'
  );
  const runLines = lines.filter((line) => /^\s*(?:- )?run:/.test(line));
  assert.ok(runLines.length > 0);
  for (const line of runLines) {
    assert.doesNotMatch(line, /\$\{\{/, line);
  }
  assert.doesNotMatch(text, /\brun: [|>]/, 'run steps stay on one line');
});
