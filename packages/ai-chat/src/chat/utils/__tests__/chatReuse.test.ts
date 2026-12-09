/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { bootPrebuiltChat, mergePublicConfig } from '../chatBoot';
import { createChatSDK, type ChatSDKHandle } from '../../../sdk';
import { chatRegistry } from '../../../sdk/createChatSDK';
import { ChatNamespaceError } from '../../../sdk/registry';
import type { ChatSDKConfig } from '../../../types/config/ChatSDKConfig';
import { MessageState } from '../../../types/config/MessagingConfig';
import type { ChatSDKInstance } from '../../../types/instance/ChatSDKInstance';
import {
  type MessageRequest,
  MessageResponseTypes,
} from '../../../types/messaging/Messages';

/** Replies to every request through `upsertMessage`, as a host would. */
async function echo(
  request: MessageRequest,
  _options: unknown,
  instance: ChatSDKInstance
) {
  const id = `reply-${request.id}`;
  await instance.messaging.upsertMessage(id, MessageState.COMPLETE, () => ({
    id,
    request_id: request.id,
    output: {
      generic: [{ response_type: MessageResponseTypes.TEXT, text: 'ok' }],
    },
  }));
}

const handles: ChatSDKHandle[] = [];

/** Creates a chat through the SDK entry, destroyed after the test. */
async function create(config: ChatSDKConfig = {}) {
  const handle = await createChatSDK({
    messaging: { skipWelcome: true, customSendMessage: echo },
    ...config,
  });
  handles.push(handle);
  return handle;
}

afterEach(() => {
  vi.useRealTimers();
  handles.splice(0).forEach((handle) => handle.destroy());
  vi.restoreAllMocks();
});

describe('reuse through the SDK entry (#2357)', () => {
  it('O5, O12: two chats with no namespace collide too', async () => {
    await create();
    await expect(create()).rejects.toThrow(
      'A chat with no namespace is already running'
    );
    // A namespace of its own starts.
    await expect(create({ namespace: 'other' })).resolves.toBeDefined();
  });
});

describe('which creates use the registry', () => {
  it('the SDK entry and the prebuilt chat both claim their namespace', async () => {
    const claim = vi.spyOn(chatRegistry, 'claim');
    const { handle } = await bootPrebuiltChat({
      publicConfig: mergePublicConfig({ namespace: 'support' }),
    });
    expect(claim).toHaveBeenCalledTimes(1);
    expect(claim.mock.calls[0][0]).toBe('support');
    // The namespace is held, so a second prebuilt chat there doesn't start.
    await expect(
      bootPrebuiltChat({
        publicConfig: mergePublicConfig({ namespace: 'support' }),
      })
    ).rejects.toBeInstanceOf(ChatNamespaceError);

    await create({ namespace: 'sdk-support' });
    expect(claim).toHaveBeenCalledTimes(3);
    expect(claim.mock.calls[2][0]).toBe('sdk-support');
    handle.destroy();
  });
});
