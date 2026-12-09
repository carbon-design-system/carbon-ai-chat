/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '@carbon/ai-chat/css/chat-sidebar-layout.css';
import './DemoApp.css';
import '@carbon/styles/css/styles.css';
import '@carbon/ai-chat-components/es/components/chat-shell/index.js';

import {
  BusEvent,
  BusEventHistoryBegin,
  BusEventMessageItemCustom,
  BusEventPreReceive,
  BusEventType,
  BusEventViewChange,
  BusEventViewPreChange,
  BusEventWorkspacePreOpen,
  BusEventWorkspaceOpen,
  ChatContainer,
  ChatCustomElement,
  ChatUIInstance,
  FeedbackInteractionType,
  MarkdownRendererTableArgs,
  ChatUIConfig,
  RenderUserDefinedState,
  RenderCustomMessageFooter,
  RenderCustomRequestFooter,
  ServiceDesk,
  ServiceDeskFactoryOptions,
  EventBusSubscription,
} from '@carbon/ai-chat';
import { AISkeletonPlaceholder } from '@carbon/react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { addCustomFooterSlots } from '../framework/custom-footer-slots';
import { REMOUNT_CHAT_EVENT } from '../framework/demo-lifecycle-switcher';
import { Settings } from '../framework/types';
import { UserDefinedResponseExample } from './UserDefinedResponseExample';
import { WriteableElementExample } from './WriteableElementExample';
import { WorkspaceWriteableElementExample } from './WorkspaceWriteableElementExample';
import { HistoryWriteableElementExample } from './HistoryWriteableElementExample';
import {
  ExplainabilityPopoverActions,
  ExplainabilityPopoverContent,
} from './ExplainabilityPopoverExample';
import { MockServiceDesk } from '../mockServiceDesk/mockServiceDesk';

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const serviceDeskFactory = (parameters: ServiceDeskFactoryOptions) =>
  Promise.resolve(new MockServiceDesk(parameters) as ServiceDesk);

/**
 * Stand-in for a consumer's own table component. The class is the only hook a
 * page stylesheet has: the chat's own CSS lives in a shadow root, so a page
 * rule that lands on this node proves the chat put it in page light DOM.
 */
function renderCustomTable({ headers, rows }: MarkdownRendererTableArgs) {
  return (
    <div
      className="demo-markdown-custom-table"
      data-testid="demo_markdown_custom_table">
      {`Custom table: ${headers.length} columns, ${rows.length} rows`}
    </div>
  );
}

interface AppProps {
  config: ChatUIConfig;
  settings: Settings;
  onChatInstanceReady?: (instance: ChatUIInstance) => void;
}

function DemoApp({ config, settings, onChatInstanceReady }: AppProps) {
  const [sideBarOpen, setSideBarOpen] = useState(false);
  const [sideBarClosing, setSideBarClosing] = useState(false);
  const [workspaceExpanded, setWorkspaceExpanded] = useState(false);
  const [workspaceAnimating, setWorkspaceAnimating] = useState<
    'expanding' | 'contracting' | null
  >(null);
  const [instance, setInstance] = useState<ChatUIInstance | null>(null);
  const [stateText, setStateText] = useState<string>('Initial text');
  const isSidebarLayout = settings.layout === 'sidebar';

  useEffect(() => {
    // This demo continuously updates parent state to exercise live host-state
    // propagation into writeable elements / user-defined responses. It also adds
    // constant noise when profiling the chat's render performance, so it can be
    // turned off with the `?disableParentStateTimer` query param.
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('disableParentStateTimer')
    ) {
      return undefined;
    }
    const id = setInterval(() => setStateText(Date.now().toString()), 2000);
    return () => clearInterval(id);
  }, []);

  // Changing it renders a new chat element; see the lifecycle switcher.
  const [mountKey, setMountKey] = useState(0);
  useEffect(() => {
    const remount = () => setMountKey((key) => key + 1);
    window.addEventListener(REMOUNT_CHAT_EVENT, remount);
    return () => window.removeEventListener(REMOUNT_CHAT_EVENT, remount);
  }, []);
  /**
   * Handler for user_defined response types. You can just have a switch statement here and return the right component
   * depending on which component should be rendered.
   */
  const renderUserDefinedResponse = useCallback(
    (state: RenderUserDefinedState, _instance: ChatUIInstance) => {
      const { messageItem, partialItems } = state;
      // The event here will contain details for each user defined response that needs to be rendered.
      if (messageItem) {
        switch (messageItem.user_defined?.user_defined_type) {
          case 'green':
            return (
              <UserDefinedResponseExample
                text={messageItem.user_defined.text as string}
                parentStateText={stateText}
              />
            );
          case 'response-stopped':
            return <>Custom user_defined response stopped message.</>;
          default:
            return undefined;
        }
      }

      if (partialItems) {
        switch (partialItems[0].user_defined?.user_defined_type) {
          case 'green': {
            // The partial members are not concatenated, you get a whole array of chunks so you can special handle
            // concatenation as you want.
            const text = partialItems
              .map((item) => item.user_defined?.text)
              .join('');
            return (
              <UserDefinedResponseExample
                text={text}
                parentStateText={stateText}
              />
            );
          }
          default: {
            // Default to just showing a skeleton state for user_defined responses types we don't want to have special
            // streaming behavior for.
            return <AISkeletonPlaceholder className="fullSkeleton" />;
          }
        }
      }
    },
    [stateText]
  );

  /**
   * Both footer slots follow the same slot-visibility toggle as the writeable elements, and fill with the same
   * green box. Returning null with the slots hidden leaves the chat's own footer wrapper empty, which costs the
   * message no height.
   */
  const showSlots = settings.writeableElements === 'true';

  // The event handlers below are registered once in onBeforeRender, so they read the toggle through a ref.
  const showSlotsRef = useRef(showSlots);
  showSlotsRef.current = showSlots;

  const renderCustomMessageFooter: RenderCustomMessageFooter = useCallback(
    () =>
      showSlots ? (
        <WriteableElementExample
          location="renderCustomMessageFooter"
          parentStateText={stateText}
        />
      ) : null,
    [showSlots, stateText]
  );

  const renderCustomRequestFooter: RenderCustomRequestFooter = useCallback(
    () =>
      showSlots ? (
        <WriteableElementExample
          location="renderCustomRequestFooter"
          parentStateText={stateText}
        />
      ) : null,
    [showSlots, stateText]
  );

  /**
   * You can return a React element for each slot.
   */
  const historyIsMobile =
    instance?.getState().customPanels.history.isMobile ?? false;

  // Memoize history panel separately to prevent rerenders when stateText changes
  const historyPanelElement = useMemo(
    () => (
      <HistoryWriteableElementExample
        instance={instance as ChatUIInstance}
        isMobile={historyIsMobile}
      />
    ),
    [instance, historyIsMobile]
  );

  const allWriteableElements = useMemo(
    () => ({
      headerBottomElement: (
        <WriteableElementExample
          location="headerBottomElement"
          parentStateText={stateText}
        />
      ),
      headerFixedActionsElement: (
        <WriteableElementExample
          location="headerFixedActionsElement"
          parentStateText={stateText}
        />
      ),
      welcomeNodeBeforeElement: (
        <WriteableElementExample
          location="welcomeNodeBeforeElement"
          parentStateText={stateText}
        />
      ),
      homeScreenHeaderBottomElement: (
        <WriteableElementExample
          location="homeScreenHeaderBottomElement"
          parentStateText={stateText}
        />
      ),
      homeScreenAfterStartersElement: (
        <WriteableElementExample
          location="homeScreenAfterStartersElement"
          parentStateText={stateText}
        />
      ),
      homeScreenBeforeInputElement: (
        <WriteableElementExample
          location="homeScreenBeforeInputElement"
          parentStateText={stateText}
        />
      ),
      beforeInputElement: (
        <WriteableElementExample
          location="beforeInputElement"
          parentStateText={stateText}
        />
      ),
      afterInputElement: (
        <WriteableElementExample
          location="afterInputElement"
          parentStateText={stateText}
        />
      ),
      promptLineActionsEnd: (
        <WriteableElementExample
          location="promptLineActionsEnd"
          parentStateText={stateText}
        />
      ),
      promptLineSendButtonStart: (
        <WriteableElementExample
          location="promptLineSendButtonStart"
          parentStateText={stateText}
        />
      ),
      footerElement: (
        <WriteableElementExample
          location="footerElement"
          parentStateText={stateText}
        />
      ),
      aiTooltipAfterDescriptionElement: (
        <WriteableElementExample
          location="aiTooltipAfterDescriptionElement"
          parentStateText={stateText}
        />
      ),
      explainabilityPopoverContent: <ExplainabilityPopoverContent />,
      explainabilityPopoverActions: <ExplainabilityPopoverActions />,
      workspacePanelElement: (
        <WorkspaceWriteableElementExample
          location="workspacePanelElement"
          instance={instance as ChatUIInstance}
          parentStateText={stateText}
        />
      ),
      historyPanelElement,
    }),
    [instance, historyPanelElement, stateText]
  );

  /**
   * Determines which slots to render based on settings and config.
   * - If writeableElements is true: show all elements
   * - If writeableElements is false AND homescreen is custom: show only home screen specific elements
   * - Otherwise: show no elements
   */
  const renderWriteableElements = useMemo(() => {
    const isCustomHomeScreen = config.homescreen?.customContentOnly === true;
    const showHomeScreenElements = !showSlots && isCustomHomeScreen;

    let elements;

    if (showSlots) {
      const {
        explainabilityPopoverContent: _explainabilityPopoverContent,
        explainabilityPopoverActions: _explainabilityPopoverActions,
        ...writeableElements
      } = allWriteableElements;
      elements = writeableElements;
    } else if (showHomeScreenElements) {
      elements = {
        homeScreenHeaderBottomElement:
          allWriteableElements.homeScreenHeaderBottomElement,
        homeScreenAfterStartersElement:
          allWriteableElements.homeScreenAfterStartersElement,
      };
    } else {
      elements = {};
    }

    return {
      ...elements,
      workspacePanelElement: allWriteableElements.workspacePanelElement,
      historyPanelElement: allWriteableElements.historyPanelElement,
      explainabilityPopoverContent:
        allWriteableElements.explainabilityPopoverContent,
      explainabilityPopoverActions:
        allWriteableElements.explainabilityPopoverActions,
    };
  }, [allWriteableElements, showSlots, config.homescreen]);

  // The handlers the last mount added. A chat with reuse on keeps them
  // through a remount, so onBeforeRender removes them before it adds them again.
  const addedHandlers = useRef<EventBusSubscription[]>([]);

  const onBeforeRender = (instance: ChatUIInstance) => {
    setInstance(instance);
    // Notify parent component that instance is ready
    onChatInstanceReady?.(instance);

    instance.off(addedHandlers.current);
    addedHandlers.current = [
      // Here we are registering an event listener for if someone clicks on a button that throws
      // a client side event.
      {
        type: BusEventType.MESSAGE_ITEM_CUSTOM,
        handler: customButtonHandler,
      },

      // here we add a handler to the workspace pre open and open events
      {
        type: BusEventType.WORKSPACE_PRE_OPEN,
        handler: (event: BusEvent) => {
          const { data } = event as BusEventWorkspacePreOpen;
          console.log(
            data,
            'This event can be used to load additional resources into the workspace while displaying a manual loading state. in your writeableElement'
          );
          // Expand sidebar when workspace is opening (only in sidebar layout)
          if (isSidebarLayout) {
            console.log('Expanding sidebar - workspace opening');
            setWorkspaceAnimating('expanding');
            setWorkspaceExpanded(true);
          }
        },
      },

      {
        type: BusEventType.WORKSPACE_OPEN,
        handler: customWorkspaceOpenHandler,
      },

      // Listen for workspace pre-close to contract the sidebar
      {
        type: BusEventType.WORKSPACE_PRE_CLOSE,
        handler: () => {
          // Contract sidebar when workspace is closing (only in sidebar layout)
          if (isSidebarLayout) {
            console.log('Contracting sidebar - workspace closing');
            setWorkspaceAnimating('contracting');
            setWorkspaceExpanded(false);
          }
        },
      },

      {
        type: BusEventType.HISTORY_PANEL_NEW_CHAT,
        handler: () => window.alert('Creating new chat from header menu'),
      },

      // Handle feedback event.
      { type: BusEventType.FEEDBACK, handler: feedbackHandler },

      // With the slots shown, replies get a footer slot before the chat reads them: live ones on pre:receive, restored
      // ones on history:begin, which never passes through pre:receive.
      {
        type: BusEventType.PRE_RECEIVE,
        handler: (event: BusEvent) => {
          if (showSlotsRef.current) {
            addCustomFooterSlots((event as BusEventPreReceive).data);
          }
        },
      },
      {
        type: BusEventType.HISTORY_BEGIN,
        handler: (event: BusEvent) => {
          if (showSlotsRef.current) {
            (event as BusEventHistoryBegin).messages.forEach(
              addCustomFooterSlots
            );
          }
        },
      },
    ];
    instance.on(addedHandlers.current);
  };

  /**
   * Listens for view changes on the AI chat.
   */
  const onViewChange = isSidebarLayout
    ? (event: BusEventViewChange, _instance: ChatUIInstance) => {
        if (event.newViewState.mainWindow) {
          setSideBarOpen(true);
        } else {
          setSideBarOpen(false);
          setSideBarClosing(false);
        }
      }
    : undefined;

  /**
   * Handles pre-view-change lifecycle for sidebar transitions.
   */
  const onViewPreChange = isSidebarLayout
    ? async (event: BusEventViewPreChange, _instance: ChatUIInstance) => {
        if (!event.newViewState.mainWindow) {
          setSideBarClosing(true);
          await sleep(250);
        }
      }
    : undefined;

  // Handle transitionend to remove animation classes
  const handleTransitionEnd = useCallback((event: React.TransitionEvent) => {
    // Only handle width transitions
    if (event.propertyName === 'width') {
      setWorkspaceAnimating(null);
    }
  }, []);

  // And some logic to add the right classname to our custom element depending
  // on what mode we are in. The sidebar layout uses the shipped
  // `cds-aichat-sidebar` classes plus the workspace expand/contract modifiers.
  let className = '';
  if (settings.layout === 'fullscreen') {
    className = 'fullScreen';
  } else if (isSidebarLayout) {
    className = 'cds-aichat-sidebar';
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
  }

  const headerConfig = config.header;

  // Memoized because `markdown` is compared by reference: a fresh literal each
  // render would rebuild every custom-renderer host on every parent update.
  const markdownConfig = useMemo(
    () =>
      settings.markdownCustomRenderers === 'true'
        ? { ...config.markdown, customRenderers: { table: renderCustomTable } }
        : config.markdown,
    [config.markdown, settings.markdownCustomRenderers]
  );

  return settings.layout === 'float' ? (
    <ChatContainer
      key={mountKey}
      {...config}
      header={headerConfig}
      markdown={markdownConfig}
      onBeforeRender={onBeforeRender}
      renderUserDefinedResponse={renderUserDefinedResponse}
      renderCustomMessageFooter={renderCustomMessageFooter}
      renderCustomRequestFooter={renderCustomRequestFooter}
      renderWriteableElements={renderWriteableElements}
      serviceDeskFactory={serviceDeskFactory}
    />
  ) : (
    <div onTransitionEnd={handleTransitionEnd}>
      <ChatCustomElement
        key={mountKey}
        {...config}
        header={headerConfig}
        markdown={markdownConfig}
        className={className as string}
        onViewPreChange={onViewPreChange}
        onViewChange={onViewChange}
        onBeforeRender={onBeforeRender}
        renderUserDefinedResponse={renderUserDefinedResponse}
        renderCustomMessageFooter={renderCustomMessageFooter}
        renderCustomRequestFooter={renderCustomRequestFooter}
        renderWriteableElements={renderWriteableElements}
        serviceDeskFactory={serviceDeskFactory}
      />
    </div>
  );
}

/**
 * Handles when the user submits feedback.
 */
function feedbackHandler(event: any) {
  if (event.interactionType === FeedbackInteractionType.SUBMITTED) {
    const { ...reportData } = event;
    setTimeout(() => {
      // eslint-disable-next-line no-alert
      window.alert(JSON.stringify(reportData, null, 2));
    });
  }
}

/**
 * Listens for clicks from buttons with custom events attached.
 */
function customButtonHandler(event: BusEvent) {
  const { messageItem } = event as BusEventMessageItemCustom;
  // The 'custom_event_name' property comes from the button response type with button_type of custom_event.
  if (messageItem.custom_event_name === 'alert_button') {
    // eslint-disable-next-line no-alert
    window.alert(messageItem.user_defined?.text);
  }
}

/**
 * Listens for workspace panel open event.
 */
function customWorkspaceOpenHandler(event: BusEvent) {
  const { data } = event as BusEventWorkspaceOpen;
  console.log(data, 'open handler');
}

export { DemoApp };
