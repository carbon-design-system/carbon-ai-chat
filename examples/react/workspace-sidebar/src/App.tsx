/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Workspace sidebar
 *
 * Demonstrates: the workspace feature combined with a docked sidebar layout
 * built on the library's shipped `cds-aichat-sidebar` classes and driven by
 * `VIEW_CHANGE` / `VIEW_PRE_CHANGE` lifecycle hooks. Includes a custom host
 * chrome and `CornersType.SQUARE` for the sidebar treatment. The workspace
 * expand / contract modifiers compose on top of the shipped base class.
 *
 * APIs exercised:
 *   - `Chat` styled with the shipped sidebar-layout CSS
 *     (`@carbon/ai-chat/css/chat-sidebar-layout.css`)
 *   - `BusEventType.WORKSPACE_*` (open / pre-open / close)
 *   - `BusEventType.VIEW_CHANGE` / `VIEW_PRE_CHANGE`
 *   - `instance.customPanels.getPanel(PanelType.WORKSPACE)`
 *
 * Start reading at: `App()` and the view-change handlers in
 * `onBeforeRender`.
 */

import '@carbon/ai-chat/css/chat-sidebar-layout.css';
import './App.css';
import {
  BusEvent,
  BusEventType,
  BusEventWorkspacePreOpen,
  BusEventWorkspaceOpen,
  BusEventWorkspaceClose,
  BusEventViewChange,
  BusEventViewPreChange,
  Chat,
  ChatInstance,
  PublicConfig,
  ViewType,
  CornersType,
  RenderUserDefinedState,
  PanelType,
} from '@carbon/ai-chat';
import React, { useCallback, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@carbon/styles/css/styles.css';
import AiLaunch20 from '@carbon/icons-react/es/AiLaunch.js';

// These functions hook up to your back-end.
import { customSendMessage } from './customSendMessage';
// Workspace slot components
import { InventoryReportExample } from './InventoryReportExample';
import { InventoryStatusExample } from './InventoryStatusExample';
import { OutstandingOrdersExample } from './OutstandingOrdersExample';
import { OutstandingOrdersCard } from './OutstandingOrdersCard';
import { SqlEditorExample } from './SqlEditorExample';

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Define your config outside your React component, or wrap it in useMemo /
 * useCallback if it must live inside.
 *
 * Carbon AI Chat applies config changes in place — a new config object does not
 * restart the chat or your conversation. But a fresh reference on every render
 * makes the chat re-render more than it needs to, and makes any effect you key
 * on the config run every render. Keep the reference stable.
 */
const config: PublicConfig = {
  messaging: {
    customSendMessage,
  },
  layout: {
    // Square corners visually match the host sidebar chrome that hosts the chat.
    corners: CornersType.SQUARE,
  },
  // Open the chat eagerly so the embedded sidebar layout is visible on first load.
  openChatByDefault: true,
  // The header button reopens the chat, so turn off the chat's own launcher.
  launcher: { isOn: false },
};

function App() {
  const [instance, setInstance] = useState<ChatInstance | null>(null);
  const [stateText, setStateText] = useState<string>('Initial text');
  const [workspaceData, setWorkspaceData] = useState<{
    type: string | null;
    workspaceId?: string;
    additionalData?: any;
  }>({ type: null });

  // Sidebar state management
  const [sideBarOpen, setSideBarOpen] = useState(false);
  const [sideBarClosing, setSideBarClosing] = useState(false);
  const [workspaceExpanded, setWorkspaceExpanded] = useState(false);
  const [workspaceAnimating, setWorkspaceAnimating] = useState<
    'expanding' | 'contracting' | null
  >(null);
  const [clickInProgress, setClickInProgress] = useState(false);

  function onBeforeRender(instance: ChatInstance) {
    setInstance(instance);

    // BusEventType.WORKSPACE_PRE_OPEN: begin sidebar expansion before the workspace panel renders so the host frame animates in sync.
    instance.on({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: customWorkspacePreOpenHandler,
    });

    // BusEventType.WORKSPACE_OPEN: capture the resolved workspaceId / additionalData payload and stash it for renderWriteableElements.
    instance.on({
      type: BusEventType.WORKSPACE_OPEN,
      handler: customWorkspaceOpenHandler,
    });

    // BusEventType.WORKSPACE_PRE_CLOSE: kick off sidebar contraction before the panel actually unmounts.
    instance.on({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: customWorkspacePreCloseHandler,
    });

    // BusEventType.WORKSPACE_CLOSE: clear the stashed workspace data once the panel has finished closing.
    instance.on({
      type: BusEventType.WORKSPACE_CLOSE,
      handler: customWorkspaceCloseHandler,
    });
  }

  // Update state text periodically for demo purposes
  React.useEffect(() => {
    const interval = setInterval(
      () => setStateText(Date.now().toString()),
      2000
    );
    return () => clearInterval(interval);
  }, []);

  function customWorkspacePreOpenHandler(event: BusEvent) {
    const { data } = event as BusEventWorkspacePreOpen;
    console.log(
      data,
      'This event can be used to load additional resources into the workspace while displaying a manual loading state.'
    );
    // Expand sidebar when workspace is opening
    console.log('Expanding sidebar - workspace opening');
    setWorkspaceAnimating('expanding');
    setWorkspaceExpanded(true);
  }

  function customWorkspaceOpenHandler(event: BusEvent) {
    const { data } = event as BusEventWorkspaceOpen;
    console.log(data, 'Workspace panel opened');

    // Extract workspace data from the event
    const { workspaceId, additionalData } = data;
    const type = (additionalData as { type?: string })?.type || null;
    setWorkspaceData({ type, workspaceId, additionalData });
  }

  function customWorkspacePreCloseHandler() {
    // Contract sidebar when workspace is closing
    console.log('Contracting sidebar - workspace closing');
    setWorkspaceAnimating('contracting');
    setWorkspaceExpanded(false);
  }

  function customWorkspaceCloseHandler(event: BusEvent) {
    const { data } = event as BusEventWorkspaceClose;
    console.log(data, 'Workspace panel closed');

    // Clear workspace data when panel closes
    setWorkspaceData({ type: null });
  }

  const onViewChange = (event: BusEventViewChange, _instance: ChatInstance) => {
    if (event.newViewState.mainWindow) {
      setSideBarOpen(true);
    } else {
      setSideBarOpen(false);
      setSideBarClosing(false);
    }
  };

  const onViewPreChange = async (
    event: BusEventViewPreChange,
    _instance: ChatInstance
  ) => {
    if (!event.newViewState.mainWindow) {
      setSideBarClosing(true);
      // Hold the view transition until the sidebar collapse animation has visibly completed.
      await sleep(250);
    }
  };

  // Handle transitionend to remove animation classes
  const handleTransitionEnd = useCallback((event: React.TransitionEvent) => {
    // Only handle width transitions
    if (event.propertyName === 'width') {
      setWorkspaceAnimating(null);
    }
  }, []);

  // Handle header button click to toggle chat
  const handleHeaderButtonClick = async () => {
    if (!instance || clickInProgress) {
      return;
    }

    setClickInProgress(true);
    try {
      const state = instance.getState();
      console.log({ viewState: state.viewState });
      if (state.viewState.mainWindow) {
        await instance.changeView({ mainWindow: false });
      } else {
        await instance.changeView(ViewType.MAIN_WINDOW);
      }
    } finally {
      setClickInProgress(false);
    }
  };

  const renderUserDefinedResponse = useCallback(
    (state: RenderUserDefinedState, _instance: ChatInstance) => {
      const { messageItem } = state;
      if (messageItem) {
        switch (messageItem.user_defined?.user_defined_type) {
          case 'outstanding_orders_card':
            return (
              <OutstandingOrdersCard
                workspaceId={messageItem.user_defined.workspace_id as string}
                onMaximize={() => {
                  const workspaceId = messageItem.user_defined
                    ?.workspace_id as string;
                  const additionalData =
                    messageItem.user_defined?.additional_data;

                  // Seed renderWriteableElements synchronously so the panel has content the moment it opens.
                  setWorkspaceData({
                    type: (additionalData as { type?: string })?.type || null,
                    workspaceId,
                    additionalData,
                  });

                  // customPanels.getPanel(PanelType.WORKSPACE): obtain the workspace panel handle so a user gesture can open it imperatively.
                  const panel = _instance.customPanels?.getPanel(
                    PanelType.WORKSPACE
                  );
                  if (panel) {
                    panel.open({
                      workspaceId,
                      additionalData,
                    });
                  }
                }}
              />
            );
          default:
            return undefined;
        }
      }
      return undefined;
    },
    []
  );

  const renderWriteableElements = useMemo(() => {
    if (!instance || !workspaceData.type) {
      return { workspacePanelElement: null };
    }

    let component;
    switch (workspaceData.type) {
      case 'inventory_report':
        component = (
          <InventoryReportExample
            location="workspacePanelElement"
            instance={instance}
            parentStateText={stateText}
            workspaceId={workspaceData.workspaceId}
            additionalData={workspaceData.additionalData}
          />
        );
        break;
      case 'inventory_status':
        component = (
          <InventoryStatusExample
            location="workspacePanelElement"
            instance={instance}
            workspaceId={workspaceData.workspaceId}
            additionalData={workspaceData.additionalData}
          />
        );
        break;
      case 'outstanding_orders':
        component = (
          <OutstandingOrdersExample
            location="workspacePanelElement"
            instance={instance}
            workspaceId={workspaceData.workspaceId}
            additionalData={workspaceData.additionalData}
          />
        );
        break;
      case 'sql_editor':
        component = (
          <SqlEditorExample
            instance={instance}
            workspaceId={workspaceData.workspaceId}
            additionalData={workspaceData.additionalData}
          />
        );
        break;
      default:
        component = null;
    }

    return { workspacePanelElement: component };
  }, [instance, workspaceData, stateText]);

  // Build className for sidebar layout from the shipped `cds-aichat-sidebar`
  // base class plus this example's workspace expand/contract modifiers.
  let className = 'cds-aichat-sidebar';
  if (workspaceExpanded) {
    className += ' cds-aichat-sidebar--expanded';
  }
  if (workspaceAnimating === 'expanding') {
    className += ' cds-aichat-sidebar--expanding';
  } else if (workspaceAnimating === 'contracting') {
    className += ' cds-aichat-sidebar--contracting';
  }
  if (sideBarClosing) {
    className += ' cds-aichat-sidebar--closing';
  } else if (!sideBarOpen) {
    className += ' cds-aichat-sidebar--closed';
  }

  return (
    <>
      <header className="app-header">
        <h1 className="app-header__title">Workspace Sidebar Example</h1>
        {instance && (
          <button
            type="button"
            className="app-header__button"
            onClick={handleHeaderButtonClick}
            disabled={clickInProgress}
            aria-label="Toggle AI Chat">
            <AiLaunch20 />
          </button>
        )}
      </header>
      <div className={className} onTransitionEnd={handleTransitionEnd}>
        <Chat
          className="chat-custom-element"
          {...config}
          // Set the instance into state for usage.
          onBeforeRender={onBeforeRender}
          onViewChange={onViewChange}
          onViewPreChange={onViewPreChange}
          renderUserDefinedResponse={renderUserDefinedResponse}
          renderWriteableElements={renderWriteableElements}
        />
      </div>
    </>
  );
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
