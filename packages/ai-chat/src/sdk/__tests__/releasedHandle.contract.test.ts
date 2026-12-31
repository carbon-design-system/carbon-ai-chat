/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKConfig, EventBusSubscriptions } from '../index';
import { MessageState } from '../../types/config/MessagingConfig';
import type { MessageRequest } from '../../types/messaging/Messages';
import { BusEventType } from '../../types/events/eventBusTypes';
import { textResponse } from './helpers/publicContract';
import {
  bounded,
  controlTimeouts,
  deskIntegration,
  sdkScope,
} from './helpers/lifecycleControl';

type Transport = NonNullable<
  NonNullable<ChatSDKConfig['messaging']>['customSendMessage']
>;

const SHUT_DOWN_MESSAGE =
  'This chat handle was released and its chat has shut down, so addFile attached nothing. Use the handle from the latest create on its namespace.';

const scope = sdkScope();

afterEach(() => {
  scope.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A transport that records the text of each request it receives. */
function recordingTransport() {
  const texts: string[] = [];
  const transport: Transport = (request) => {
    texts.push(request.input.text);
  };
  return { texts, transport };
}

/** The text of each request in a transcript, in order. */
function requestTexts(messages: readonly unknown[]): string[] {
  return messages
    .map((message) => (message as MessageRequest).input?.text)
    .filter((text): text is string => typeof text === 'string');
}

describe('SDK released handle', () => {
  it('sends to the running conversation and reads its current state', async () => {
    const namespace = 'released-pass-through';
    const first = await scope.create({ namespace });
    first.release();
    const adopter = recordingTransport();
    const current = await scope.create({
      namespace,
      messaging: { skipWelcome: true, customSendMessage: adopter.transport },
    });
    await first.messaging.send('late');
    expect(adopter.texts).toEqual(['late']);
    expect(requestTexts(current.state.get().messages)).toEqual(['late']);
    await current.messaging.upsertMessage(
      'current',
      MessageState.COMPLETE,
      () => textResponse('current', 'Current')
    );
    expect(first.state.get()).toBe(current.state.get());
    expect(first.state.get().messages.map(({ id }) => id)).toContain('current');
  });

  it("reaches the running conversation's service desk", async () => {
    const namespace = 'released-service-desk';
    const desk = deskIntegration();
    const first = await scope.create({
      namespace,
      serviceDeskFactory: desk.factory,
    });
    await desk.connect(first);
    first.release();
    const current = await scope.create({
      namespace,
      serviceDeskFactory: desk.factory,
    });
    expect(current.state.get().humanAgent.isConnected).toBe(true);
    await first.serviceDesk.endConversation();
    expect(desk.endCalls).toHaveLength(1);
    expect(current.state.get().humanAgent.isConnected).toBe(false);
  });

  it("drops its own on and once handlers at release and keeps the adopter's", async () => {
    const namespace = 'released-handlers';
    const first = await scope.create({ namespace });
    const seen: string[] = [];
    first.on({
      type: BusEventType.SEND,
      handler: () => {
        seen.push('released on');
      },
    });
    first.once({
      type: BusEventType.PRE_SEND,
      handler: () => {
        seen.push('released once');
      },
    });
    first.release();
    const current = await scope.create({ namespace });
    current.on({
      type: BusEventType.SEND,
      handler: () => {
        seen.push('adopter');
      },
    });
    await current.messaging.send('after release');
    expect(seen).toEqual(['adopter']);
  });

  it('releases the registrations off left in place', async () => {
    const namespace = 'released-off-once';
    const first = await scope.create({ namespace });
    const seen: string[] = [];
    const twice: EventBusSubscriptions = {
      type: BusEventType.SEND,
      handler: () => {
        seen.push('released');
      },
    };
    first.on(twice);
    first.on(twice);
    // The bus removes one of the two registrations.
    first.off(twice);
    first.release();
    const current = await scope.create({ namespace });
    await current.messaging.send('after release');
    expect(seen).toEqual([]);
  });

  it("never removes the adopter's handlers through off", async () => {
    const namespace = 'released-off';
    const first = await scope.create({ namespace });
    first.release();
    const current = await scope.create({ namespace });
    const seen: string[] = [];
    const shared: EventBusSubscriptions = {
      type: BusEventType.SEND,
      handler: () => {
        seen.push('adopter');
      },
    };
    current.on(shared);
    // The types require a handler; untyped JavaScript can pass a type alone.
    expect(
      first.off({ type: BusEventType.SEND } as EventBusSubscriptions)
    ).toBe(first);
    expect(first.off(shared)).toBe(first);
    await current.messaging.send('after off');
    expect(seen).toEqual(['adopter']);
  });

  it('reaches nothing once its chat has shut down', async () => {
    const namespace = 'released-shut-down';
    const old = recordingTransport();
    const first = await scope.create({
      namespace,
      lifecycle: { releaseGraceMs: 100 },
      messaging: { skipWelcome: true, customSendMessage: old.transport },
    });
    await first.messaging.upsertMessage('old', MessageState.COMPLETE, () =>
      textResponse('old', 'Old')
    );
    controlTimeouts();
    first.release();
    // While the chat runs, addFile reaches it and gets the chat's own answer.
    await expect(
      first.messaging.addFile(new File(['early'], 'early.txt'))
    ).rejects.toThrow("There's no upload.onFileUpload in the config");
    await vi.advanceTimersByTimeAsync(100);
    const fresh = recordingTransport();
    const next = await bounded(
      scope.create({
        namespace,
        messaging: { skipWelcome: true, customSendMessage: fresh.transport },
      }),
      'Create after shutdown'
    );
    await expect(
      bounded(first.messaging.send('stale'), 'Stale send')
    ).resolves.toBeUndefined();
    await expect(
      first.messaging.addFile(new File(['stale'], 'stale.txt'))
    ).rejects.toMatchObject({ message: SHUT_DOWN_MESSAGE });
    expect(old.texts).toEqual([]);
    expect(fresh.texts).toEqual([]);
    expect(first.state.get().messages.map(({ id }) => id)).toEqual(['old']);
    expect(first.state.get()).not.toBe(next.state.get());
    expect(next.state.get().messages).toEqual([]);
  });

  it('rejects once another handle destroys the chat', async () => {
    const namespace = 'released-destroyed-elsewhere';
    const first = await scope.create({ namespace });
    first.release();
    const current = await scope.create({ namespace });
    current.destroy();
    await expect(first.messaging.send('after destroy')).rejects.toThrow(
      'Another handle destroyed this chat'
    );
    await expect(first.serviceDesk.endConversation()).rejects.toThrow(
      'Another handle destroyed this chat'
    );
    await expect(first.replaceConfig({ namespace })).rejects.toThrow(
      'Another handle destroyed this chat'
    );
  });

  it("does not report its own destroy as another handle's", async () => {
    const handle = await scope.create({ namespace: 'released-own-destroy' });
    handle.release();
    handle.destroy();
    await expect(
      handle.messaging.send('after own destroy')
    ).resolves.toBeUndefined();
    await expect(
      handle.replaceConfig({ namespace: 'released-own-destroy' })
    ).resolves.toBeUndefined();
  });
});
