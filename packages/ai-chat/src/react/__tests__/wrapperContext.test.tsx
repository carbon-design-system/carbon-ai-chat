/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Custom content rendered through a React wrapper stays part of the host's
 * React tree. Host context reaches it, its events bubble to host handlers,
 * host error boundaries catch its errors, and its state and DOM nodes survive
 * unrelated host re-renders. A host Suspense boundary can't stall startup, and
 * restarting the conversation clears the content.
 *
 * A separate React root for the chat would silently break each of these, so
 * they are asserted here independently of how the host DOM is laid out.
 */

import React, {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useState,
} from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { Chat } from '../Chat.js';
import { ChatContainer } from '../ChatContainer.js';
import { ChatInstance } from '../../types/instance/ChatInstance.js';
import { RenderUserDefinedResponse } from '../../types/component/ChatContainer.js';
import { MessageResponseTypes } from '../../types/messaging/Messages.js';
import { resolvablePromise } from '../../sdk/utils/resolvablePromise.js';
import {
  addUserDefinedResponse,
  createBaseConfig,
  getChatShadowRoot,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';

const ThemeContext = createContext('none');

let probeEffects = 0;

function Probe() {
  const theme = useContext(ThemeContext);
  const [count, setCount] = useState(0);
  useEffect(() => {
    probeEffects += 1;
  }, []);
  return (
    <button
      type="button"
      data-probe="udr"
      onClick={() => setCount((value) => value + 1)}>
      {theme}:{count}
    </button>
  );
}

const renderProbe: RenderUserDefinedResponse = () => <Probe />;

interface HostProps {
  theme: string;
  onParentClick?: () => void;
  onBeforeRender: (instance: ChatInstance) => void;
  label?: string;
}

type Wrapper = (props: HostProps) => React.ReactElement;

const config = { ...createBaseConfig(), openChatByDefault: true };

const wrappers: Array<[string, Wrapper]> = [
  [
    'ChatContainer',
    ({ theme, onParentClick, onBeforeRender, label }) => (
      <ThemeContext.Provider value={theme}>
        {/* Observes React event bubbling only; nothing here is interactive. */}
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div onClick={onParentClick} data-label={label}>
          <ChatContainer
            {...config}
            onBeforeRender={onBeforeRender}
            renderUserDefinedResponse={renderProbe}
          />
        </div>
      </ThemeContext.Provider>
    ),
  ],
  [
    'Chat',
    ({ theme, onParentClick, onBeforeRender, label }) => (
      <ThemeContext.Provider value={theme}>
        {/* Observes React event bubbling only; nothing here is interactive. */}
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div onClick={onParentClick} data-label={label}>
          <Chat
            className="chat"
            {...config}
            onBeforeRender={onBeforeRender}
            renderUserDefinedResponse={renderProbe}
          />
        </div>
      </ThemeContext.Provider>
    ),
  ],
];

function probeButton() {
  return document.querySelector<HTMLButtonElement>('[data-probe="udr"]');
}

describe('React wrappers keep custom content in the host React tree', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  describe.each(wrappers)('%s', (_name, Host) => {
    it('runs custom content effects once and keeps its node while a response streams', async () => {
      let instance: ChatInstance | null = null;
      probeEffects = 0;
      render(
        <Host
          theme="light"
          onBeforeRender={(chat) => {
            instance = chat;
          }}
        />
      );
      await waitFor(() => expect(instance).not.toBeNull(), { timeout: 5000 });
      const item = (step: number) => ({
        streaming_metadata: { id: 'item-1' },
        response_type: MessageResponseTypes.USER_DEFINED,
        user_defined: { step },
      });
      const chunk = (value: unknown) =>
        act(() => instance.messaging.addMessageChunk(value as never));

      await chunk({
        streaming_metadata: { response_id: 'streamed' },
        partial_item: item(1),
      });
      await waitFor(() => expect(probeButton()).not.toBeNull(), {
        timeout: 5000,
      });
      const button = probeButton();
      fireEvent.click(button);

      await chunk({
        streaming_metadata: { response_id: 'streamed' },
        partial_item: item(2),
      });
      await chunk({
        streaming_metadata: { response_id: 'streamed' },
        complete_item: item(3),
      });
      await chunk({
        final_response: { id: 'streamed', output: { generic: [item(3)] } },
      });

      expect(probeButton()).toBe(button);
      expect(button.textContent).toBe('light:1');
      expect(document.querySelectorAll('[data-probe="udr"]')).toHaveLength(1);
      expect(probeEffects).toBe(1);
    });
  });

  it('lets the host choose the fallback for lazy custom content', async () => {
    const content = resolvablePromise<{ default: () => React.ReactElement }>();
    const DeferredContent = lazy(() => content);
    const onBeforeRender = vi.fn();
    const onAfterRender = vi.fn();
    render(
      <Suspense fallback={<p data-probe="host-loading">Loading response</p>}>
        <ChatContainer
          {...config}
          onBeforeRender={onBeforeRender}
          onAfterRender={onAfterRender}
          renderUserDefinedResponse={() => <DeferredContent />}
        />
      </Suspense>
    );
    await waitFor(() => expect(onAfterRender).toHaveBeenCalledTimes(1), {
      timeout: 5000,
    });
    const instance = onBeforeRender.mock.calls[0][0];
    try {
      await addUserDefinedResponse(instance, 'lazy-response');
      await waitFor(() =>
        expect(
          document.querySelector('[data-probe="host-loading"]')
        ).not.toBeNull()
      );
      await act(async () =>
        content.doResolve({
          default: () => <p data-probe="loaded-response">Loaded response</p>,
        })
      );
      await waitFor(() =>
        expect(
          document.querySelector('[data-probe="loaded-response"]')
        ).not.toBeNull()
      );
      expect(document.querySelector('[data-probe="host-loading"]')).toBeNull();
      expect(onBeforeRender).toHaveBeenCalledTimes(1);
      expect(onAfterRender).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () =>
        content.doResolve({ default: () => <p>Loaded response</p> })
      );
    }
  });

  it('finishes startup when a host sibling suspends while onBeforeRender is pending', async () => {
    const gate = resolvablePromise();
    const content = resolvablePromise<{ default: () => React.ReactElement }>();
    const DeferredSibling = lazy(() => content);
    const onBeforeRender = vi.fn(() => gate);
    const onAfterRender = vi.fn();

    function Page({ suspended }: { suspended: boolean }) {
      return (
        <Suspense fallback={<p data-probe="host-loading">Loading page</p>}>
          <ChatContainer
            {...config}
            onBeforeRender={onBeforeRender}
            onAfterRender={onAfterRender}
          />
          {suspended ? <DeferredSibling /> : <p>Sibling</p>}
        </Suspense>
      );
    }

    const view = render(<Page suspended={false} />);
    await waitFor(() => expect(onBeforeRender).toHaveBeenCalledTimes(1), {
      timeout: 5000,
    });

    // A plain update, not a transition, so the committed boundary shows its
    // fallback and hides the chat while the sibling loads.
    view.rerender(<Page suspended />);
    await waitFor(() =>
      expect(
        document.querySelector('[data-probe="host-loading"]')
      ).not.toBeNull()
    );
    await act(async () => gate.doResolve());
    await act(async () =>
      content.doResolve({
        default: () => <p data-probe="loaded-sibling">Loaded sibling</p>,
      })
    );
    await waitFor(() =>
      expect(
        document.querySelector('[data-probe="loaded-sibling"]')
      ).not.toBeNull()
    );

    await waitFor(() => expect(onAfterRender).toHaveBeenCalledTimes(1), {
      timeout: 5000,
    });
    const target = getChatShadowRoot().querySelector('.cds-aichat--react-app');
    await waitFor(() =>
      expect(target.querySelector('.cds-aichat--widget')).not.toBeNull()
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onBeforeRender).toHaveBeenCalledTimes(1);
    expect(onAfterRender).toHaveBeenCalledTimes(1);
  });

  it('clears custom message footers when the conversation restarts', async () => {
    let instance: ChatInstance | null = null;
    render(
      <ChatContainer
        {...config}
        onBeforeRender={(chat) => {
          instance = chat;
        }}
        renderCustomMessageFooter={(slotName) => (
          <span data-probe="message-footer">{slotName}</span>
        )}
      />
    );
    await waitFor(() => expect(instance).not.toBeNull(), { timeout: 5000 });
    await act(() =>
      instance.messaging.addMessage({
        id: 'with-footer',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.TEXT,
              text: 'reply',
              message_item_options: {
                custom_footer_slot: { slot_name: 'footer-1', is_on: true },
              },
            },
          ],
        },
      } as never)
    );
    await waitFor(() =>
      expect(
        document.querySelector('[data-probe="message-footer"]')?.textContent
      ).toBe('footer-1')
    );

    await act(() => instance.messaging.restartConversation());
    await waitFor(() =>
      expect(document.querySelector('[data-probe="message-footer"]')).toBeNull()
    );
  });

  // One wrapper is enough: the boundary sits above both, and the content
  // reaches it through the same portal.
});
