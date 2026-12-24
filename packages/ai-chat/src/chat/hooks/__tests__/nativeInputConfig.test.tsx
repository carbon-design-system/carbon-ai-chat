/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import type InputSendControl from '@carbon/ai-chat-components/es/components/aichat-prompt-line/aichat-input-send-control.js';
import { NativeInputConfigHarness } from '../../components/input/__tests__/helpers/NativeInputConfigHarness';
import type ChatInput from '../../components/input/ChatInput';
import { ChatContext } from '../../contexts/ChatContext';
import type { InputProps } from '../../utils/inputTypes';
import type { PromptLineConfig } from '../../../types/config/InputConfig';
import actions from '../../../sdk/store/actions';
import {
  makeConfigStore,
  setupAfterEach,
  setupBeforeEach,
} from '../../__tests__/helpers/chat';
import {
  createInputServiceManager,
  disconnectNativeInputHosts,
  flushNativeInput as flush,
  mountNativeInputHost,
} from '../../components/input/__tests__/helpers/nativeInputHost';

async function fixture(
  input: PromptLineConfig = {},
  overrides: Partial<InputProps> = {},
  prepare?: (store: ReturnType<typeof makeConfigStore>) => void
) {
  const store = makeConfigStore({ promptLine: input });
  prepare?.(store);
  const { manager, errorOccurred } = createInputServiceManager(store);
  const { state, provider, owner } = await mountNativeInputHost(manager);
  const root = document.createElement('div');
  provider.shadowRoot.append(root);
  const props: InputProps = {
    disableInput: false,
    disableSend: false,
    isInputVisible: true,
    onSendInput: vi.fn(),
    onStopStreaming: async () => {},
    ...overrides,
  };
  const tree = (nextProps = props) => (
    <ChatContext.Provider value={state}>
      <NativeInputConfigHarness {...nextProps} contentOwner={owner} />
    </ChatContext.Provider>
  );
  const mounted = render(tree(), { container: root });
  const view = root.querySelector<ChatInput>('cds-aichat-chat-input');
  await act(async () => {
    await flush(view);
  });
  const changeConfig = async (next: Partial<PromptLineConfig>) => {
    await act(async () => {
      const config = store.getState().config;
      store.dispatch(
        actions.changeState({
          config: {
            ...config,
            public: {
              ...config.public,
              promptLine: { ...config.public.promptLine, ...next },
            },
          },
        })
      );
    });
    await act(async () => {
      await flush(view);
    });
  };
  return {
    view,
    owner,
    manager,
    props,
    tree,
    mounted,
    changeConfig,
    errorOccurred,
    root,
    provider,
    state,
  };
}

beforeEach(setupBeforeEach);
afterEach(() => {
  cleanup();
  disconnectNativeInputHosts();
  document.body.replaceChildren();
  setupAfterEach();
  vi.restoreAllMocks();
});

it('seeds tracked send content and its length guard when React supplies the first props after connection', async () => {
  const { view, props, tree, mounted } = await fixture(
    {},
    { trackInputState: true, restoreDraft: false, maxInputChars: 4 },
    (store) => {
      store.dispatch(
        actions.updateInputState({ rawValue: 'seeded draft' }, false)
      );
    }
  );
  const control = view.querySelector<InputSendControl>(
    'cds-aichat-input-send-control'
  );
  expect(control.hasValidInput).toBe(true);
  expect(control.disableSend).toBe(true);
  control.dispatchEvent(new CustomEvent('cds-aichat-input-send'));
  expect(props.onSendInput).not.toHaveBeenCalled();

  mounted.rerender(tree({ ...props, maxInputChars: 20 }));
  await act(async () => {
    await flush(view);
  });
  expect(control.hasValidInput).toBe(true);
  expect(control.disableSend).toBe(false);
  control.dispatchEvent(new CustomEvent('cds-aichat-input-send'));
  expect(props.onSendInput).toHaveBeenCalledTimes(1);
  // The staged draft is restored once into the first surface.
  expect(props.onSendInput).toHaveBeenCalledWith('seeded draft', {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'seeded draft' }] },
    ],
  });
});
