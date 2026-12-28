/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Where the file chips below a request start and end, measured in a real
 * browser. A chip is as wide as its file name, up to 320px, and has to shrink
 * when the message column is narrower than that. Only a real layout computes it.
 */

import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import type {
  HistoryItem,
  MessageRequest,
  PublicConfig,
} from '../../../aiChatEntry';
import { contractSetup, flatParent } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

const SHORT_FILE = 'report.pdf';
const LONG_FILE =
  'a-file-with-a-much-longer-name-than-fits-in-a-narrow-chat.xlsx';
const SHORT_REQUEST = 'Here it is.';
const SEND_ERROR = 'This request failed';
const LONG_REQUEST =
  'Here it is. This request is long enough that its bubble is wider than the file.';
// The host is the page width less 352px (see `mountInputHost`).
const NARROW_PAGE_WIDTH = 640; // a 288px chat
const FLOAT_PAGE_WIDTH = 732; // a 380px chat, as wide as the float layout
// The chat applies a new layout after it measures itself.
const LAYOUT_WAIT = { timeout: 5000 };

type InputHost = (typeof INPUT_HOSTS)[number];

const requestWith = (text: string, files: string[]) =>
  ({
    id: 'request-with-files',
    input: {
      message_type: 'text',
      text,
      structured_data: {
        fields: files.map((name) => ({
          id: name,
          type: 'file',
          value: { type: 'reference', id: name, name, url: `/${name}` },
        })),
      },
    },
  }) as MessageRequest;

/** Mounts `host`, then resizes the page. */
async function mountChat(
  host: InputHost,
  pageWidth: number,
  messaging: PublicConfig['messaging']
) {
  const mount = await mountInputHost(host, {
    strings: { errors_singleMessage: SEND_ERROR },
    messaging: {
      skipWelcome: true,
      customSendMessage: () => undefined,
      ...messaging,
    },
  });
  await page.viewport(pageWidth, 900);
  return mount;
}

/** Mounts `host` with one request and its files in the history. */
async function mountRequest(
  host: InputHost,
  pageWidth: number,
  text: string,
  files: string[]
) {
  const history: HistoryItem[] = [
    { message: requestWith(text, files), time: '2026-06-15T10:00:00.000Z' },
  ];
  await mountChat(host, pageWidth, { customLoadHistory: async () => history });
  await expect.element(page.getByText(text, { exact: true })).toBeVisible();
}

/**
 * The edges along the reading direction of the nearest box that matches
 * `selector` around `text`, which can be in another shadow root.
 */
function edgesAround(text: string, selector: string) {
  let node: Node = page.getByText(text, { exact: true }).element();
  while (!(node instanceof Element && node.matches(selector))) {
    node = flatParent(node);
  }
  const { left, right } = node.getBoundingClientRect();
  return document.documentElement.dir === 'rtl'
    ? { start: -right, end: -left }
    : { start: left, end: right };
}

const bubbleEdges = (text: string) =>
  edgesAround(text, '.cds-aichat--sent--bubble');
const chipEdges = (file: string) => edgesAround(file, 'cds-file-uploader-item');

afterEach(async () => {
  await resetInputHostPage();
});

describe.each(INPUT_HOSTS)('%s file chips below a request', (host) => {
  contractSetup();

  it.each([
    ['narrow', NARROW_PAGE_WIDTH],
    ['float-width', FLOAT_PAGE_WIDTH],
  ])('end where the bubble ends in a %s chat', async (_layout, pageWidth) => {
    await mountRequest(host, pageWidth, SHORT_REQUEST, [SHORT_FILE, LONG_FILE]);
    for (const file of [SHORT_FILE, LONG_FILE]) {
      await expect
        .poll(
          () => chipEdges(file).end - bubbleEdges(SHORT_REQUEST).end,
          LAYOUT_WAIT
        )
        .toBeCloseTo(0, 0);
    }
  });

  it('start where a wider bubble starts', async () => {
    await mountRequest(host, FLOAT_PAGE_WIDTH, LONG_REQUEST, [SHORT_FILE]);
    await expect
      .poll(
        () => chipEdges(SHORT_FILE).start - bubbleEdges(LONG_REQUEST).start,
        LAYOUT_WAIT
      )
      .toBeCloseTo(0, 0);
  });

  // This request fills the message column, so its bubble shows both edges.
  it('stay inside the message column above the error of a failed send', async () => {
    const { instance } = await mountChat(host, NARROW_PAGE_WIDTH, {
      customSendMessage: () => {
        throw new Error('The send failed');
      },
    });
    await act(async () => {
      await instance
        .send(requestWith(LONG_REQUEST, [LONG_FILE]))
        .catch((): void => undefined);
    });
    await expect
      .element(page.getByText(LONG_REQUEST, { exact: true }))
      .toBeVisible();
    await expect
      .element(page.getByText(SEND_ERROR, { exact: true }))
      .toBeVisible();
    await expect
      .poll(() => {
        const chip = chipEdges(LONG_FILE);
        const bubble = bubbleEdges(LONG_REQUEST);
        return Math.max(
          Math.abs(chip.start - bubble.start),
          Math.abs(chip.end - bubble.end)
        );
      }, LAYOUT_WAIT)
      .toBeLessThan(1);
  });
});
