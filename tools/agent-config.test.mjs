/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { evaluate, loadList } from './agent-guard.mjs';
import {
  BOB_MATCHER,
  LIST_PATH,
  outputs,
  run,
  toClaude,
  toCodexHooks,
  toCodexRules,
} from './sync-agent-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GUARD = join(ROOT, 'tools/agent-guard.mjs');
const list = loadList(ROOT);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'agent-config-'));
  mkdirSync(join(root, 'tools'), { recursive: true });
  cpSync(join(ROOT, LIST_PATH), join(root, LIST_PATH));
  return root;
}

// Claude Code's Bash rule matching: text before the first `*` as written, `*`
// matches anything, and a trailing ` *` also matches the bare command.
function claudeMatches(rule, command) {
  const pattern = /^Bash\((.*)\)$/.exec(rule)[1];
  const body = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
    .replace(/ \.\*$/, '( .*)?');
  return new RegExp(`^${body}$`).test(command);
}

function guard(tool, payload) {
  return spawnSync('node', [GUARD, tool], {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
  });
}

test('committed files match the list', () => {
  assert.deepEqual(run({ root: ROOT, check: true }), []);
});

test('drift is reported', () => {
  const root = fixture();
  assert.deepEqual(run({ root, check: false }).length, 5);
  assert.deepEqual(run({ root, check: true }), []);
  writeFileSync(join(root, '.codex/rules/default.rules'), '# edited\n');
  const result = spawnSync(
    'node',
    [join(ROOT, 'tools/sync-agent-config.mjs'), '--check', '--root', root],
    { encoding: 'utf8' }
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /\.codex\/rules\/default\.rules differs/);
});

test('claude settings carry attribution off', () => {
  const settings = JSON.parse(toClaude(list));
  assert.deepEqual(settings.attribution, { commit: '', pr: '' });
});

test('claude deny matches list', () => {
  const { deny } = JSON.parse(toClaude(list)).permissions;
  const expected = [
    ...list.commands.map((entry) => `Bash(${entry.argv.join(' ')} *)`),
    ...list.patterns.map((entry) => `Bash(${entry.claude})`),
    ...list.paths.flatMap((entry) =>
      entry.deny === 'read+edit'
        ? [`Edit(/${entry.glob})`, `Read(/${entry.glob})`]
        : [`Edit(/${entry.glob})`]
    ),
  ];
  assert.deepEqual(deny, expected);
});

test('claude merge rule spares the merge queue and reads of a PR', () => {
  const { deny } = JSON.parse(toClaude(list)).permissions;
  const hits = (command) =>
    deny.some(
      (rule) => rule.startsWith('Bash(') && claudeMatches(rule, command)
    );
  assert.equal(hits('gh api repos/o/r/pulls/1/merge -X PUT'), true);
  assert.equal(hits('gh pr merge 12 --squash'), true);
  assert.equal(
    hits(
      "gh api graphql -f query='mutation($id: ID!) { enqueuePullRequest(input: {pullRequestId: $id}) { mergeQueueEntry { position } } }' -f id=PR_x"
    ),
    false
  );
  assert.equal(hits('gh api repos/o/r/pulls/1 --jq .merged'), false);
  assert.equal(hits('npm run format'), false);
  assert.equal(hits('prettierd --version'), false);
  assert.equal(hits('git checkout --detach abc'), false);
});

test('codex rules match list', () => {
  const rules = toCodexRules(list);
  for (const entry of list.commands) {
    assert.ok(
      rules.includes(`pattern = ${JSON.stringify(entry.argv)},`),
      entry.argv.join(' ')
    );
  }
  assert.equal(
    rules.match(/decision = "forbidden"/g).length,
    list.commands.length
  );
});

test('hook configs run the guard for each tool', () => {
  const codex = JSON.parse(toCodexHooks()).hooks.PreToolUse;
  assert.deepEqual(
    codex.map((group) => group.matcher),
    ['Bash', 'apply_patch']
  );
  assert.match(codex[0].hooks[0].command, /tools\/agent-guard\.mjs" codex$/);
  const bob = JSON.parse(outputs(list)['.bob/settings.json']).hooks.PreToolUse;
  assert.equal(bob[0].matcher, BOB_MATCHER);
  assert.match(bob[0].hooks[0].command, /tools\/agent-guard\.mjs" bob$/);
});

test('.bobignore lists only the release-owned paths', () => {
  const bobignore = outputs(list)['.bobignore'];
  const lines = bobignore
    .split('\n')
    .filter((line) => line && !line.startsWith('#'));
  assert.deepEqual(lines, [
    'packages/ai-chat/docs/api/markdown/**',
    'packages/ai-chat/docs/api/symbol-index.json',
  ]);
});

const cases = [
  [
    'bob',
    {
      tool_name: 'write_to_file',
      tool_input: { path: 'packages/ai-chat/node_modules/.bin/tsc' },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'write_to_file',
      tool_input: { path: 'packages/ai-chat/dist/.cache/x' },
    },
    true,
  ],
  [
    'bob',
    { tool_name: 'execute_command', tool_input: { command: 'npm run lint' } },
    false,
  ],
  [
    'bob',
    {
      tool_name: 'execute_command',
      tool_input: { command: 'git push origin x' },
    },
    false,
  ],
  [
    'bob',
    {
      tool_name: 'execute_command',
      tool_input: { command: 'npx prettier --write .' },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'execute_command',
      tool_input: { command: 'git status && git reset --hard' },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'execute_command',
      tool_input: { command: 'CI=1 ./node_modules/.bin/eslint .' },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'execute_command',
      tool_input: { command: 'gh api repos/o/r/pulls/1/merge -X PUT' },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'execute_command',
      tool_input: { command: 'gh api repos/o/r/pulls/1 --jq .merged' },
    },
    false,
  ],
  [
    'bob',
    {
      tool_name: 'write_to_file',
      tool_input: { path: 'packages/ai-chat/src/index.ts' },
    },
    false,
  ],
  [
    'bob',
    {
      tool_name: 'write_to_file',
      tool_input: { path: 'packages/ai-chat/dist/es/index.js' },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'apply_diff',
      tool_input: { path: '.claude/skills/caic-pr/SKILL.md' },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'write_file',
      tool_input: { path: join(ROOT, 'tools/agent-denylist.json') },
    },
    true,
  ],
  [
    'bob',
    {
      tool_name: 'write_file',
      tool_input: { path: '.claude/settings.local.json' },
    },
    false,
  ],
  [
    'bob',
    {
      tool_name: 'read_file',
      tool_input: { path: 'packages/ai-chat/dist/es/index.js' },
    },
    false,
  ],
  [
    'codex',
    { tool_name: 'Bash', tool_input: { command: 'git clean -fdx' } },
    true,
  ],
  [
    'codex',
    {
      tool_name: 'Bash',
      tool_input: { command: ['bash', '-lc', 'npm test && jest --watch'] },
    },
    true,
  ],
  [
    'codex',
    { tool_name: 'Bash', tool_input: { command: 'npm run test' } },
    false,
  ],
  [
    'codex',
    {
      tool_name: 'apply_patch',
      tool_input: {
        command:
          '*** Begin Patch\n*** Update File: packages/ai-chat/src/a.ts\n@@\n-a\n+b\n*** End Patch',
      },
    },
    false,
  ],
  [
    'codex',
    {
      tool_name: 'apply_patch',
      tool_input: {
        command:
          '*** Begin Patch\n*** Add File: packages/ai-chat/custom-elements.json\n+{}\n*** End Patch',
      },
    },
    true,
  ],
  [
    'codex',
    {
      tool_name: 'apply_patch',
      tool_input: {
        command:
          '*** Begin Patch\n*** Delete File: .codex/hooks.json\n*** End Patch',
      },
    },
    true,
  ],
];

for (const [tool, payload, blocked] of cases) {
  const label = payload.tool_input.command ?? payload.tool_input.path;
  test(`guard ${blocked ? 'blocks' : 'allows'} ${tool} ${payload.tool_name}: ${String(label).split('\n')[1] ?? label}`, () => {
    assert.equal(
      Boolean(evaluate({ cwd: ROOT, ...payload }, tool, { root: ROOT, list })),
      blocked
    );
  });
}

test('guard process exits 2 with the reason, 0 when allowed', () => {
  const blocked = guard('bob', {
    cwd: ROOT,
    tool_name: 'execute_command',
    tool_input: { command: 'git restore x' },
  });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /Blocked by tools\/agent-denylist\.json/);
  assert.equal(
    guard('bob', {
      cwd: ROOT,
      tool_name: 'execute_command',
      tool_input: { command: 'ls' },
    }).status,
    0
  );
});

test('guard fails open on malformed input', () => {
  assert.equal(guard('bob', 'not json').status, 0);
  assert.equal(
    guard(
      'codex',
      '{"tool_name": "apply_patch", "tool_input": {"command": 42}}'
    ).status,
    0
  );
});

test('generated JSON is stable', () => {
  const claude = readFileSync(join(ROOT, '.claude/settings.json'), 'utf8');
  assert.equal(claude, toClaude(list));
  assert.ok(claude.endsWith('}\n'));
});
