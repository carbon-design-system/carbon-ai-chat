/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @license
 */

// Checks the robots.txt that publish-site-root.yml uploads to the root of
// chat.carbondesignsystem.com. It parses the file the way RFC 9309 describes
// and checks that every crawler may read the published doc trees, prerelease
// ones included, so crawlers can read the noindex tags those pages carry
// once #3406 ships them.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const ROBOTS_URL = new URL('../.github/site-root/robots.txt', import.meta.url);

const CONTENT_SIGNAL_KEYS = ['ai-train', 'search', 'ai-input'];

// Paths from each publish workflow's DEST_DIR, including the prerelease trees.
const PUBLISHED_PATHS = [
  '/',
  '/versions.js',
  '/tag/latest/docs/',
  '/tag/latest/demo/',
  '/tag/next/docs/',
  '/tag/alpha/docs/',
  '/version/v1.2.0/docs/',
  '/version/v1.2.0-rc.0/docs/',
  '/components/tag/latest/',
  '/components/storybook/tag/next/',
  '/components/storybook/react/tag/alpha/',
  '/components/storybook/version/v1.2.0-rc.0/',
];

/**
 * Splits a robots.txt file into groups, as RFC 9309 section 2.1 describes.
 * Consecutive user-agent lines open one group; the lines after them belong to
 * it until the next user-agent line.
 *
 * @param {string} text The file's contents.
 * @returns {{agents: string[], rules: {allow: boolean, path: string}[], other: {key: string, value: string}[]}[]}
 */
function parseRobots(text) {
  const groups = [];
  let current;
  let lastWasAgent = false;
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) {
      return;
    }
    const match = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    assert.ok(match, `line ${index + 1} is not "key: value": ${raw}`);
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) {
        current = { agents: [], rules: [], other: [] };
        groups.push(current);
      }
      current.agents.push(value);
      lastWasAgent = true;
      return;
    }
    lastWasAgent = false;
    assert.ok(current, `line ${index + 1} comes before any User-Agent line`);
    if (key === 'allow' || key === 'disallow') {
      current.rules.push({ allow: key === 'allow', path: value });
    } else {
      current.other.push({ key, value });
    }
  });
  return groups;
}

/**
 * Picks the group a crawler obeys: the one naming its product token, else the
 * `*` group (RFC 9309 section 2.2.1). Tokens compare case-insensitively.
 *
 * @param {ReturnType<typeof parseRobots>} groups The parsed file.
 * @param {string} token The crawler's product token.
 * @returns {ReturnType<typeof parseRobots>} The matching groups, combined.
 */
function groupsFor(groups, token) {
  const named = groups.filter((group) =>
    group.agents.some((agent) => agent.toLowerCase() === token.toLowerCase())
  );
  return named.length
    ? named
    : groups.filter((group) => group.agents.includes('*'));
}

/**
 * Turns a rule path into a regular expression, honoring `*` and a final `$`.
 *
 * @param {string} path The rule path.
 * @returns {RegExp} The pattern, anchored at the start.
 */
function rulePattern(path) {
  const anchored = path.endsWith('$');
  const body = (anchored ? path.slice(0, -1) : path)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

/**
 * Decides whether a crawler may fetch a path: the longest matching rule wins,
 * and allow wins a tie (RFC 9309 section 2.2.2). No match means allowed.
 *
 * @param {ReturnType<typeof parseRobots>} groups The parsed file.
 * @param {string} token The crawler's product token.
 * @param {string} path The URL path.
 * @returns {boolean} Whether the path is allowed.
 */
function isAllowed(groups, token, path) {
  let best;
  for (const group of groupsFor(groups, token)) {
    for (const rule of group.rules) {
      if (rule.path === '' || !rulePattern(rule.path).test(path)) {
        continue;
      }
      const longer = !best || rule.path.length > best.path.length;
      const tieAllow = best && rule.path.length === best.path.length;
      if (longer || (tieAllow && rule.allow)) {
        best = rule;
      }
    }
  }
  return best ? best.allow : true;
}

function contentSignals(group) {
  return group.other.filter(({ key }) => key === 'content-signal');
}

const groups = parseRobots(readFileSync(ROBOTS_URL, 'utf8'));
const tokens = [...new Set(groups.flatMap((group) => group.agents))];

test('robots.txt has groups and a * group', () => {
  assert.ok(groups.length > 0, 'no groups');
  assert.ok(tokens.includes('*'), 'no User-Agent: * group');
});

test('every group carries one Content-Signal line, the same in each', () => {
  const lines = groups.map((group) => {
    const signals = contentSignals(group);
    assert.equal(
      signals.length,
      1,
      `group ${group.agents.join(', ')} has ${signals.length} Content-Signal lines`
    );
    return signals[0].value;
  });
  assert.equal(new Set(lines).size, 1, `Content-Signal lines differ: ${lines}`);
});

test('the Content-Signal line names each category once, yes or no', () => {
  const [value] = contentSignals(groups[0]).map((signal) => signal.value);
  const pairs = value.split(',').map((pair) => pair.trim().split('='));
  for (const pair of pairs) {
    assert.equal(pair.length, 2, `"${pair.join('=')}" is not key=value`);
    assert.ok(['yes', 'no'].includes(pair[1]), `${pair[0]}=${pair[1]}`);
  }
  assert.deepEqual(
    pairs.map(([key]) => key).sort(),
    [...CONTENT_SIGNAL_KEYS].sort()
  );
});

test('every listed crawler, and an unlisted one, may read the published trees', () => {
  for (const token of [...tokens, 'SomeUnlistedBot']) {
    for (const path of PUBLISHED_PATHS) {
      assert.ok(
        isAllowed(groups, token, path),
        `${token} may not read ${path}`
      );
    }
  }
});

test('the matcher follows RFC 9309 precedence', () => {
  const sample = parseRobots(
    [
      'User-Agent: *',
      'Disallow: /tag/',
      'Allow: /tag/latest/',
      'Disallow: /*.json$',
      '',
      'User-Agent: ExampleBot',
      'Disallow: /',
    ].join('\n')
  );
  assert.equal(isAllowed(sample, 'OtherBot', '/tag/next/docs/'), false);
  assert.equal(isAllowed(sample, 'OtherBot', '/tag/latest/docs/'), true);
  assert.equal(isAllowed(sample, 'OtherBot', '/a/b.json'), false);
  assert.equal(isAllowed(sample, 'OtherBot', '/a/b.json?x=1'), true);
  assert.equal(isAllowed(sample, 'examplebot', '/tag/latest/docs/'), false);
});
