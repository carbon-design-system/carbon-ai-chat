/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { EventBus } from '../../../sdk/events/EventBus.js';
import { ExtensionHosts } from '../extensionHosts.js';
import type { MessageRequest } from '../../../types/messaging/Messages.js';

import { slotSourceOf } from '../../__tests__/helpers/chat.js';

afterEach(() => {
  document.body.innerHTML = '';
});

it('stops following the store after disconnect', () => {
  const listeners = new Set<() => void>();
  const store = {
    getState: () => ({ allMessagesByID: {} }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const hosts = new ExtensionHosts(
    slotSourceOf(new EventBus()),
    document.createElement('div'),
    store,
    () => false
  );

  hosts.connect();
  expect(listeners.size).toBe(1);
  hosts.disconnect();
  expect(listeners.size).toBe(0);
});

// The inline run's markdown styles skip this class and everything in it, so a
// host's own content keeps its styles in the sent bubble.
it('gives an inline host the class the inline reset styles skip', () => {
  const message = {
    id: 'message',
    input: {
      text: 'custom',
      display_content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'custom', attrs: { label: 'fallback' } }],
          },
        ],
      },
    },
  } as MessageRequest;
  const store = {
    getState: () => ({ allMessagesByID: { message } }),
    subscribe: () => () => {},
  };
  const hosts = new ExtensionHosts(
    slotSourceOf(new EventBus()),
    document.createElement('div'),
    store,
    () => false
  );

  hosts.connect();
  const [entry] = hosts.getSnapshot().inputNode;
  expect(entry.isInline).toBe(true);
  const host = hosts.inputNodeHostFor(entry);
  hosts.setRendererPresent('inputNode', true);
  hosts.setHasContent('inputNode', entry.slotKey, true);
  expect(host.className).toBe('cds-aichat-markdown-inline-plugin');
  hosts.disconnect();
});
