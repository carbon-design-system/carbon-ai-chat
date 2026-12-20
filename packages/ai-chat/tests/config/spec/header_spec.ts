/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, render, waitFor } from '@testing-library/react';

import { ChatContainer } from '../../../src/react/ChatContainer';
import { chatStore } from '../../../src/chat/services/attachChatView';

import { MinimizeButtonIconType } from '../../../src/types/config/HeaderConfig';

import { ChatContainerProps } from '../../../src/types/component/ChatContainer';

import { createBaseTestProps, setupAfterEach } from '../../test_helpers';

import { applyConfigChangesDynamically } from '../../../src/chat/utils/dynamicConfigUpdates';

import { doCreateStore } from '../../../src/sdk/store/doCreateStore';

import { ServiceManager } from '../../../src/sdk/services/ServiceManager';

import { NamespaceService } from '../../../src/sdk/services/NamespaceService';

import { PublicConfig } from '../../../src/types/config/PublicConfig';

import actions from '../../../src/sdk/store/actions';
import type { ChatInstance } from '../../../src/types/instance/ChatInstance';

import { BusEventType } from '../../../src/types/events/eventBusTypes';

import { viewActions } from '../../../src/chat/state';

import { withView } from '../../test_helpers';

describe('Config Header', () => {
  const createBaseProps = (): Partial<ChatContainerProps> => ({
    ...createBaseTestProps(),
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('header', () => {
    it('should store complete header in state', async () => {
      const header = {
        minimizeButtonIconType: MinimizeButtonIconType.SIDE_PANEL_LEFT,
        hideMinimizeButton: true,
        showRestartButton: false,
      };

      const props: Partial<ChatContainerProps> = {
        ...createBaseProps(),
        header,
      };

      let capturedInstance: any = null;
      const onBeforeRender = jest.fn((instance) => {
        capturedInstance = instance;
      });

      render(React.createElement(ChatContainer, { ...props, onBeforeRender }));

      await waitFor(
        () => {
          expect(capturedInstance).not.toBeNull();
        },
        { timeout: 5000 }
      );

      const store = (capturedInstance as any).serviceManager.store;
      const state = store.getState();
      expect(state.config.public.header).toEqual(header);
    });

    it('should store header with minimize icon type only', async () => {
      const header = {
        minimizeButtonIconType: MinimizeButtonIconType.CLOSE,
      };

      const props: Partial<ChatContainerProps> = {
        ...createBaseProps(),
        header,
      };

      let capturedInstance: any = null;
      const onBeforeRender = jest.fn((instance) => {
        capturedInstance = instance;
      });

      render(React.createElement(ChatContainer, { ...props, onBeforeRender }));

      await waitFor(
        () => {
          expect(capturedInstance).not.toBeNull();
        },
        { timeout: 5000 }
      );

      const store = (capturedInstance as any).serviceManager.store;
      const state = store.getState();
      expect(state.config.public.header).toEqual(header);
    });

    it('should store header with button visibility flags', async () => {
      const header = {
        hideMinimizeButton: false,
        showRestartButton: true,
      };

      const props: Partial<ChatContainerProps> = {
        ...createBaseProps(),
        header,
      };

      let capturedInstance: any = null;
      const onBeforeRender = jest.fn((instance) => {
        capturedInstance = instance;
      });

      render(React.createElement(ChatContainer, { ...props, onBeforeRender }));

      await waitFor(
        () => {
          expect(capturedInstance).not.toBeNull();
        },
        { timeout: 5000 }
      );

      const store = (capturedInstance as any).serviceManager.store;
      const state = store.getState();
      expect(state.config.public.header).toEqual(header);
    });

    it('should store header with showAiLabel flag', async () => {
      const header = {
        showAiLabel: false,
        showRestartButton: true,
      };

      const props: Partial<ChatContainerProps> = {
        ...createBaseProps(),
        header,
      };

      let capturedInstance: any = null;
      const onBeforeRender = jest.fn((instance) => {
        capturedInstance = instance;
      });

      render(React.createElement(ChatContainer, { ...props, onBeforeRender }));

      await waitFor(
        () => {
          expect(capturedInstance).not.toBeNull();
        },
        { timeout: 5000 }
      );

      const store = (capturedInstance as any).serviceManager.store;
      const state = store.getState();
      expect(state.config.public.header).toEqual(header);
    });

    it('should handle undefined header in state', async () => {
      const props: Partial<ChatContainerProps> = {
        ...createBaseProps(),
        // header intentionally omitted
      };

      let capturedInstance: any = null;
      const onBeforeRender = jest.fn((instance) => {
        capturedInstance = instance;
      });

      render(React.createElement(ChatContainer, { ...props, onBeforeRender }));

      await waitFor(
        () => {
          expect(capturedInstance).not.toBeNull();
        },
        { timeout: 5000 }
      );

      const store = (capturedInstance as any).serviceManager.store;
      const state = store.getState();
      expect(state.config.public.header).toBeUndefined();
    });
  });

  describe('Dynamic Header Config Updates', () => {
    let serviceManager: ServiceManager;

    beforeEach(() => {
      const initialConfig: PublicConfig = {
        assistantName: 'Test Assistant',
      };

      const store = withView(
        doCreateStore({ public: initialConfig }, {} as ServiceManager),
        initialConfig
      );
      serviceManager = {
        store,
        namespace: new NamespaceService('test'),
        messageCoordinator: { timeoutMS: 30000 } as any,
        humanAgentService: null,
      } as unknown as ServiceManager;
    });

    it('should handle header config changes dynamically', async () => {
      const previousConfig: PublicConfig = {
        header: {
          title: 'Old Header',
          hideMinimizeButton: false,
        },
      };

      const newConfig: PublicConfig = {
        header: {
          title: 'New Header',
          hideMinimizeButton: true,
          showRestartButton: true,
          showAiLabel: false,
        },
      };

      await applyConfigChangesDynamically(
        previousConfig,
        newConfig,
        serviceManager
      );

      const state = chatStore(serviceManager).getState();
      expect(state.config.public.header?.title).toBe('New Header');
      expect(state.config.public.header?.hideMinimizeButton).toBe(true);
      expect(state.config.public.header?.showRestartButton).toBe(true);
      expect(state.config.public.header?.showAiLabel).toBe(false);
    });
  });
});

/**
 * The assistant, agent, home and mobile-history views keep their header
 * controls through the real `ChatContainer` and its `Header` wrapper. The
 * store-state cases above render no header, so these mount the chat.
 */
describe('header controls through the ChatContainer wrapper', () => {
  // Earlier cases in this file mount chats too, so each case starts from a
  // fresh saved session and view state.
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });
  afterEach(() => {
    setupAfterEach();
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  /** The mounted chat's store, with its view slice, through the instance's test-only handle. */
  function getStore(instance: ChatInstance) {
    return chatStore(instance.serviceManager!);
  }

  async function mountChat(props: Partial<ChatContainerProps>) {
    let instance: ChatInstance;
    const after = jest.fn();
    render(
      React.createElement(ChatContainer, {
        ...createBaseTestProps(),
        openChatByDefault: true,
        shouldTakeFocusIfOpensAutomatically: false,
        ...props,
        onBeforeRender: (chat: ChatInstance) => {
          instance = chat;
        },
        onAfterRender: after,
      })
    );
    await waitFor(() => expect(after).toHaveBeenCalledTimes(1), {
      timeout: 5000,
    });
    const store = getStore(instance);
    const base = () =>
      document.querySelector('cds-aichat-container')?.shadowRoot?.querySelector<
        HTMLElement & {
          headerTitle?: string;
          navigationType?: string;
          navigationOverflowItems?: { text: string; onClick?: () => void }[];
          actions?: { text: string }[];
        }
      >('cds-aichat-header-view cds-aichat-chat-header');
    await waitFor(() => expect(base()).toBeTruthy());
    return { instance, store, base };
  }

  it('keeps the assistant view title and actions', async () => {
    const { base } = await mountChat({
      homescreen: { isOn: false },
      header: { title: 'Assistant header', showRestartButton: true },
    });
    await waitFor(() => expect(base().headerTitle).toBe('Assistant header'));
    expect(base().navigationType).toBe('none');
    expect(base().actions.map((action) => action.text)).toEqual([
      'Restart conversation',
      'Close the chat window',
    ]);
  });

  it.each([
    [true, 'shows'],
    [false, 'hides'],
  ])('with showAiLabel %s, the header %s the AI label', async (showAiLabel) => {
    await mountChat({
      homescreen: { isOn: false },
      header: { title: 'AI header', showAiLabel },
    });
    const label = () =>
      document
        .querySelector('cds-aichat-container')
        .shadowRoot.querySelector(
          'cds-aichat-header-view .cds-aichat--header__slug'
        );
    await waitFor(() => expect(Boolean(label())).toBe(showAiLabel as boolean));
  });

  it('keeps the home view controls and the back control after leaving home', async () => {
    const { store, base } = await mountChat({
      homescreen: { isOn: true, greeting: 'Welcome' },
      header: { title: 'Home header' },
    });
    await waitFor(() => expect(base().headerTitle).toBe('Home header'));
    await waitFor(() => expect(base().navigationType).toBe('none'));
    act(() => {
      store.dispatch(viewActions.toggleHomeScreen());
    });
    await waitFor(() => expect(base().navigationType).toBe('back'));
  });

  it('hides the home control while an agent is connecting', async () => {
    const { store, base } = await mountChat({
      homescreen: { isOn: true, greeting: 'Welcome' },
    });
    act(() => {
      store.dispatch(viewActions.toggleHomeScreen());
    });
    await waitFor(() => expect(base().navigationType).toBe('back'));
    act(() => {
      store.dispatch(
        actions.setAppStateValue('humanAgentState', {
          ...store.getState().humanAgentState,
          isConnecting: true,
        })
      );
    });
    await waitFor(() => expect(base().navigationType).toBe('none'));
  });

  it('keeps the menu and actions, without the home item, during a live agent chat', async () => {
    const { store, base } = await mountChat({
      homescreen: { isOn: true, greeting: 'Welcome' },
      header: {
        title: 'Agent header',
        showRestartButton: true,
        menuOptions: [{ text: 'Help', handler: () => {} }],
      },
    });
    act(() => {
      store.dispatch(viewActions.toggleHomeScreen());
    });
    const { languagePack } = store.getState();
    await waitFor(() =>
      expect(base().navigationOverflowItems?.map((item) => item.text)).toEqual([
        languagePack.homeScreen_overflowMenuHomeScreen,
        'Help',
      ])
    );
    act(() => {
      const persisted = store.getState().persistedToBrowserStorage;
      store.dispatch(
        actions.updatePersistedState({
          humanAgentState: { ...persisted.humanAgentState, isConnected: true },
        })
      );
    });
    await waitFor(() =>
      expect(base().navigationOverflowItems?.map((item) => item.text)).toEqual([
        'Help',
      ])
    );
    expect(base().navigationType).toBe('overflow');
    expect(base().headerTitle).toBe('Agent header');
    expect(base().actions.map((action) => action.text)).toEqual([
      'Restart conversation',
      'Close the chat window',
    ]);
  });

  it('keeps the mobile history menu and fires its new-chat event', async () => {
    const { instance, store, base } = await mountChat({
      homescreen: { isOn: false },
      history: { isOn: true },
    });
    const newChat = jest.fn();
    instance.on({
      type: BusEventType.HISTORY_PANEL_NEW_CHAT,
      handler: newChat,
    });
    act(() => {
      store.dispatch(viewActions.setHistoryPanelOptions(true, false));
    });
    const { languagePack } = store.getState();
    await waitFor(() => expect(base().navigationType).toBe('overflow'));
    const items = base().navigationOverflowItems;
    expect(items.map((item) => item.text)).toEqual(
      expect.arrayContaining([
        languagePack.history_new_chat,
        languagePack.history_view_chats,
      ])
    );
    act(() => {
      items
        .find((item) => item.text === languagePack.history_new_chat)
        .onClick();
    });
    expect(newChat).toHaveBeenCalledTimes(1);
  });

  it('fires historyPanel:pre:open once, before the panel opens, from the mobile history menu', async () => {
    const { instance, store, base } = await mountChat({
      homescreen: { isOn: false },
      history: { isOn: true },
    });
    const openWhenFired: boolean[] = [];
    instance.on({
      type: BusEventType.HISTORY_PANEL_PRE_OPEN,
      handler: async () => {
        openWhenFired.push(store.getState().view.historyPanelState.isOpen);
      },
    });
    act(() => {
      store.dispatch(viewActions.setHistoryPanelOptions(true, false));
    });
    const customPanel = store.getState().view.customPanelState;
    const { languagePack } = store.getState();
    await waitFor(() => expect(base().navigationType).toBe('overflow'));
    act(() => {
      base()
        .navigationOverflowItems.find(
          (item) => item.text === languagePack.history_view_chats
        )
        .onClick();
    });
    expect(openWhenFired).toEqual([false]);
    expect(store.getState().view.historyPanelState.isOpen).toBe(true);
    expect(store.getState().view.customPanelState).toBe(customPanel);
  });
});
