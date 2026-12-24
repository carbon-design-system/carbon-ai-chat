/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import {
  ChatInstance,
  PageObjectId,
  type PublicConfig,
} from '../../../aiChatEntry';
import {
  allByRole,
  byTestId,
  DANA,
  fakeDesk,
  focusHostButton,
} from '../helpers/contract';
import {
  mountPanelHost,
  type HostFramework,
  type HostLayout,
} from '../helpers/browserPanels';
import { FOCUS_WAIT, focusSetup, hasFocus } from '../helpers/browserFocus';

/** Where focus goes when a file staged in the input is removed. */

const MOUNTS = (
  [
    ['react', 'float'],
    ['web-component', 'sidebar'],
  ] as [HostFramework, HostLayout][]
).flatMap(([framework, layout]) =>
  (['assistant', 'agent'] as const).map((chat) => ({ framework, layout, chat }))
);

const END_CHAT = 'Focus end chat';

focusSetup();

const removeButton = (name: string) =>
  allByRole('button', `Focus remove ${name}`)[0] ?? null;
const input = () => byTestId(PageObjectId.INPUT);

/** Stages files through the instance, in a chat with a bot or an agent. */
async function mountWithFiles(
  { framework, layout, chat }: (typeof MOUNTS)[number],
  names: string[]
): Promise<ChatInstance> {
  const desk = fakeDesk();
  const config: Partial<PublicConfig> =
    chat === 'agent'
      ? { serviceDeskFactory: desk.factory }
      : { upload: { isOn: true, onFileUpload: async () => ({ fields: [] }) } };
  const { instance } = await mountPanelHost(framework, layout, {
    ...config,
    strings: {
      agent_connectedButtonEndChat: END_CHAT,
      fileSharing_removeButtonTitleWithName: 'Focus remove {filename}',
    },
  });
  // Let the chat's own focus land first, so it can't take focus from a test: the
  // input when the chat opens, then the end button when an agent joins.
  await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
  if (chat === 'agent') {
    await act(async () => {
      await instance.serviceDesk.startConversation();
      await desk.callback().agentJoined(DANA);
      desk.callback().updateCapabilities({
        allowFileUploads: true,
        allowMultipleFileUploads: true,
      });
    });
    await expect
      .poll(
        () => hasFocus(allByRole('button', END_CHAT)[0] ?? null),
        FOCUS_WAIT
      )
      .toBe(true);
  }
  await act(async () => {
    for (const name of names) {
      await instance.messaging.addFile(
        new File(['x'], name, { type: 'text/plain' })
      );
    }
  });
  await expect
    .poll(() => names.every((name) => removeButton(name)), FOCUS_WAIT)
    .toBe(true);
  return instance;
}

describe.each(MOUNTS)('$framework $layout $chat chat', (mount) => {
  it('moves focus to the next file, then to the text field', async () => {
    const instance = await mountWithFiles(mount, ['a.txt', 'b.txt']);
    removeButton('a.txt').focus();
    await userEvent.keyboard('{Enter}');
    await expect
      .poll(() => hasFocus(removeButton('b.txt')), FOCUS_WAIT)
      .toBe(true);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
    expect(instance.state.get().pendingUploads).toEqual([]);
  });

  it('leaves focus on the page when code removes the last file', async () => {
    const instance = await mountWithFiles(mount, ['a.txt']);
    const pageButton = focusHostButton();
    const [{ id }] = instance.state.get().pendingUploads;
    await act(async () => instance.messaging.removeFile(id));
    await expect.poll(() => removeButton('a.txt'), FOCUS_WAIT).toBe(null);
    expect(hasFocus(pageButton)).toBe(true);
  });
});
