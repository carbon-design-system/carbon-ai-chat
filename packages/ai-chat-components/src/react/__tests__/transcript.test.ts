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
import Transcript from '@carbon/ai-chat-components/es/react/transcript.js';
import TranscriptElement from '@carbon/ai-chat-components/es/components/aichat-audio-player/aichat-transcript.js';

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

test('passes its children to the default slot inside the expanded region', async () => {
  await act(async () =>
    root.render(
      React.createElement(
        Transcript,
        { expanded: true, label: 'Transcript' },
        React.createElement('p', { id: 'content' }, 'Spoken words')
      )
    )
  );
  const element = container.querySelector(
    'cds-aichat-transcript'
  ) as TranscriptElement;
  await element.updateComplete;

  const slot = element.shadowRoot.querySelector<HTMLSlotElement>(
    '[role="region"] slot:not([name])'
  );
  expect(slot.assignedElements()).toEqual([element.querySelector('#content')]);
});
