// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need.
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
  ChatInstance,
  GenericItem,
  PublicConfig,
  ViewType,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  changeView,
  click,
  contractChat,
  contractSetup,
  flatChildren,
  isHidden,
  responseOf,
  shownText,
  slotted,
  textItem,
} from '../helpers/contract';

// Copy the tests set through `strings`, so they find controls by an accessible
// name they own rather than by the chat's default text.
const STRINGS = {
  feedback_positiveLabel: 'Contract thumbs up',
};

/** Every element under `root`, through open shadow roots. */
function deepElements(root: ParentNode): Element[] {
  return Array.from(root.querySelectorAll('*')).flatMap((element) => [
    element,
    ...(element.shadowRoot ? deepElements(element.shadowRoot) : []),
  ]);
}

/** Every element shown inside `node` in the flat tree, slots followed. */
function flatElements(node: Node): Element[] {
  return flatChildren(node).flatMap((child) => [
    ...(child instanceof Element ? [child] : []),
    ...flatElements(child),
  ]);
}

/** The feedback details form the user opened. */
function openForm(): Element | undefined {
  return deepElements(document).find(
    (element) =>
      element.localName === 'cds-aichat-feedback' &&
      element.hasAttribute('is-open')
  );
}

/** What the chat slotted into the open form's disclaimer slot. */
function disclaimers(): Element[] {
  return slotted(openForm(), 'disclaimer');
}

/** Opens the chat, adds a response asking for feedback, and opens its details. */
async function openFeedbackDetails(
  options: Record<string, unknown>,
  config: Partial<PublicConfig> = {}
): Promise<ChatInstance> {
  const { instance } = await contractChat({
    ...config,
    strings: STRINGS,
    messaging: { skipWelcome: true },
  });
  await changeView(instance, ViewType.MAIN_WINDOW);
  const item = {
    ...textItem('Rate this answer'),
    message_item_options: {
      feedback: { is_on: true, id: 'fb-1', ...options },
    },
  } as GenericItem;
  await act(() => instance.messaging.addMessage(responseOf('r1', [item])));
  await waitFor(() =>
    expect(allByRole('button', STRINGS.feedback_positiveLabel)).toHaveLength(1)
  );
  await click(byRole('button', STRINGS.feedback_positiveLabel));
  await waitFor(() => expect(openForm()).toBeDefined());
  return instance;
}

// @covers response-type.text
describe('feedback disclaimer', () => {
  contractSetup();

  it('shows the disclaimer as markdown in the open details form', async () => {
    await openFeedbackDetails({
      disclaimer: 'Read our **terms** before you submit.',
    });
    const [disclaimer] = disclaimers();
    expect(disclaimer).toBeDefined();
    expect(isHidden(disclaimer)).toBe(false);
    await waitFor(() => {
      const bold = flatElements(disclaimer).find(
        (element) => element.localName === 'strong'
      );
      expect(bold?.textContent).toBe('terms');
    });
    expect(shownText(disclaimer).replace(/\s+/g, ' ').trim()).toBe(
      'Read our terms before you submit.'
    );
  });

  it('shows no disclaimer when the options set none', async () => {
    await openFeedbackDetails({});
    expect(disclaimers()).toHaveLength(0);
  });

  it("sanitizes the disclaimer's HTML when the chat sanitizes HTML", async () => {
    await openFeedbackDetails(
      { disclaimer: 'Terms <img src="x" onerror="alert(1)">' },
      { shouldSanitizeHTML: true }
    );
    const [disclaimer] = disclaimers();
    await waitFor(() =>
      expect(
        flatElements(disclaimer).some((element) => element.localName === 'img')
      ).toBe(true)
    );
    const image = flatElements(disclaimer).find(
      (element) => element.localName === 'img'
    );
    expect(image.hasAttribute('onerror')).toBe(false);
  });
});
