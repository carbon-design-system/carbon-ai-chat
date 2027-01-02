// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need.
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
  MessageResponseTypes,
  OptionItemPreference,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  pickFiles,
  responseOf,
  textResponse,
} from '../helpers/contract';

/** Every polite live region the chat shows, through open shadow roots. */
function politeRegions(root: ParentNode = document): Element[] {
  return Array.from(root.querySelectorAll('*')).flatMap((element) => [
    ...(element.getAttribute('aria-live') === 'polite' ? [element] : []),
    ...(element.shadowRoot ? politeRegions(element.shadowRoot) : []),
  ]);
}

/** Records each text the chat writes to a polite live region. */
function recordAnnouncements(): { said: string[]; stop(): void } {
  const said: string[] = [];
  const observers = politeRegions().map((region) => {
    const observer = new MutationObserver(() => {
      const text = region.textContent?.trim();
      if (text) {
        said.push(text);
      }
    });
    observer.observe(region, { childList: true });
    return observer;
  });
  return {
    said,
    stop: () => observers.forEach((observer) => observer.disconnect()),
  };
}

describe('public choice announcements', () => {
  contractSetup();

  it.each([
    ['button', OptionItemPreference.BUTTON],
    ['dropdown', OptionItemPreference.DROPDOWN],
  ])(
    'announces a silent %s choice once in its localized wording, and not a choice that shows a message',
    async (_control, preference) => {
      const backend = fakeBackend({ autoResolve: true });
      const { instance, unmount } = await contractChat({
        openChatByDefault: true,
        strings: {
          options_ariaAnnounceSelected: 'Owned pick: {label}',
          input_sendingMessage: 'Owned sending',
        },
        messaging: {
          skipWelcome: true,
          customSendMessage: backend.customSendMessage,
        },
      });
      await waitFor(() => expect(politeRegions()).not.toHaveLength(0));
      const { said, stop } = recordAnnouncements();
      const isDropdown = preference === OptionItemPreference.DROPDOWN;
      /** Adds an option list of its own and picks its first option. */
      const pick = async (label: string, silent: boolean, count: number) => {
        const title = `${label} list`;
        await act(() =>
          instance.messaging.addMessage(
            responseOf(title, [
              {
                response_type: MessageResponseTypes.OPTION,
                title,
                preference,
                options: [label, `Not ${label}`].map((name) => ({
                  label: name,
                  value: { input: { text: `${name} input` } },
                  silent,
                })),
              },
            ])
          )
        );
        if (isDropdown) {
          await waitFor(() =>
            expect(allByRole('combobox', title)).toHaveLength(1)
          );
          await click(byRole('combobox', title));
        }
        const role = isDropdown ? 'option' : 'button';
        await waitFor(() => expect(allByRole(role, label)).toHaveLength(1));
        await click(byRole(role, label));
        await waitFor(() => expect(backend.requests).toHaveLength(count));
        await waitFor(() => expect(instance.state.get().status).toBe('ready'));
      };
      try {
        await pick('Quiet route', true, 1);
        await waitFor(() =>
          expect(said.join(' ')).toContain(
            'Owned pick: Quiet route Owned sending'
          )
        );
        await pick('Spoken route', false, 2);
        // A later reply goes out after anything the second choice queued.
        await act(() =>
          instance.messaging.addMessage(textResponse('Last reply', 'last'))
        );
        await waitFor(() => expect(said.join(' ')).toContain('Last reply'));
        expect(said.join(' ').split('Owned pick:')).toHaveLength(2);
      } finally {
        stop();
        await act(async () => unmount());
      }
    }
  );

  it('announces nothing when an unfinished upload refuses the silent choice', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance, unmount } = await contractChat({
      openChatByDefault: true,
      strings: {
        input_uploadButtonLabel: 'Owned attach',
        options_ariaAnnounceSelected: 'Owned pick: {label}',
      },
      upload: { isOn: true, onFileUpload: () => new Promise(() => {}) },
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const refused = vi.spyOn(console, 'error').mockImplementation(() => {});
    await waitFor(() => expect(politeRegions()).not.toHaveLength(0));
    const { said, stop } = recordAnnouncements();
    try {
      await act(() =>
        instance.messaging.addMessage(
          responseOf('Upload list', [
            {
              response_type: MessageResponseTypes.OPTION,
              title: 'Upload list',
              preference: OptionItemPreference.BUTTON,
              options: [
                {
                  label: 'Quiet route',
                  value: { input: { text: 'quiet' } },
                  silent: true,
                },
              ],
            },
          ])
        )
      );
      await waitFor(() =>
        expect(allByRole('button', 'Quiet route')).toHaveLength(1)
      );
      await pickFiles('Owned attach', [new File(['x'], 'slow.txt')]);
      await click(byRole('button', 'Quiet route'));
      await waitFor(() => expect(refused).toHaveBeenCalled());
      await act(() =>
        instance.messaging.addMessage(textResponse('Last reply', 'last'))
      );
      await waitFor(() => expect(said.join(' ')).toContain('Last reply'));
      expect(said.join(' ')).not.toContain('Owned pick:');
      expect(backend.requests).toHaveLength(0);
    } finally {
      refused.mockRestore();
      stop();
      await act(async () => unmount());
    }
  });
});
