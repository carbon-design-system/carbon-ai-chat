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
  BusEventType,
  FeedbackInteractionType,
  type BusEventFeedback,
  type GenericItem,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  flatParent,
  isDisabled,
  recordEvents,
  responseOf,
  textItem,
} from '../helpers/contract';

const STRINGS = {
  feedback_positiveLabel: 'Disclaimer thumbs up',
  feedback_negativeLabel: 'Disclaimer thumbs down',
  feedback_submitLabel: 'Disclaimer submit',
};
const CHECKBOX = 'I agree to share this feedback';
const NEGATIVE_CATEGORY = 'Too slow';

/**
 * A control in the thumbs-down form. The chat draws both details forms at once,
 * and only this one shows the category, so the search widens from it.
 */
function inNegativeForm(role: string, name: string): HTMLElement {
  for (
    let node: Node | null = byRole('button', NEGATIVE_CATEGORY);
    node;
    node = flatParent(node)
  ) {
    const [match] =
      'querySelectorAll' in node
        ? allByRole(role, name, node as ParentNode)
        : [];
    if (match) {
      return match;
    }
  }
  throw new Error(`no ${role} named "${name}" in the thumbs-down form`);
}

/** Opens a chat showing one item whose feedback asks for the disclaimer checkbox. */
async function openWithFeedback(options: Record<string, unknown>) {
  const { instance } = await contractChat({
    openChatByDefault: true,
    strings: STRINGS,
    messaging: { skipWelcome: true },
  });
  const item = {
    ...textItem('Rate this answer'),
    message_item_options: {
      feedback: {
        is_on: true,
        id: 'disclaimer-feedback',
        disclaimer_checkbox: CHECKBOX,
        ...options,
      },
    },
  } as GenericItem;
  await act(() => instance.messaging.addMessage(responseOf('r1', [item])));
  await waitFor(() =>
    expect(allByRole('button', STRINGS.feedback_positiveLabel)).toHaveLength(1)
  );
  const events = recordEvents(instance, [BusEventType.FEEDBACK]);
  const interactions = () =>
    events
      .of<BusEventFeedback>(BusEventType.FEEDBACK)
      .map(({ interactionType, isPositive }) => [interactionType, isPositive]);
  return { interactions };
}

// @covers event.feedback
describe('the feedback disclaimer checkbox', () => {
  contractSetup();

  it.each([
    {
      thumb: 'up',
      label: STRINGS.feedback_positiveLabel,
      off: { show_positive_details: false },
      isPositive: true,
    },
    {
      thumb: 'down',
      label: STRINGS.feedback_negativeLabel,
      off: { show_negative_details: false },
      isPositive: false,
    },
  ])(
    'lets a thumbs $thumb with details turned off submit at once, unchecked',
    async ({ label, off, isPositive }) => {
      const { interactions } = await openWithFeedback(off);
      await click(byRole('button', label));
      expect(interactions()).toEqual([
        [FeedbackInteractionType.SUBMITTED, isPositive],
      ]);
    }
  );

  it('holds a thumbs down submit until the user checks it', async () => {
    const { interactions } = await openWithFeedback({
      categories: { positive: ['Fast'], negative: [NEGATIVE_CATEGORY] },
    });
    await click(byRole('button', STRINGS.feedback_negativeLabel));
    const submit = () => inNegativeForm('button', STRINGS.feedback_submitLabel);
    expect(isDisabled(submit())).toBe(true);
    await click(inNegativeForm('checkbox', CHECKBOX));
    await waitFor(() => expect(isDisabled(submit())).toBe(false));
    await click(submit());
    expect(interactions()).toEqual([
      [FeedbackInteractionType.DETAILS_OPENED, false],
      [FeedbackInteractionType.SUBMITTED, false],
    ]);
  });
});
