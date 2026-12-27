/**
 * @jest-environment-options {"customExportConditions": ["browser"]}
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/* eslint jsdoc/check-tag-names: ["error", { "definedTags": ["jest-environment-options"] }] */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MessagesShell from '@carbon/ai-chat-components/es/react/messages-shell.js';
import type { CDSAIChatMessagesShell } from '@carbon/ai-chat-components/es/components/aichat-messages-shell/index.js';

test('passes the announcement props to the element', async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const announcer = { announce: jest.fn() };
  const reply = React.createElement(
    'div',
    { key: 'a', id: 'a', 'data-aichat-response': '' },
    'Hello'
  );
  const show = (...rows: React.ReactNode[]) =>
    act(async () =>
      root.render(
        React.createElement(
          MessagesShell,
          {
            announcements: 'on',
            streamingAnnouncement: 'Assistant is responding',
            announcer,
          },
          ...rows
        )
      )
    );

  await show();
  const element = container.querySelector(
    'cds-aichat-messages-shell'
  ) as CDSAIChatMessagesShell;
  await element.updateComplete;
  expect(element.announcements).toBe('on');
  expect(element.streamingAnnouncement).toBe('Assistant is responding');
  expect(element.announcer).toBe(announcer);

  await show(reply);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(announcer.announce.mock.calls).toEqual([['Hello']]);

  await act(async () => root.unmount());
  container.remove();
});
