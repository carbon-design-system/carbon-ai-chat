/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Reads the built `es/`, so it needs a current build.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Runs a module script in a new Node process, in development mode. */
function runInNode(script) {
  const env = { ...process.env, NODE_ENV: 'development' };
  delete env.NODE_OPTIONS;
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', script],
    { cwd: packageRoot, env, encoding: 'utf8', timeout: 60000 }
  );
  assert.equal(result.status, 0, result.stderr);
  return result;
}

for (const entry of [
  '@carbon/ai-chat-components/es/components/aichat-messages-shell/index.js',
  '@carbon/ai-chat-components/es/react/messages-shell.js',
  '@carbon/ai-chat-components/es/globals/utils/aria-announcer-manager.js',
]) {
  test(`imports ${entry} in plain Node`, () => {
    const { stdout, stderr } = runInNode(`
      if ('window' in globalThis || 'document' in globalThis) {
        throw new Error('This needs a Node process with no DOM.');
      }
      await import(${JSON.stringify(entry)});
      console.log('loaded');
    `);
    assert.equal(stdout.trim(), 'loaded');
    assert.doesNotMatch(stderr, /announcements/);
  });
}

test('constructs the message list in plain Node', () => {
  const { stdout, stderr } = runInNode(`
    const { CDSAIChatMessagesShell } = await import(
      '@carbon/ai-chat-components/es/components/aichat-messages-shell/index.js'
    );
    const list = new CDSAIChatMessagesShell();
    console.log(list.announcements, list.streamingAnnouncement === '');
  `);
  assert.equal(stdout.trim(), 'undefined true');
  assert.doesNotMatch(stderr, /announcements/);
});

test('renders the React wrapper of the message list to a string', () => {
  const { stdout, stderr } = runInNode(`
    const { default: React } = await import('react');
    const { renderToString } = await import('react-dom/server');
    const { default: MessagesShell } = await import(
      '@carbon/ai-chat-components/es/react/messages-shell.js'
    );
    console.log(renderToString(
      React.createElement(MessagesShell, {
        streamingAnnouncement: 'Assistant is responding',
        announcer: { announce() {} },
      }, React.createElement('div', { id: 'a' }, 'Hello'))
    ));
  `);
  assert.match(
    stdout,
    /^<cds-aichat-messages-shell><div id="a">Hello<\/div><\/cds-aichat-messages-shell>/
  );
  assert.doesNotMatch(stderr, /announcements/);
});
