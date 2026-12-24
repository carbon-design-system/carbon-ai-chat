// @vitest-environment jsdom
// happy-dom 21 drops a sanitized <button> that DOMPurify keeps in browsers and jsdom.
/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  MarkdownItPlugin,
  PublicConfig,
  ViewType,
} from '../../../aiChatEntry.js';
import {
  allByRole,
  byRole,
  changeView,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  finishSend,
  instanceSender,
  mainPanelText,
  responseOf,
  startSend,
  textItem,
} from '../helpers/contract/index.js';

// How many times a drawn inline handler ran. The handlers count on the shared
// document: under jsdom in Vitest they run against jsdom's own window, not the
// test's global.
const clicks = () => {
  const count = document.body.dataset.contractClicks;
  return count === undefined ? undefined : Number(count);
};

const RAW_HTML = [
  'Before',
  '<a href="javascript:void(0)">Contract raw link</a>',
  '<button onclick="document.body.dataset.contractClicks = String(Number(document.body.dataset.contractClicks || 0) + 1)">Contract raw button</button>',
  '[Contract markdown link](https://example.com)',
  'after',
].join(' ');

/** Mounts a chat with this config, opens it, and adds a response with `text`. */
async function showResponse(text: string, config: Partial<PublicConfig> = {}) {
  const mount = await contractChat({
    ...config,
    messaging: { skipWelcome: true, ...config.messaging },
  });
  await changeView(mount.instance, ViewType.MAIN_WINDOW);
  await act(() =>
    mount.instance.messaging.addMessage(responseOf('r1', [textItem(text)]))
  );
  await waitFor(() => expect(mainPanelText()).toContain('after'));
  return mount;
}

/** A plugin that renders inline code as a `javascript:` link. */
function codeAsScriptLink(md: {
  renderer: {
    rules: Record<string, (tokens: { content: string }[], i: number) => string>;
  };
}): void {
  md.renderer.rules.code_inline = (tokens, index) =>
    `<a href="javascript:void(0)">${tokens[index].content}</a>`;
}

// @covers config.shouldSanitizeHTML
describe('shouldSanitizeHTML', () => {
  contractSetup();
  afterEach(() => {
    delete document.body.dataset.contractClicks;
  });

  it.each([
    ['unset', {}],
    ['false', { shouldSanitizeHTML: false }],
  ])(
    'when %s, draws an assistant’s raw HTML as written, handlers included',
    async (_label, config) => {
      await showResponse(RAW_HTML, config);
      expect(allByRole('link', 'Contract raw link')).toHaveLength(1);
      await click(byRole('button', 'Contract raw button'));
      expect(clicks()).toBe(1);
    }
  );

  it('when true, strips a javascript: link and an inline handler but keeps their text', async () => {
    await showResponse(RAW_HTML, { shouldSanitizeHTML: true });
    expect(mainPanelText()).toContain(
      'Before Contract raw link Contract raw button Contract markdown link after'
    );
    expect(allByRole('link', 'Contract raw link')).toHaveLength(0);
    await click(byRole('button', 'Contract raw button'));
    expect(clicks()).toBeUndefined();
  });

  it('when true, keeps a markdown link a link', async () => {
    await showResponse(RAW_HTML, { shouldSanitizeHTML: true });
    expect(allByRole('link', 'Contract markdown link')).toHaveLength(1);
  });

  // @covers config.markdown.markdownItPlugins
  it.each([
    [true, 0],
    [false, 1],
  ])(
    'when %s, applies the same to HTML a markdown plugin renders (%s links)',
    async (shouldSanitizeHTML, links) => {
      await showResponse('See `Contract plugin link` after', {
        shouldSanitizeHTML,
        markdown: {
          markdownItPlugins: [
            codeAsScriptLink,
          ] as unknown as MarkdownItPlugin[],
        },
      });
      expect(mainPanelText()).toContain('See Contract plugin link after');
      expect(allByRole('link', 'Contract plugin link')).toHaveLength(links);
    }
  );

  it('when false, still never draws a user’s own message as HTML', async () => {
    const backend = fakeBackend();
    const mount = await contractChat({
      shouldSanitizeHTML: false,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    await changeView(mount.instance, ViewType.MAIN_WINDOW);
    const started = await startSend(
      instanceSender(mount.instance, backend),
      'User <button onclick="document.body.dataset.contractClicks = 1">Contract user button</button> after'
    );
    await waitFor(() => expect(mainPanelText()).toContain('after'));
    expect(allByRole('button', 'Contract user button')).toHaveLength(0);
    await finishSend(started);
  });
});
