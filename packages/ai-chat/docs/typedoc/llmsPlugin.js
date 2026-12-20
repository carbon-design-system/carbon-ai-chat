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
 * Each page with a copy also links it through
 * `<link rel="alternate" type="text/markdown">`. Pages render before
 * `EVENT_END`, so the set of copies is worked out at `EVENT_BEGIN` from the
 * same data, and `EVENT_END` checks every link against the files written.
 *
 * @type {import("typedoc").PluginHost}
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { JSX, Renderer } from 'typedoc';

import { plannedMarkdownPages, writeLlms } from './llmsOutput.js';
import { alternateHref } from './llmsSerializer.js';

const HERE = dirname(fileURLToPath(import.meta.url));

function packageVersion() {
  return JSON.parse(readFileSync(resolve(HERE, '../../package.json'), 'utf8'))
    .version;
}

export function load(app) {
  let planned = new Set();
  const alternates = new Map();

  app.renderer.on(Renderer.EVENT_BEGIN, (event) => {
    planned = plannedMarkdownPages(app, event.project);
    alternates.clear();
  });

  app.renderer.hooks.on('head.begin', (context) => {
    const { url } = context.page;
    if (!planned.has(`${url}.md`)) {
      return JSX.createElement(JSX.Fragment, null);
    }
    const href = alternateHref(url);
    alternates.set(url, href);
    return JSX.createElement('link', {
      rel: 'alternate',
      type: 'text/markdown',
      href,
    });
  });

  app.renderer.on(Renderer.EVENT_END, (event) =>
    writeLlms(app, event, packageVersion(), alternates)
  );
}
