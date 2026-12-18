/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Content a host renders into the chat sits in the chat element's light DOM
 * on both elements, so a page stylesheet reaches it, and slots keep it in the
 * chat's tab order. Only a real browser computes styles and moves focus.
 */

import { userEvent } from 'vitest/browser';

import '../cds-aichat-container/index.js';
import '../cds-aichat-custom-element/index.js';
import type { ChatInstance } from '../../types/instance/ChatInstance.js';
import type { PublicConfig } from '../../types/config/PublicConfig.js';
import {
  MessageResponseTypes,
  type GenericItem,
} from '../../types/messaging/Messages.js';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';
import { untilCalled } from '../../chat/__tests__/helpers/waits.js';

const TAGS = ['cds-aichat-container', 'cds-aichat-custom-element'] as const;

// Not a Carbon color, so a match can only come from the page's rule.
const PROBE_COLOR = 'rgb(1, 2, 3)';

const WIDGET = {
  response_type: MessageResponseTypes.USER_DEFINED,
  user_defined: {},
} as GenericItem;

const config = (): PublicConfig => ({
  ...createBaseConfig(),
  openChatByDefault: true,
  homescreen: { isOn: false },
  messaging: { skipWelcome: true, customSendMessage: async () => {} },
});

/** The host's widget: a styled probe with a button inside. */
function widget(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'probe';
  element.textContent = 'Widget';
  const button = document.createElement('button');
  button.textContent = 'Widget action';
  element.appendChild(button);
  return element;
}

/** The page's text, through every open shadow root. */
function deepText(root: Node = document.body): string {
  let text = '';
  root.childNodes.forEach((node) => {
    text += node.nodeType === Node.TEXT_NODE ? node.textContent : '';
    text += deepText(node);
  });
  if (root instanceof Element && root.shadowRoot) {
    text += deepText(root.shadowRoot);
  }
  return text;
}

/** The focused element, looking through open shadow roots. */
function deepActive(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/**
 * Boots `tag`. With `output`, a user-defined response renders it through
 * `renderUserDefinedResponse`; without, the element has no callback.
 */
async function boot(tag: (typeof TAGS)[number], output?: HTMLElement) {
  let instance: ChatInstance;
  const ready = vi.fn();
  const element = document.createElement(tag) as HTMLElement &
    Record<string, unknown>;
  element.style.display = 'block';
  element.style.inlineSize = '600px';
  element.style.blockSize = '500px';
  element.config = config();
  if (output) {
    element.renderUserDefinedResponse = () => output;
  }
  element.onBeforeRender = (chat: ChatInstance) => {
    instance = chat;
  };
  element.onAfterRender = ready;
  document.body.appendChild(element);
  await untilCalled(ready);
  if (!output) {
    return { element, instance };
  }
  await instance.messaging.addMessage({
    id: 'r1',
    output: { generic: [WIDGET] },
  });
  await vi.waitFor(() => expect(output.offsetHeight).toBeGreaterThan(0), {
    timeout: 5000,
  });
  return { element, instance };
}

describe.each(TAGS)('host content on %s', (tag) => {
  let style: HTMLStyleElement;

  beforeEach(() => {
    setupBeforeEach();
    style = document.createElement('style');
    style.textContent = `.probe { color: ${PROBE_COLOR}; }`;
    document.head.appendChild(style);
  });

  afterEach(() => {
    style.remove();
    setupAfterEach();
  });

  it('takes a page stylesheet rule', async () => {
    const output = widget();
    const { element } = await boot(tag, output);
    expect(output.getRootNode()).toBe(document);
    expect(element.contains(output)).toBe(true);
    expect(getComputedStyle(output).color).toBe(PROBE_COLOR);
  });

  it('keeps a button in the response in the page’s tab order', async () => {
    const before = document.createElement('button');
    before.textContent = 'Before the chat';
    document.body.prepend(before);
    const output = widget();
    await boot(tag, output);
    const button = output.querySelector('button');
    before.focus();
    // Tab walks from the page into the chat's header, then its conversation,
    // where the widget's button is.
    let reached = false;
    for (let step = 0; step < 20 && !reached; step += 1) {
      await userEvent.keyboard('{Tab}');
      reached = deepActive() === button;
    }
    before.remove();
    expect(reached).toBe(true);
  });

  // A silent item gets no slot name. Without a render callback, nothing may
  // assign the element's loose children to an unnamed slot, which a browser
  // reports with `slotchange`.
  it('fires no slotchange from an unnamed slot for a silent item', async () => {
    const { element, instance } = await boot(tag);
    element.appendChild(document.createElement('div'));
    const targets: EventTarget[] = [];
    element.shadowRoot.addEventListener('slotchange', (event) =>
      targets.push(event.target)
    );
    await instance.messaging.addMessage({
      id: 'r1',
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.USER_DEFINED,
            user_defined: { silent: true },
          } as GenericItem,
          {
            response_type: MessageResponseTypes.TEXT,
            text: 'Marker',
          } as GenericItem,
        ],
      },
    });
    await vi.waitFor(() => expect(deepText()).toContain('Marker'));
    // Let the element render, then let the browser report slot changes.
    await (element as HTMLElement & { updateComplete?: Promise<unknown> })
      .updateComplete;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(
      targets.filter(
        (target) => target instanceof HTMLSlotElement && !target.name
      )
    ).toEqual([]);
  });
});
