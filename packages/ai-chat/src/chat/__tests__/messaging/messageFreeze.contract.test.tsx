/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import {
  BusEventType,
  MessageResponseTypes,
  type BusEventReceive,
  type BusEventWorkspaceOpen,
  type MessageResponse,
  type PreviewCardItem,
} from '../../../aiChatEntry';
import {
  byRole,
  click,
  contractChat,
  contractSetup,
  mainPanelText,
  recordEvents,
  responseOf,
  textResponse,
} from '../helpers/contract';

/** Mounts an open chat with no welcome, and records `receive`. */
async function mountRecordingReceive(strings = {}) {
  const mount = await contractChat({
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    strings,
  });
  const events = recordEvents(mount.instance, [BusEventType.RECEIVE]);
  /** The chat's own copy, as `receive` hands it over. */
  const received = () =>
    events.of<BusEventReceive>(BusEventType.RECEIVE)[0].data as MessageResponse;
  return { mount, received };
}

describe('legacy public message ownership', () => {
  contractSetup();

  it('copies caller metadata containing typed null and undefined values, and freezes only the copy', async () => {
    const nested: Record<string, unknown> = { empty: null };
    const payload: Record<string, unknown> = {
      empty: null,
      missing: undefined,
      nested,
    };
    const message = textResponse('Null metadata', 'legacy-null');
    message.output.generic[0].user_defined = payload;
    const { mount, received } = await mountRecordingReceive();
    try {
      await act(() => mount.instance.messaging.addMessage(message));
      expect(Object.isFrozen(message)).toBe(false);
      expect(Object.isFrozen(payload)).toBe(false);
      expect(Object.isFrozen(nested)).toBe(false);
      const stored = received().output.generic[0].user_defined;
      expect(stored).not.toBe(payload);
      expect(Object.isFrozen(received())).toBe(true);
      expect(Object.isFrozen(stored)).toBe(true);
      expect(Object.isFrozen(stored.nested)).toBe(true);
      expect(stored.empty).toBeNull();
      expect('missing' in stored).toBe(true);
      expect(stored.missing).toBeUndefined();
      await waitFor(() => expect(mainPanelText()).toContain('Null metadata'));
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('copies a typed caller metadata cycle, and freezes only the copy', async () => {
    const payload: Record<string, unknown> = { label: 'cycle' };
    payload.self = payload;
    const message = textResponse('Cyclic metadata', 'legacy-cycle');
    message.output.generic[0].user_defined = payload;
    const { mount, received } = await mountRecordingReceive();
    try {
      await act(() => mount.instance.messaging.addMessage(message));
      expect(Object.isFrozen(message)).toBe(false);
      expect(Object.isFrozen(payload)).toBe(false);
      expect(payload.self).toBe(payload);
      const stored = received().output.generic[0].user_defined;
      expect(stored).not.toBe(payload);
      expect(Object.isFrozen(stored)).toBe(true);
      expect(stored.self).toBe(stored);
      await waitFor(() => expect(mainPanelText()).toContain('Cyclic metadata'));
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('freezes no function in a response with no output, which it replaces with an error', async () => {
    const callback = () => 'host callback';
    const fields = { callback };
    const message = { id: 'legacy-no-output' } as MessageResponse;
    message.acme = fields;
    const { mount, received } = await mountRecordingReceive();
    try {
      await act(() => mount.instance.messaging.addMessage(message));
      expect(received()).not.toBe(message);
      expect(Object.isFrozen(received())).toBe(true);
      expect(Object.isFrozen(message)).toBe(false);
      expect(Object.isFrozen(fields)).toBe(false);
      expect(Object.isFrozen(callback)).toBe(false);
    } finally {
      await act(async () => mount.unmount());
    }
  });

  // @covers event.workspace:open response-type.preview_card
  it('freezes neither a function nor an Error in caller metadata, even after a workspace opens from the message', async () => {
    const viewDetails = 'Ownership view details';
    const callback = () => 'host callback';
    const failure = new Error('host error');
    const payload: Record<string, unknown> = { callback, failure };
    const card = {
      response_type: MessageResponseTypes.PREVIEW_CARD,
      title: 'Ownership card',
      workspace_options: { preferredLocation: 'start' },
      user_defined: payload,
    } as PreviewCardItem;
    const message = responseOf('legacy-card', [card]);
    const { mount, received } = await mountRecordingReceive({
      previewCard_viewDetails: viewDetails,
    });
    const workspace = recordEvents(mount.instance, [
      BusEventType.WORKSPACE_OPEN,
    ]);
    try {
      await act(() => mount.instance.messaging.addMessage(message));
      await click(byRole('button', viewDetails));
      await waitFor(() =>
        expect(workspace.of(BusEventType.WORKSPACE_OPEN)).toHaveLength(1)
      );
      const [open] = workspace.of<BusEventWorkspaceOpen>(
        BusEventType.WORKSPACE_OPEN
      );
      const opened = open.data.fullMessage.output.generic[0].user_defined;
      expect(opened.callback).toBe(callback);
      expect(opened.failure).toBe(failure);
      expect(Object.isFrozen(received())).toBe(true);
      expect(Object.isFrozen(received().output.generic[0].user_defined)).toBe(
        true
      );
      expect(Object.isFrozen(message)).toBe(false);
      expect(Object.isFrozen(card)).toBe(false);
      expect(Object.isFrozen(payload)).toBe(false);
      expect(Object.isFrozen(callback)).toBe(false);
      expect(Object.isFrozen(failure)).toBe(false);
    } finally {
      await act(async () => mount.unmount());
    }
  });
});
