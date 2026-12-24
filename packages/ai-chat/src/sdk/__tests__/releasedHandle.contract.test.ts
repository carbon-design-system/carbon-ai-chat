/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type {
  ChatInstance,
  ChatSDKConfig,
  ChatSDKHandle,
  EventBusSubscriptions,
} from '../index';
import { MessageState } from '../../types/config/MessagingConfig';
import type { MessageRequest } from '../../types/messaging/Messages';
import {
  BusEventType,
  type BusEventSend,
} from '../../types/events/eventBusTypes';
import { textResponse } from './helpers/publicContract';
import {
  bounded,
  controlTimeouts,
  deskIntegration,
  gate,
  nextTurn,
  sdkScope,
} from './helpers/lifecycleControl';

type Transport = NonNullable<
  NonNullable<ChatSDKConfig['messaging']>['customSendMessage']
>;

type Call = (chat: ChatInstance) => Promise<unknown>;

/** One call for each member that returns a promise. A missing one fails to compile. */
type Calls<T> = {
  [
    K in keyof T as T[K] extends (...args: never[]) => Promise<unknown>
      ? K
      : never
  ]: Call;
};

const MESSAGING_CALLS: Calls<ChatInstance['messaging']> = {
  send: ({ messaging }) => messaging.send('late'),
  stop: ({ messaging }) => messaging.stop(),
  failTurn: ({ messaging }) => messaging.failTurn(),
  addFile: ({ messaging }) => messaging.addFile(new File(['late'], 'late.txt')),
  upsertMessage: ({ messaging }) =>
    messaging.upsertMessage('late', MessageState.COMPLETE, () =>
      textResponse('late', 'Late')
    ),
  removeMessages: ({ messaging }) => messaging.removeMessages(['old']),
  clearConversation: ({ messaging }) => messaging.clearConversation(),
  insertHistory: ({ messaging }) => messaging.insertHistory([]),
  restartConversation: ({ messaging }) => messaging.restartConversation(),
};

const SERVICE_DESK_CALLS: Calls<ChatInstance['serviceDesk']> = {
  startConversation: ({ serviceDesk }) => serviceDesk.startConversation(),
  stopScreenShare: ({ serviceDesk }) => serviceDesk.stopScreenShare(),
  endConversation: ({ serviceDesk }) => serviceDesk.endConversation(),
  updateIsSuspended: ({ serviceDesk }) => serviceDesk.updateIsSuspended(true),
};

/** Every call on an instance that returns a promise, by the name errors use. */
const INSTANCE_CALLS: [name: string, call: Call][] = [
  ...Object.entries<Call>(MESSAGING_CALLS).map(
    ([name, call]): [string, Call] => [`messaging.${name}`, call]
  ),
  ...Object.entries<Call>(SERVICE_DESK_CALLS).map(
    ([name, call]): [string, Call] => [`serviceDesk.${name}`, call]
  ),
];

/** Those, plus the one only a handle has. */
const HANDLE_CALLS: [
  name: string,
  call: (handle: ChatSDKHandle) => Promise<unknown>,
][] = [
  ...INSTANCE_CALLS,
  ['updateConfig', (handle) => handle.updateConfig({ namespace: 'late' })],
];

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

/**
 * Creates a chat, sends one message, and returns the handle with the
 * instance its transport got. That instance's handlers last as long as the
 * chat, so a release leaves them on.
 */
async function createWithInstance(namespace: string) {
  let instance: ChatInstance;
  const transport: Transport = (_request, _options, received) => {
    instance = received;
  };
  const handle = await scope.create({
    namespace,
    messaging: { skipWelcome: true, customSendMessage: transport },
  });
  await handle.messaging.send('before');
  return { handle, instance };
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

  it('leaves a handler alone at release once its own once of it has fired', async () => {
    const namespace = 'released-once-fired';
    const { handle, instance } = await createWithInstance(namespace);
    const seen: string[] = [];
    const shared: EventBusSubscriptions = {
      type: BusEventType.SEND,
      handler: (event) => {
        seen.push((event as BusEventSend).data.input.text);
      },
    };
    handle.once(shared);
    await handle.messaging.send('fires once');
    instance.on(shared);
    handle.release();
    const current = await scope.create({ namespace });
    await current.messaging.send('after release');
    expect(seen).toEqual(['fires once', 'after release']);
  });

  it('empties no event type at release after a handler that is not a function', async () => {
    const namespace = 'released-no-handler';
    const { handle, instance } = await createWithInstance(namespace);
    const seen: string[] = [];
    instance.on({
      type: BusEventType.SEND,
      handler: () => {
        seen.push('instance');
      },
    });
    const logged = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    // The types require a handler; untyped JavaScript can pass a type alone.
    const typeAlone = { type: BusEventType.SEND } as EventBusSubscriptions;
    handle.on(typeAlone);
    handle.once(typeAlone);
    expect(logged).toHaveBeenCalledTimes(2);
    logged.mockRestore();
    handle.release();
    const current = await scope.create({ namespace });
    await current.messaging.send('after release');
    expect(seen).toEqual(['instance']);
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
    await expect(first.messaging.send('stale')).rejects.toThrow(
      'This chat shut down after its handle was released'
    );
    expect(old.texts).toEqual([]);
    expect(fresh.texts).toEqual([]);
    expect(first.state.get().messages.map(({ id }) => id)).toEqual(['old']);
    expect(first.state.get()).not.toBe(next.state.get());
    expect(next.state.get().messages).toEqual([]);
  });

  it('reaches the running chat with every call inside the window', async () => {
    const transport = recordingTransport();
    const desk = deskIntegration();
    const handle = await scope.create({
      namespace: 'released-window-calls',
      lifecycle: { releaseGraceMs: 60_000 },
      messaging: { skipWelcome: true, customSendMessage: transport.transport },
      serviceDeskFactory: desk.factory,
      upload: { onFileUpload: async () => ({}) },
    });
    handle.release();
    const { messaging, serviceDesk, state } = handle;
    const ids = () => state.get().messages.map(({ id }) => id);

    await expect(
      handle.updateConfig({
        namespace: 'released-window-calls',
        isReadonly: true,
      })
    ).resolves.toBeUndefined();
    await messaging.send('late');
    expect(transport.texts).toEqual(['late']);
    await messaging.failTurn({ error: { message: 'Broken' } });
    expect(state.get().status).toBe('error');
    messaging.clearError();
    expect(state.get().status).toBe('ready');
    await expect(messaging.stop()).resolves.toBeUndefined();
    const { id } = await messaging.addFile(new File(['a'], 'a.txt'));
    expect(state.get().pendingUploads.map((upload) => upload.id)).toEqual([id]);
    messaging.removeFile(id);
    expect(state.get().pendingUploads).toEqual([]);
    await messaging.upsertMessage('kept', MessageState.COMPLETE, () =>
      textResponse('kept', 'Kept')
    );
    expect(ids()).toContain('kept');
    await messaging.removeMessages(['kept']);
    expect(ids()).not.toContain('kept');
    await messaging.insertHistory([
      {
        message: textResponse('past', 'Past'),
        time: new Date(0).toISOString(),
      },
    ]);
    expect(ids()).toContain('past');
    await messaging.clearConversation();
    expect(ids()).toEqual([]);
    await desk.connect(handle);
    expect(state.get().humanAgent.isConnected).toBe(true);
    await serviceDesk.updateIsSuspended(true);
    expect(state.get().humanAgent.isSuspended).toBe(true);
    await serviceDesk.updateIsSuspended(false);
    await expect(serviceDesk.stopScreenShare()).resolves.toBeUndefined();
    await serviceDesk.endConversation();
    expect(desk.endCalls).toHaveLength(1);
    await messaging.restartConversation();
    expect(ids()).toEqual([]);
  });

  describe('once its chat has shut down', () => {
    /** A released handle whose window has run out. */
    async function expired() {
      const handle = await scope.create({
        namespace: 'released-expired',
        lifecycle: { releaseGraceMs: 100 },
      });
      await handle.messaging.upsertMessage('old', MessageState.COMPLETE, () =>
        textResponse('old', 'Old')
      );
      controlTimeouts();
      handle.release();
      await vi.advanceTimersByTimeAsync(100);
      return handle;
    }

    it.each(HANDLE_CALLS)('rejects %s', async (name, call) => {
      const handle = await expired();
      await expect(call(handle)).rejects.toMatchObject({
        name: 'Error',
        message: `This chat shut down after its handle was released, so ${name} did nothing. Call it on the handle from the latest createChatSDK call on its namespace.`,
      });
      expect(handle.state.get().messages.map(({ id }) => id)).toEqual(['old']);
    });

    it('keeps the members that return nothing silent', async () => {
      const handle = await expired();
      const logged = vi.spyOn(console, 'error');
      const last = handle.state.get();
      const handler: EventBusSubscriptions = {
        type: BusEventType.SEND,
        handler: () => undefined,
      };
      expect(handle.messaging.clearError()).toBeUndefined();
      expect(handle.messaging.removeFile('absent')).toBeUndefined();
      expect(handle.on(handler)).toBe(handle);
      expect(handle.once(handler)).toBe(handle);
      expect(handle.off(handler)).toBe(handle);
      expect(handle.state.subscribe(() => undefined)()).toBeUndefined();
      expect(handle.release()).toBeUndefined();
      expect(handle.destroy()).toBeUndefined();
      expect(handle.destroy()).toBeUndefined();
      expect(handle.state.get()).toBe(last);
      expect(logged).not.toHaveBeenCalled();
    });
  });

  it.each(HANDLE_CALLS)(
    'rejects %s once another handle destroys the chat',
    async (name, call) => {
      const namespace = 'released-destroyed-elsewhere';
      const first = await scope.create({ namespace });
      first.release();
      const current = await scope.create({ namespace });
      current.destroy();
      await expect(call(first)).rejects.toThrow(
        `Another handle destroyed this chat, so ${name} did nothing. Start a new chat.`
      );
    }
  );

  it.each(HANDLE_CALLS)(
    'rejects %s after its own destroy, without naming another handle',
    async (name, call) => {
      const handle = await scope.create({ namespace: 'released-own-destroy' });
      handle.release();
      handle.destroy();
      await expect(call(handle)).rejects.toThrow(
        `This chat was destroyed, so ${name} did nothing. Start a new chat.`
      );
    }
  );
});

describe('SDK callback instance', () => {
  it.each(INSTANCE_CALLS)(
    'rejects %s once its chat has shut down',
    async (name, call) => {
      const { handle, instance } = await createWithInstance('callback-expired');
      controlTimeouts();
      handle.release();
      await expect(instance.messaging.stop()).resolves.toBeUndefined();
      await vi.advanceTimersByTimeAsync(3000);
      await expect(call(instance)).rejects.toThrow(
        `This chat has shut down, so ${name} did nothing. Call it on the handle from the latest createChatSDK call on its namespace.`
      );
      expect(instance.messaging.clearError()).toBeUndefined();
      expect(instance.messaging.removeFile('absent')).toBeUndefined();
    }
  );

  it.each(INSTANCE_CALLS)(
    'rejects %s once its chat is destroyed',
    async (name, call) => {
      const { handle, instance } =
        await createWithInstance('callback-destroyed');
      handle.destroy();
      await expect(call(instance)).rejects.toThrow(
        `This chat was destroyed, so ${name} did nothing. Start a new chat.`
      );
    }
  );

  it.each(['release', 'destroy'] as const)(
    'leaves no unhandled rejection when a transport calls it after %s',
    async (end) => {
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => {
        unhandled.push(reason);
      };
      process.on('unhandledRejection', onUnhandled);
      const work = gate();
      let transportWork: Promise<void>;
      const reply = async (instance: ChatInstance) => {
        await work.promise;
        await instance.messaging.upsertMessage(
          'late',
          MessageState.COMPLETE,
          () => textResponse('late', 'Late')
        );
      };
      const transport: Transport = (_request, _options, instance) => {
        transportWork = reply(instance);
        return transportWork;
      };
      try {
        const handle = await scope.create({
          namespace: `callback-late-${end}`,
          lifecycle: { releaseGraceMs: 0 },
          messaging: { skipWelcome: true, customSendMessage: transport },
        });
        const sending = handle.messaging.send('slow');
        await nextTurn();
        handle[end]();
        // The send was under way, so it settles as it would have.
        await expect(
          bounded(sending, 'Send cut short')
        ).resolves.toBeUndefined();
        work.resolve();
        await expect(transportWork).rejects.toThrow(
          'so messaging.upsertMessage did nothing'
        );
        await nextTurn();
        expect(unhandled).toEqual([]);
      } finally {
        process.off('unhandledRejection', onUnhandled);
      }
    }
  );

  it('ends a destroyed agent chat whose end handler awaits a rejected call', async () => {
    const namespace = 'callback-end-handler';
    const desk = deskIntegration();
    const handle = await scope.create({
      namespace,
      serviceDeskFactory: desk.factory,
    });
    await desk.connect(handle);
    const rejected: unknown[] = [];
    const preEnd: EventBusSubscriptions = {
      type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      handler: async (_event, instance) => {
        try {
          await instance.messaging.send('goodbye');
        } catch (error) {
          rejected.push(error);
          throw error;
        }
      },
    };
    handle.on(preEnd);
    const logged = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    handle.destroy();
    await bounded(desk.returned, 'Desk end');
    const next = await bounded(scope.create({ namespace }), 'Next create');
    logged.mockRestore();
    expect(rejected).toHaveLength(1);
    expect(desk.endCalls).toHaveLength(1);
    expect(next.state.get().messages).toEqual([]);
  });
});
