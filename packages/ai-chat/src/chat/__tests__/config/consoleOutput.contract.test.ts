/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { MockInstance } from 'vitest';
import { act } from '@testing-library/react';

import {
  BusEventType,
  MessageResponseTypes,
  OnErrorData,
  PublicConfig,
  StreamChunk,
  ViewType,
} from '../../../aiChatEntry';
import {
  addChunk,
  changeView,
  contractChat,
  contractSetup,
  partialUserDefined,
} from '../helpers/contract';

/** The console methods the chat might print through. */
const METHODS = ['error', 'warn', 'info', 'log', 'debug'] as const;
type Method = (typeof METHODS)[number];

/** Spies every console method. Call `clear` after mounting. */
function spyConsole() {
  const spies = {} as Record<Method, MockInstance>;
  for (const method of METHODS) {
    spies[method] = vi.spyOn(console, method).mockImplementation(() => {});
  }
  return {
    spies,
    /** The first argument of each call to `method`. */
    lines: (method: Method) => spies[method].mock.calls.map(([text]) => text),
    clear: () => METHODS.forEach((method) => spies[method].mockClear()),
  };
}

/** A `complete_item` chunk whose item has no `streaming_metadata.id`. */
function chunkWithoutID(responseID: string): StreamChunk {
  return {
    streaming_metadata: { response_id: responseID },
    complete_item: { response_type: MessageResponseTypes.TEXT, text: 'Hi' },
  } as StreamChunk;
}

/** Mounts a chat and opens its main window. */
async function openChat(config: Partial<PublicConfig> = {}) {
  const mount = await contractChat({
    messaging: { skipWelcome: true },
    ...config,
  });
  await changeView(mount.instance, ViewType.MAIN_WINDOW);
  return mount;
}

/**
 * Connects a `cds-aichat-container` on a namespace another chat holds, and
 * resolves with the error it reports through `onError`.
 */
async function connectOnHeldNamespace(
  config: Partial<PublicConfig>
): Promise<OnErrorData> {
  const element = document.createElement('cds-aichat-container');
  let report: (data: OnErrorData) => void;
  const reported = new Promise<OnErrorData>((resolve) => {
    report = resolve;
  });
  Object.assign(element, config, { onError: report });
  await act(async () => {
    document.body.appendChild(element);
  });
  return reported;
}

// @covers config.onError instance.messaging.addMessageChunk instance.changeView
describe('console output', () => {
  contractSetup();

  let out: ReturnType<typeof spyConsole>;
  beforeEach(() => {
    out = spyConsole();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prints only errors in a production build', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { instance } = await openChat();
    out.clear();
    await changeView(instance, ViewType.LAUNCHER);
    await addChunk(instance, chunkWithoutID('r1'));
    await changeView(instance, 'bad' as ViewType);
    for (const method of ['warn', 'info', 'log', 'debug'] as const) {
      expect(out.spies[method]).not.toHaveBeenCalled();
    }
    expect(out.lines('error')).toHaveLength(1);
    expect(out.lines('error')[0]).toMatch(/^\[Chat\] /);
  });

  it('prints an error in a production build even when onError or a rejection reports it', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const config: Partial<PublicConfig> = {
      namespace: 'console-output-held',
      messaging: { skipWelcome: true },
      lifecycle: { reuseInstance: true },
    };
    const { instance } = await contractChat(config);
    out.clear();

    const reported = await connectOnHeldNamespace(config);
    expect(out.lines('error')).toContain(`[Chat] ${reported.message}`);

    out.clear();
    const failure = new Error('handler failed');
    instance.on({
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      handler: () => {
        throw failure;
      },
    });
    let caught: unknown;
    await act(async () => {
      await instance.messaging
        .addMessageChunk(partialUserDefined('u1', 'ud', { step: 1 }))
        .catch((error) => {
          caught = error;
        });
    });
    expect(caught).toBe(failure);
    expect(out.lines('error').length).toBeGreaterThan(0);
    expect(
      out.lines('error').every((text) => String(text).startsWith('[Chat] '))
    ).toBe(true);
    expect(out.spies.warn).not.toHaveBeenCalled();
  });

  it('prints a warning with the dev prefix in a development build', async () => {
    const { instance } = await openChat();
    out.clear();
    await addChunk(instance, chunkWithoutID('r1'));
    expect(out.lines('warn')).toHaveLength(1);
    expect(out.lines('warn')[0]).toMatch(/^\[Chat dev\] /);
  });
});
