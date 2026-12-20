/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Writes `llms.txt` and a Markdown copy of every guide and top-level API page
 * into the docs output, so agents can read the published site without
 * rendering HTML. Runs on every build: the CDN publish runs plain
 * `npm run docs`, and CI's docs build checks the links on each PR. The work
 * lives in llmsOutput.js.
 *
 * Hooks `Renderer.EVENT_END` synchronously, like apiIndexPlugin.js: the router
 * is only live until render ends, and every HTML page exists by then, so the
 * link check can see them.
 *
 * @type {import("typedoc").PluginHost}
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Renderer } from 'typedoc';

import { writeLlms } from './llmsOutput.js';

const HERE = dirname(fileURLToPath(import.meta.url));

function packageVersion() {
  return JSON.parse(readFileSync(resolve(HERE, '../../package.json'), 'utf8'))
    .version;
}

export function load(app) {
  app.renderer.on(Renderer.EVENT_END, (event) =>
    writeLlms(app, event, packageVersion())
  );
}
