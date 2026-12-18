/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Feedback from '@carbon/ai-chat-components/es/react/feedback.js';
import FeedbackElement from '@carbon/ai-chat-components/es/components/aichat-feedback/aichat-feedback.js';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

test('passes a child with slot="disclaimer" to the disclaimer slot', async () => {
  await act(async () =>
    root.render(
      React.createElement(
        Feedback,
        { isOpen: true },
        React.createElement('p', { slot: 'disclaimer' }, 'See our terms.')
      )
    )
  );
  const element = container.querySelector(
    'cds-aichat-feedback'
  ) as FeedbackElement;
  await element.updateComplete;

  const slot = element.shadowRoot.querySelector<HTMLSlotElement>(
    'slot[name="disclaimer"]'
  );
  expect(slot.assignedElements()).toEqual([
    element.querySelector('[slot="disclaimer"]'),
  ]);
});
