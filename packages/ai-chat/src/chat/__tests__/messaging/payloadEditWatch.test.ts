/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A chat watches an event payload for host edits only when a host handler
 * listens for that event; the chat's own listeners don't count.
 */

import { act } from '@testing-library/react';
import { BusEventType } from '../../../types/events/eventBusTypes.js';
import { MessageResponseTypes } from '../../../types/messaging/Messages.js';
import {
  createBaseConfig,
  renderChatAndGetInstanceWithStore,
  setupAfterEach,
  setupBeforeEach,
} from '../helpers/chat.js';

describe('payload edit watching', () => {
  beforeEach(setupBeforeEach);
  afterEach(() => {
    vi.restoreAllMocks();
    setupAfterEach();
  });

  it('skips watching a chunk when only the chat itself listens for it', async () => {
    const { instance } =
      await renderChatAndGetInstanceWithStore(createBaseConfig());
    const { eventBus } = instance.serviceManager!;
    const hasHostListeners = vi.spyOn(eventBus, 'hasHostListeners');
    // The chat's own slot tracking listens for slot events from boot.
    expect(
      eventBus.hasListeners(BusEventType.CHUNK_USER_DEFINED_RESPONSE)
    ).toBe(true);

    await act(async () => {
      await instance.messaging.addMessageChunk({
        streaming_metadata: { response_id: 'streamed' },
        partial_item: {
          response_type: MessageResponseTypes.USER_DEFINED,
          streaming_metadata: { id: 'custom' },
          user_defined: { text: 'Part' },
        },
      });
    });

    expect(hasHostListeners).toHaveBeenCalledWith(
      BusEventType.CHUNK_USER_DEFINED_RESPONSE
    );
    expect(
      hasHostListeners.mock.results.every((result) => result.value === false)
    ).toBe(true);
    instance.on({
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      handler: () => {},
    });
    expect(
      eventBus.hasHostListeners(BusEventType.CHUNK_USER_DEFINED_RESPONSE)
    ).toBe(true);
  });
});
