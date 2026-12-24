/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKConfig } from '../index';
import { MessageState } from '../../types/config/MessagingConfig';
import { BusEventType } from '../../types/events/eventBusTypes';
import { ErrorType } from '../../types/config/ServiceDeskConfig';
import {
  MessageResponseTypes,
  type MessageResponse,
} from '../../types/messaging/Messages';
import {
  bounded,
  deskIntegration,
  gate,
  sdkScope,
} from './helpers/lifecycleControl';
import { withSDK } from './helpers/publicContract';

type Send = NonNullable<
  NonNullable<ChatSDKConfig['messaging']>['customSendMessage']
>;

const scope = sdkScope();

afterEach(() => {
  scope.destroy();
});

describe('isReadonly during a human agent conversation', () => {
  it('follows the desk’s disconnect, not config, while routed to the agent', async () => {
    const desk = deskIntegration();
    const handle = await scope.create({
      namespace: 'readonly-agent',
      isReadonly: true,
      serviceDeskFactory: desk.factory,
    });
    expect(handle.state.get().isReadonly).toBe(true);
    try {
      await desk.connect(handle);
      expect(handle.state.get().isReadonly).toBe(false);

      await desk.callback.setErrorStatus({
        type: ErrorType.DISCONNECTED,
        isDisconnected: true,
      });
      expect(handle.state.get().isReadonly).toBe(true);
      await expect(handle.messaging.send('while down')).rejects.toThrow(
        'read only mode'
      );

      await desk.callback.setErrorStatus({
        type: ErrorType.DISCONNECTED,
        isDisconnected: false,
      });
      expect(handle.state.get().isReadonly).toBe(false);
    } finally {
      await handle.serviceDesk.endConversation();
    }
    expect(handle.state.get().isReadonly).toBe(true);
  });
});

/** A reply whose one text item streams with the given `cancellable` flag. */
function streamingReply(
  requestID: string,
  cancellable?: boolean
): MessageResponse {
  return {
    id: 'reply',
    request_id: requestID,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: 'Partial',
          streaming_metadata: { id: 'answer', cancellable },
        },
      ],
    },
  };
}

describe('canStop', () => {
  it('is true while a cancellable stream runs, and false once it’s stopped', async () => {
    const streaming = gate();
    const finish = gate();
    const send: Send = async (request, _options, instance) => {
      await instance.messaging.upsertMessage(
        'reply',
        MessageState.STREAMING,
        () => streamingReply(request.id, true)
      );
      streaming.resolve();
      await finish.promise;
    };
    await withSDK(async (sdk) => {
      const values: boolean[] = [];
      sdk.state.select(
        (state) => state.canStop,
        (value) => values.push(value)
      );
      expect(sdk.state.get().canStop).toBe(false);

      const sending = sdk.messaging.send('Tell me a story');
      await bounded(streaming.promise, 'Stream start');
      expect(sdk.state.get().canStop).toBe(true);

      await sdk.messaging.stop();
      expect(sdk.state.get().canStop).toBe(false);
      finish.resolve();
      await bounded(sending, 'Stopped send');
      expect(values).toEqual([true, false]);
    }, send);
  });

  it('is false while the stream is in a part it can’t interrupt, and once the turn ends', async () => {
    let requestID: string;
    const streaming = gate();
    const finish = gate();
    const send: Send = async (request) => {
      requestID = request.id;
      streaming.resolve();
      await finish.promise;
    };
    await withSDK(async (sdk) => {
      const sending = sdk.messaging.send('Tell me a story');
      await bounded(streaming.promise, 'Transport entry');
      const write = (state: MessageState, cancellable: boolean) =>
        sdk.messaging.upsertMessage('reply', state, () =>
          streamingReply(requestID, cancellable)
        );

      await write(MessageState.STREAMING, true);
      expect(sdk.state.get().canStop).toBe(true);
      await write(MessageState.STREAMING, false);
      expect(sdk.state.get().canStop).toBe(false);
      await write(MessageState.STREAMING, true);
      expect(sdk.state.get().canStop).toBe(true);
      await write(MessageState.COMPLETE, true);

      finish.resolve();
      await bounded(sending, 'Send');
      expect(sdk.state.get().status).toBe('ready');
      expect(sdk.state.get().canStop).toBe(false);
    }, send);
  });

  it('stays false when a stream ends in a part it can’t interrupt', async () => {
    let requestID: string;
    const send: Send = async (request) => {
      requestID = request.id;
    };
    await withSDK(async (sdk) => {
      await bounded(sdk.messaging.send('Tell me a story'), 'Send');
      const values: boolean[] = [];
      sdk.state.select(
        (state) => state.canStop,
        (value) => values.push(value)
      );
      const write = (state: MessageState, cancellable: boolean) =>
        sdk.messaging.upsertMessage('reply', state, () =>
          streamingReply(requestID, cancellable)
        );

      await write(MessageState.STREAMING, true);
      await write(MessageState.STREAMING, false);
      await write(MessageState.COMPLETE, false);
      expect(sdk.state.get().canStop).toBe(false);
      expect(values).toEqual([true, false]);
    }, send);
  });

  it('stays false when a send shows Stop while another stream can’t be interrupted', async () => {
    const requestIDs: string[] = [];
    const secondSent = gate();
    const finish = gate();
    const send: Send = async (request) => {
      requestIDs.push(request.id);
      if (requestIDs.length === 2) {
        secondSent.resolve();
        await finish.promise;
      }
    };
    const handle = await scope.create({
      namespace: 'stop-immediately-non-cancellable',
      messaging: {
        skipWelcome: true,
        showStopButtonImmediately: true,
        customSendMessage: send,
      },
    });
    await bounded(handle.messaging.send('First'), 'First send');
    await handle.messaging.upsertMessage('reply', MessageState.STREAMING, () =>
      streamingReply(requestIDs[0], false)
    );
    expect(handle.state.get().canStop).toBe(false);

    const values: boolean[] = [];
    handle.state.select(
      (state) => state.canStop,
      (value) => values.push(value)
    );
    const sending = handle.messaging.send('Second');
    await bounded(secondSent.promise, 'Second transport entry');
    expect(handle.state.get().canStop).toBe(false);
    expect(values).toEqual([]);

    finish.resolve();
    await bounded(sending, 'Second send');
  });
});

describe('isReplyRunning', () => {
  it('stays true while Stop handlers run, while canStop turns false', async () => {
    const streaming = gate();
    const finish = gate();
    const handlerRuns = gate();
    const releaseHandler = gate();
    const send: Send = async (request, _options, instance) => {
      await instance.messaging.upsertMessage(
        'reply',
        MessageState.STREAMING,
        () => streamingReply(request.id, true)
      );
      streaming.resolve();
      await finish.promise;
    };
    await withSDK(async (sdk) => {
      const values: boolean[] = [];
      sdk.state.select(
        (state) => state.isReplyRunning,
        (value) => values.push(value)
      );
      sdk.on({
        type: BusEventType.STOP_STREAMING,
        handler: async () => {
          handlerRuns.resolve();
          await releaseHandler.promise;
        },
      });
      expect(sdk.state.get().isReplyRunning).toBe(false);

      const sending = sdk.messaging.send('Tell me a story');
      await bounded(streaming.promise, 'Stream start');
      expect(sdk.state.get()).toMatchObject({
        isReplyRunning: true,
        canStop: true,
      });

      const stopping = sdk.messaging.stop();
      await bounded(handlerRuns.promise, 'Stop handler');
      expect(sdk.state.get()).toMatchObject({
        isReplyRunning: true,
        canStop: false,
      });

      releaseHandler.resolve();
      await bounded(stopping, 'Stop');
      finish.resolve();
      await bounded(sending, 'Stopped send');
      expect(sdk.state.get()).toMatchObject({
        isReplyRunning: false,
        canStop: false,
      });
      expect(values).toEqual([true, false]);
    }, send);
  });

  it('stays true while the stream is in a part it can’t interrupt', async () => {
    let requestID: string;
    const streaming = gate();
    const finish = gate();
    const send: Send = async (request) => {
      requestID = request.id;
      streaming.resolve();
      await finish.promise;
    };
    await withSDK(async (sdk) => {
      const sending = sdk.messaging.send('Tell me a story');
      await bounded(streaming.promise, 'Transport entry');
      const write = (state: MessageState, cancellable: boolean) =>
        sdk.messaging.upsertMessage('reply', state, () =>
          streamingReply(requestID, cancellable)
        );

      await write(MessageState.STREAMING, true);
      await write(MessageState.STREAMING, false);
      expect(sdk.state.get()).toMatchObject({
        isReplyRunning: true,
        canStop: false,
      });
      await write(MessageState.COMPLETE, true);
      finish.resolve();
      await bounded(sending, 'Send');
      expect(sdk.state.get().isReplyRunning).toBe(false);
    }, send);
  });

  // `status` isn't the Stop button: these turns run while the chat offers no Stop.
  it('stays false while a send waits for its reply, though status is submitted', async () => {
    const entered = gate();
    const finish = gate();
    const send: Send = async () => {
      entered.resolve();
      await finish.promise;
    };
    await withSDK(async (sdk) => {
      const sending = sdk.messaging.send('Hello');
      await bounded(entered.promise, 'Transport entry');
      expect(sdk.state.get()).toMatchObject({
        status: 'submitted',
        isReplyRunning: false,
      });
      finish.resolve();
      await bounded(sending, 'Send');
    }, send);
  });

  it('stays false while a stream that isn’t marked cancellable runs, though status is streaming', async () => {
    const streaming = gate();
    const finish = gate();
    const send: Send = async (request, _options, instance) => {
      await instance.messaging.upsertMessage(
        'reply',
        MessageState.STREAMING,
        () => streamingReply(request.id)
      );
      streaming.resolve();
      await finish.promise;
    };
    await withSDK(async (sdk) => {
      const sending = sdk.messaging.send('Tell me a story');
      await bounded(streaming.promise, 'Stream start');
      expect(sdk.state.get()).toMatchObject({
        status: 'streaming',
        isReplyRunning: false,
        canStop: false,
      });
      finish.resolve();
      await bounded(sending, 'Send');
    }, send);
  });
});
