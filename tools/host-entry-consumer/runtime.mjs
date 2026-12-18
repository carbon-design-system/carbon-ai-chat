/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';

/**
 * The host entries, by folder and tag suffix. The `cds-aichat` entry and the
 * deprecated `cds-aichat-custom-element` entry each register both of those
 * tags; the alias tag's class is a subclass of the default export. The 1.x
 * entries load through the `dist` alias, as 1.x hosts import them.
 */
const HOSTS = [
  { folder: 'cds-aichat-container', suffix: 'aichat-container', dist: true },
  {
    folder: 'cds-aichat',
    suffix: 'aichat',
    alsoRegisters: ['aichat-custom-element'],
  },
  {
    folder: 'cds-aichat-custom-element',
    suffix: 'aichat-custom-element',
    alsoRegisters: ['aichat'],
    dist: true,
  },
];

async function prepareHost(consumer, tree, host) {
  const name = `${tree}-${host.folder}`;
  const prefix = tree === 'es' ? 'cds' : 'cds-custom';
  // The manifest names the packed file; a 1.x import keeps the dist alias.
  const modulePath = `${tree}/web-components/${host.folder}/index.js`;
  const specifier = `@carbon/ai-chat/${host.dist ? 'dist/' : ''}${modulePath}`;
  const script = `
import Host from '${specifier}';
const tag = '${prefix}-${host.suffix}';
const registers = (name) => {
  const registered = customElements.get(name);
  return registered === Host || registered?.prototype instanceof Host;
};
if (!registers(tag)) throw new Error('The default host export must register its tag.');
for (const other of ${JSON.stringify(host.alsoRegisters ?? [])}) {
  if (!registers('${prefix}-' + other)) throw new Error('The entry must also register ${prefix}-' + other + '.');
}
const attributes = Host.observedAttributes;
window.hostRuntime = {
  module: ${JSON.stringify(modulePath)},
  tag: 'cds-${host.suffix}', actualTag: tag, attributes,
  properties: [...Host.elementProperties].filter(([, options]) => !options.state)
    .map(([name, options]) => ({ name, attribute: options.attribute ?? true, type: options.type?.name })),
  defaultExportRegistered: registers(tag),
};
window.hostInstances = [];
window.hostSends = [];
window.hostRenders = 0;
const element = document.createElement(tag);
element.style.cssText = 'display:block;inline-size:800px;block-size:700px';
element.openChatByDefault = true;
element.launcher = { isOn: false };
element.messaging = { customSendMessage(message) { window.hostSends.push(message); } };
element.onBeforeRender = instance => window.hostInstances.push(instance);
element.onAfterRender = () => { window.hostRenders += 1; };
window.hostElement = element;
document.body.append(element);
`;
  await writeFile(join(consumer, `${name}.js`), script);
  await writeFile(
    join(consumer, `${name}.html`),
    `<!doctype html><html><head><meta charset="UTF-8"></head><body><script type="module" src="./${name}.js"></script></body></html>`
  );
  const outDir = `host-proof-${name}`;
  await build({
    root: consumer,
    configFile: false,
    logLevel: 'warn',
    build: { outDir, rollupOptions: { input: join(consumer, `${name}.html`) } },
  });
  return { name, prefix, outDir };
}

async function sendAndRemount(page) {
  await page.waitForFunction(() => window.hostRenders === 1);
  await page.evaluate(async () => {
    await window.hostInstances[0].send('Packed host first mount');
    window.hostElement.remove();
    await new Promise((resolve) => setTimeout(resolve, 100));
    document.body.append(window.hostElement);
  });
  await page.waitForFunction(() => window.hostRenders === 2);
  return page.evaluate(async () => {
    if (window.hostInstances[0] === window.hostInstances[1]) {
      throw new Error('A detached remount must create a fresh chat instance.');
    }
    await window.hostInstances[1].send('Packed host second mount');
    return {
      renders: window.hostRenders,
      sends: window.hostSends
        .map((message) => message.input?.text)
        .filter((text) => text?.startsWith('Packed host ')),
      requests: window.hostSends.map((message) => message.input?.text),
      freshInstance: true,
    };
  });
}

async function inspectHost(page, prefix) {
  const input = page.getByTestId('input_field');
  await input.waitFor({ state: 'visible' });
  assert.ok(
    (await input.boundingBox()).width > 0,
    'The chat input must have nonzero width.'
  );
  return page.evaluate((prefix) => {
    const collect = (root) => {
      const elements = [];
      for (const element of root.querySelectorAll('*')) {
        elements.push(element);
        if (element.shadowRoot) {
          elements.push(...collect(element.shadowRoot));
        }
      }
      return elements;
    };
    const tags = collect(document)
      .filter((element) => element.localName.startsWith('cds-'))
      .map((element) => ({
        tag: element.localName,
        upgraded:
          !!customElements.get(element.localName) &&
          element instanceof customElements.get(element.localName),
      }));
    if (tags.some((item) => !item.upgraded)) {
      throw new Error('Every rendered custom element must upgrade.');
    }
    if (
      prefix === 'cds-custom' &&
      tags.some((item) => !item.tag.startsWith('cds-custom-'))
    ) {
      throw new Error(
        'The custom host must retain its fixed prefix throughout.'
      );
    }
    return { ...window.hostRuntime, tags };
  }, prefix);
}

async function checkHost(consumer, browser, tree, host) {
  const { name, prefix, outDir } = await prepareHost(consumer, tree, host);
  const server = await preview({
    root: consumer,
    configFile: false,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  });
  const context = await browser.newContext();
  const errors = [];
  let page;
  try {
    page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(`${server.resolvedUrls.local[0]}${name}.html`);
    const lifecycle = await sendAndRemount(page);
    assert.deepEqual(lifecycle.sends, [
      'Packed host first mount',
      'Packed host second mount',
    ]);
    const runtime = await inspectHost(page, prefix);
    await page.waitForTimeout(100);
    assert.deepEqual(
      errors,
      [],
      'The isolated host must have no asynchronous browser errors.'
    );
    await page.screenshot({
      path: join(consumer, `${name}.png`),
      fullPage: true,
    });
    const result = { ...runtime, ...lifecycle, errors };
    await writeFile(
      join(consumer, `${name}-runtime.json`),
      JSON.stringify(result, null, 2)
    );
    console.log(
      `${name}: isolated production host import, send/remount, and ${runtime.tags.length} upgraded tags passed.`
    );
    return result;
  } catch (error) {
    await writeFile(
      join(consumer, `${name}-failure.json`),
      JSON.stringify({ error: String(error), errors }, null, 2)
    );
    await page
      ?.screenshot({
        path: join(consumer, `${name}-failure.png`),
        fullPage: true,
      })
      .catch(() => {});
    throw error;
  } finally {
    await context.close();
    await new Promise((resolve) => server.httpServer.close(resolve));
  }
}

export async function collectHostRuntime(consumer) {
  const browser = await chromium.launch();
  try {
    const results = {};
    for (const tree of ['es']) {
      results[tree] = [];
      for (const host of HOSTS) {
        results[tree].push(await checkHost(consumer, browser, tree, host));
      }
    }
    return results;
  } finally {
    await browser.close();
  }
}
