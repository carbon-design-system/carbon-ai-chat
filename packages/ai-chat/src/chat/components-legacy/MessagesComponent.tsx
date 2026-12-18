/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cx from 'classnames';
import throttle from 'lodash-es/throttle.js';
import React, { Fragment, PureComponent, ReactNode, useMemo } from 'react';
import { useSelector } from '../hooks/useSelector';
import { usePublicChatState } from '../hooks/usePublicChatState';
import DownToBottom16 from '@carbon/icons/es/down-to-bottom/16.js';
import { HumanAgentBannerContainer } from './humanAgent/HumanAgentBannerContainer';
import { MessagesScrollHandle } from './MessagesScrollHandle';
import { MessagesScrollToBottomButton } from './MessagesScrollToBottomButton';
import { ProcessingWithText } from '../components/helpers/ProcessingWithText/ProcessingWithText';
import { MessagesView } from './MessagesView';
import SystemMessage from '@carbon/ai-chat-components/es/react/system-message.js';
import WriteableElement from '../components/helpers/WriteableElement/WriteableElement';
import {
  HasServiceManager,
  withServiceManager,
} from '../hocs/withServiceManager';
import {
  humanAgentDisplayStateOf,
  selectInputIsReadonly,
} from '../../sdk/store/selectors';
import { AppState } from '../../types/state/AppState';
import { shallowEqual } from '../../sdk/store/appStore';
import { AutoScrollOptions } from '../../types/utilities/HasDoAutoScroll';
import HasIntl from '../../types/utilities/HasIntl';
import { HasRequestFocus } from '../../types/utilities/HasRequestFocus';
import { LocalMessageItem } from '../../types/messaging/LocalMessageItem';
import { IS_MOBILE } from '../../sdk/utils/browserUtils';
import { WriteableElementName } from '../../sdk/utils/constants';
import { applyDynamicStyles, clearDynamicStyles } from '../utils/cspStyleUtils';
import { formatShortcutForDisplay } from '../utils/keyboardUtils';
import {
  isRequest,
  isResponse,
  getMessageIDForUserInput,
} from '../../sdk/utils/messageUtils';
import {
  MessagesScrollController,
  type PortableMessage,
  type ScrollHost,
} from '../utils/messagesAutoScrollController';
import { buildRenderableMessageMetadata } from '../utils/messagesRenderUtils';
import { messagesByID } from '../utils/drawnMessageItems';
import type { DrawnMessageItem } from '../hooks/useDrawnMessageItems';
import type { MessageItem } from '../../types/instance/ChatSDKState';
import { consoleError } from '../../sdk/utils/miscUtils';
import MessageComponent, {
  MessageClass,
  type MessageLanguagePackStrings,
  MoveFocusType,
  selectMessageLanguagePackStrings,
} from './MessageComponent';
import type { PublicStateService } from '../../sdk/services/PublicStateService';
import {
  Message,
  MessageRequest,
  SystemMessageItem,
} from '../../types/messaging/Messages';
import type { PublicChatState } from '../../types/instance/PublicChatState';
import { LanguagePack } from '../../types/config/LanguagePack';
import { CarbonTheme } from '../../types/config/CarbonTheme';
import { ChatShortcutConfig } from '../../types/config/ShortcutConfig';
import { carbonIconToReact } from '../utils/carbonIcon';

const DownToBottom = carbonIconToReact(DownToBottom16);

/**
 * Scroll notification UI throttle - updates the "scroll to bottom" button visibility.
 * Visual indicator update doesn't need to be frame-perfect.
 */
const SCROLL_NOTIFICATION_THROTTLE_MS = 200;

/**
 * Write `min-block-size` for the bottom spacer via the shared dynamic
 * stylesheet. Clears dynamic styles when deficit is 0.
 */
function applySpacerDeficit(spacerElem: HTMLElement, deficit: number): void {
  if (deficit === 0) {
    clearDynamicStyles(spacerElem, 'spacer');
  } else {
    applyDynamicStyles(spacerElem, 'spacer', {
      'min-block-size': `${deficit}px`,
    });
  }
}

/**
 * Determines if a message qualifies as a scroll target (pin target).
 *
 * Rules:
 * - A MessageRequest always qualifies unless it is a welcome request.
 * - A MessageResponse qualifies only if its corresponding request had `history.silent = true`,
 *   and was not a welcome request.
 */
function shouldScrollToMessage(
  message: Message,
  publicMessagesByID: ReadonlyMap<string, Readonly<Message>>
): boolean {
  if (isResponse(message)) {
    const messageRequest = publicMessagesByID.get(message?.request_id) as
      Readonly<MessageRequest> | undefined;

    if (messageRequest?.history?.is_welcome_request) {
      return false;
    }

    // If the request for this response was silent, scroll to the response instead of where
    // the silent user message would be.
    return Boolean(messageRequest?.history?.silent);
  }

  if (isRequest(message)) {
    return !message.history?.is_welcome_request;
  }

  return false;
}

/** Each drawn item list's local items, built once per list. */
const drawnLocalItems = new WeakMap<
  readonly DrawnMessageItem[],
  LocalMessageItem[]
>();

/** Each drawn item list's messages by ID, built once per list. */
const drawnMessages = new WeakMap<
  readonly DrawnMessageItem[],
  Record<string, Message>
>();

function localItemsOf(drawnItems: readonly DrawnMessageItem[]) {
  let items = drawnLocalItems.get(drawnItems);
  if (!items) {
    items = drawnItems.map((drawn) => drawn.localMessageItem);
    drawnLocalItems.set(drawnItems, items);
  }
  return items;
}

function drawnMessagesByID(drawnItems: readonly DrawnMessageItem[]) {
  let messages = drawnMessages.get(drawnItems);
  if (!messages) {
    messages = Object.fromEntries(
      drawnItems.map((drawn) => [drawn.message.id, drawn.message])
    );
    drawnMessages.set(drawnItems, messages);
  }
  return messages;
}

/**
 * The view's flags for every item, keyed by public item ID, and the lookup from a local item's ID
 * to that item ID. Both come from one state, so a row's flags are found under the ID its local
 * item has in that state.
 */
interface MessageItemFlagLookup {
  flags: AppState['view']['messageItemFlags'];
  itemIDs: ReadonlyMap<string, string>;
}

/** Selects the view's flags with the item IDs they're keyed by, from one state. */
function selectMessageItemFlagLookup(publicStateService: PublicStateService) {
  return (state: AppState): MessageItemFlagLookup => ({
    flags: state.view.messageItemFlags,
    itemIDs: publicStateService.messageItemIDsByLocalID(state),
  });
}

/**
 * The view's flags for the item a local item draws, or `undefined` when it has none. Found the way
 * `useMessageItemFlags` finds them.
 *
 * @param lookup The flags and item IDs, from one state.
 * @param localItemID The local item's ID (`ui_state.id`).
 */
function messageItemFlagsOf(
  lookup: MessageItemFlagLookup,
  localItemID: string
) {
  const itemID = lookup.itemIDs.get(localItemID);
  return itemID === undefined ? undefined : lookup.flags[itemID];
}

/**
 * The type of the function used for scrolling elements inside the scroll panel into view.
 */
type ScrollElementIntoViewFunction = (
  element: HTMLElement,
  paddingTop?: number,
  paddingBottom?: number
) => void;

interface MessagesOwnProps extends HasIntl, HasServiceManager {
  /**
   * The items to display in this chat window, from `instance.state.messageItems`: its top-level
   * entries, each with the chat's own local item and message.
   */
  drawnItems: readonly DrawnMessageItem[];

  /**
   * A callback function that will request that focus be moved to the main input field.
   */
  requestInputFocus: () => void;

  /**
   * The name of the assistant.
   */
  assistantName: string;

  /**
   * The URL pointing to an avatar image for the assistant.
   */
  assistantAvatarUrl: string;

  /**
   * The callback that is called when the user clicks the "end agent chat" button.
   */
  onEndHumanAgentChat: () => void;

  /**
   * The current locale.
   */
  locale: string;

  /**
   * Indicates which CarbonTheme is in use.
   */
  carbonTheme: CarbonTheme;
}

/**
 * The only language-pack strings MessagesComponent reads as props. Narrowing to
 * these (instead of the whole `languagePack` slice) keeps this PureComponent from
 * re-rendering on any unrelated string change — every other scroll-handle variant
 * is resolved through `intl.formatMessage` by id, not through these props.
 */
type MessagesLanguagePackStrings = Pick<
  LanguagePack,
  | 'messages_scrollHandle'
  | 'messages_scrollHandleEnd'
  | 'messages_processingLabel'
  | 'messages_scrollMoreButton'
  | 'messages_requestCancelled'
>;

/**
 * Only the AppState slices and derived values that MessagesComponent actually
 * reads. Narrowing the config to specific fields lets reconciliation keep their
 * references stable across unrelated config changes, so this heavy component
 * doesn't re-render on every config update.
 */
interface MessagesInjectedState {
  /** The messages in public state, by ID, to find a response's request. */
  publicMessagesByID: ReadonlyMap<string, Readonly<Message>>;
  /** The agent state, from public state. */
  humanAgent: PublicChatState['humanAgent'];
  disclaimersAccepted: AppState['view']['persistedToBrowserStorage']['disclaimersAccepted'];
  /** Effective whole-chat read-only state (override or config). */
  isInputReadonly: boolean;
  disclaimerIsOn: boolean | undefined;
  persistFeedback: boolean | undefined;
  hideAvatar: boolean | undefined;
  languagePack: MessagesLanguagePackStrings;
  /** The language-pack strings each row draws, shared by every row. */
  messageLanguagePack: MessageLanguagePackStrings;
  /** Whether the AI theme is on, which each row's assistant avatar follows. */
  aiEnabled: boolean;
  /** The view's flags for each item, with the item IDs they're keyed by. */
  itemFlags: MessageItemFlagLookup;
  keyboardShortcutConfig: Required<ChatShortcutConfig>;
  isMessageLoadingCounter: number;
  isMessageLoadingText?: string;
}

interface MessagesProps extends MessagesOwnProps, MessagesInjectedState {}

interface MessagesState {
  /**
   * Indicates if the scroll handle has focus. This will be used to display the focus indicator on the actual scroll
   * panel.
   */
  scrollHandleHasFocus: boolean;
  /**
   * Indicates if there are messages below where the scroll bar currently is set.
   */
  scrollDown: boolean;
}

/**
 * MessagesComponent orchestrates three concerns:
 * 1) message rendering and focus navigation
 * 2) auto-scroll lifecycle integration
 * 3) bridge methods consumed by external callers via ref (ChatInstance/AppShell)
 *
 * Auto-scroll model:
 * - A qualifying message is "pinned" near the top of the viewport.
 * - A bottom spacer is grown/shrunk so that pin position is reachable/stable as content changes.
 * - Streaming updates consume spacer progressively; when streaming ends we recalculate from scratch.
 */
class MessagesComponent extends PureComponent<MessagesProps, MessagesState> {
  /**
   * Default state.
   */
  public readonly state: Readonly<MessagesState> = {
    scrollHandleHasFocus: false,
    scrollDown: false,
  };

  /** The local items of the drawn items, in order. */
  private get localMessageItems(): LocalMessageItem[] {
    return localItemsOf(this.props.drawnItems);
  }

  /**
   * A registry of references to the child {@link MessageComponent} instances. The keys of the map are the IDs of
   * each message item and the value is the ref to the component.
   */
  private messageRefs: Map<string, MessageClass> = new Map();

  /**
   * Each row's ref callback, by message item ID. A row keeps the same callback across renders, so a
   * memoized row whose props didn't change can skip rendering.
   */
  private rowRefs = new Map<string, (component: MessageClass | null) => void>();

  /**
   * A ref to the scrollable container that contains the messages.
   */
  public messagesContainerWithScrollingRef = React.createRef<HTMLDivElement>();

  /**
   * A ref to the top scroll handle button.
   */
  public scrollHandleTopRef = React.createRef<HTMLButtonElement>();

  /**
   * A ref to the bottom scroll handle button.
   */
  public scrollHandleBottomRef = React.createRef<HTMLButtonElement>();

  /**
   * A ref to the element that acts as a handle for scrolling.
   */
  public agentBannerRef = React.createRef<HasRequestFocus>();

  /**
   * Spacer element at the bottom of the messages list. We set this element's
   * min-block-size attribute in order to ensure the request message is brought to the
   * top of the chat.
   */
  private bottomSpacerRef = React.createRef<HTMLDivElement>();

  /**
   * The framework-agnostic scroll/spacer engine. This host implements
   * {@link ScrollHost} and delegates all scroll behavior to the controller.
   */
  private scroll: MessagesScrollController = new MessagesScrollController(
    this.createScrollHost()
  );

  /**
   * Builds the {@link ScrollHost} adapter the controller uses to read/write the DOM
   * without knowing about React. Semantic booleans (`isPinnable`/`isStreaming`/
   * `isResponse`) are computed here from the drawn items and public messages.
   */
  private createScrollHost(): ScrollHost {
    return {
      getScrollContainer: () => this.messagesContainerWithScrollingRef.current,
      getSpacer: () => this.bottomSpacerRef.current,
      setSpacerHeight: (px: number) => {
        const spacerElem = this.bottomSpacerRef.current;
        if (spacerElem) {
          applySpacerDeficit(spacerElem, px);
        }
      },
      setScrollHeightFloor: (px: number) => {
        const messagesElement = this.bottomSpacerRef.current?.parentElement;
        if (!messagesElement) {
          return;
        }
        if (px === 0) {
          clearDynamicStyles(messagesElement, 'scroll-height-floor');
        } else {
          applyDynamicStyles(messagesElement, 'scroll-height-floor', {
            'min-block-size': `${px}px`,
          });
        }
      },
      getMessages: () => this.getPortableMessages(),
      hasMessage: (id) => this.props.publicMessagesByID.has(id),
      onScrollGeometryChanged: () => this.renderScrollDownNotification(),
    };
  }

  /**
   * Maps the current drawn items to the framework-neutral
   * {@link PortableMessage}[] the controller consumes, in document order.
   */
  private getPortableMessages(): PortableMessage[] {
    const { drawnItems, publicMessagesByID } = this.props;
    let previousMessageID: string | null = null;
    return drawnItems.map(
      ({ localMessageItem: item, message: fullMessage }) => {
        const isFirstItem = previousMessageID !== item.fullMessageID;
        previousMessageID = item.fullMessageID;
        const streamingState = item.ui_state.streamingState;
        return {
          id: item.ui_state.id,
          messageId: item.fullMessageID,
          element: this.messageRefs.get(item.ui_state.id)?.ref?.current ?? null,
          isPinnable:
            isFirstItem && fullMessage
              ? shouldScrollToMessage(fullMessage, publicMessagesByID)
              : false,
          isStreaming: Boolean(streamingState && !streamingState.isDone),
          isResponse: Boolean(fullMessage && isResponse(fullMessage)),
        };
      }
    );
  }

  componentDidMount(): void {
    this.scroll.connect();
  }

  /**
   * Captures scrollTop immediately before React commits DOM changes. Used by
   * componentDidUpdate to detect and cancel browser-initiated scrollTop adjustments
   * (Safari scroll anchoring) that occur synchronously during layout.
   */
  getSnapshotBeforeUpdate(
    _prevProps: MessagesProps,
    _prevState: MessagesState
  ): number | null {
    const el = this.messagesContainerWithScrollingRef.current;
    return el ? el.scrollTop : null;
  }

  componentDidUpdate(
    oldProps: MessagesProps,
    _prevState: MessagesState,
    snapshot: number | null
  ): void {
    // Check if human agent banner just became visible
    const oldDisplayState = humanAgentDisplayStateOf(oldProps.humanAgent);
    const newDisplayState = humanAgentDisplayStateOf(this.props.humanAgent);

    // Request focus when banner transitions from hidden to visible
    if (
      !oldDisplayState.isConnectingOrConnected &&
      newDisplayState.isConnectingOrConnected
    ) {
      // Use requestAnimationFrame to ensure the banner has rendered
      requestAnimationFrame(() => {
        this.requestHumanAgentBannerFocus();
      });
    }

    // Delegate all scroll/spacer maintenance to the controller. It reads the
    // latest messages from this host and compares against its own baseline. The
    // pre-commit snapshot feeds the Safari scroll-anchoring restore.
    this.scroll.onHostUpdated(snapshot);
  }

  componentWillUnmount(): void {
    this.scroll.disconnect();
    this.renderScrollDownNotification.cancel();
  }

  /**
   * This will run internal auto-scroll to ensure proper scrolling behavior when the window is resized.
   */
  public onResize = (): void => {
    // Resize can invalidate both "scroll down" visibility and pin geometry.
    this.renderScrollDownNotification();
    this.scroll.onContainerResize();
  };

  /**
   * Public auto-scroll entry point exposed through ChatInstance/AppShell.
   * Thin pass-through to the controller.
   */
  public doAutoScroll = (options: AutoScrollOptions = {}): void => {
    this.scroll.doAutoScroll(options);
  };

  /**
   * Returns the current scrollBottom value for the message scroll panel.
   */
  public getContainerScrollBottom = (): number => {
    return this.scroll.getContainerScrollBottom();
  };

  /**
   * Scrolls the given element into view so that it is fully visible. If the element is already visible, then no
   * scrolling will be done. Thin pass-through to the controller.
   *
   * @param element The element to scroll into view.
   * @param paddingTop An additional pixel value that will over scroll by this amount to give a little padding between
   * the element and the top of the scroll area.
   * @param paddingBottom An additional pixel value that will over scroll by this amount to give a little padding
   * between the element and the top of the scroll area.
   * @param animate Prefer animation
   */
  public scrollElementIntoView = (
    element: HTMLElement,
    paddingTop = 8,
    paddingBottom = 8,
    animate = false
  ): void => {
    this.scroll.scrollElementIntoView(
      element,
      paddingTop,
      paddingBottom,
      animate
    );
  };

  /**
   * Moves focus to the button in the agent header.
   */
  public requestHumanAgentBannerFocus() {
    if (this.agentBannerRef.current) {
      return this.agentBannerRef.current.requestFocus();
    }
    return false;
  }

  /**
   * Moves focus to the first item of the last message.
   * Used by keyboard shortcut to toggle between input and message list.
   */
  public requestFocusOnFirstItemOfLastMessage() {
    const { localMessageItems } = this;
    if (localMessageItems.length === 0) {
      return false;
    }

    // Get the last message's full ID
    const lastItem = localMessageItems[localMessageItems.length - 1];
    const lastMessageID = lastItem.fullMessageID;

    // Find the first item of that message
    const firstItemOfLastMessage = localMessageItems.find(
      (item) => item.fullMessageID === lastMessageID
    );

    if (firstItemOfLastMessage) {
      const ref = this.messageRefs.get(firstItemOfLastMessage.ui_state.id);
      if (ref) {
        ref.requestHandleFocus();
        return true;
      }
    }
    return false;
  }

  /**
   * Scrolls to the (full) message with the given ID. Since there may be multiple message items in a given
   * message, this will scroll the first message to the top of the message window.
   *
   * @param messageID The (full) message ID to scroll to.
   * @param animate Whether or not the scroll should be animated. Defaults to false.
   */
  public doScrollToMessage(messageID: string, animate = false) {
    try {
      // Resolve the (full) message id to the first matching row's element (this host
      // owns the id → element mapping), then delegate the actual scroll to the controller.
      const { localMessageItems } = this;
      let panelComponent: MessageClass;
      for (let index = 0; index <= localMessageItems.length; index++) {
        const messageItem = localMessageItems[index];
        if (messageItem.fullMessageID === messageID) {
          panelComponent = this.messageRefs.get(messageItem.ui_state.id);
          break;
        }
      }

      if (panelComponent) {
        this.scroll.doScrollToMessageElement(
          panelComponent.ref.current,
          animate
        );
      }
    } catch (error) {
      // Just ignore any errors. It's not the end of the world if scrolling doesn't work for any reason.
      consoleError('An error occurred while attempting to scroll.', error);
    }
  }

  /**
   * Calculates if there are any messages at the bottom out of the scroll view of the container.
   * The result determines if the user should be told if they need to scroll down to view more
   * messages or not. Thin pass-through to the controller's scroll-to-bottom decision.
   */
  public checkMessagesOutOfView() {
    return this.scroll.isScrolledAwayFromBottom();
  }

  /**
   * Updates the state after checking if there are any unread messages in the chat view
   */
  public renderScrollDownNotification = throttle(
    () => {
      const shouldRender = this.checkMessagesOutOfView();
      // Throttled to avoid setState churn during continuous scroll/stream updates.
      this.setState({
        scrollDown: shouldRender,
      });
    },
    SCROLL_NOTIFICATION_THROTTLE_MS,
    { leading: false, trailing: true }
  );

  /**
   * Get all the elements inside the lastBotMessageGroupID.
   */
  public getLastOutputMessageElements(): HTMLElement[] {
    const { localMessageItems } = this;
    const { drawnItems } = this.props;
    const lastMessage = drawnItems[drawnItems.length - 1]?.message;
    if (isResponse(lastMessage)) {
      const elements: HTMLElement[] = [];
      let hasFoundLastBotMessageGroupID = false;

      // Loop from end of messages array until we find the elements with the lastBotMessageGroupID.
      for (let index = localMessageItems.length - 1; index >= 0; index--) {
        const messageItem = localMessageItems[index];
        const componentRef = this.messageRefs.get(messageItem?.ui_state.id);
        if (componentRef) {
          const { getLocalMessage } = componentRef;
          if (getLocalMessage().fullMessageID === lastMessage.id) {
            hasFoundLastBotMessageGroupID = true;
            const element = componentRef.ref?.current;
            if (element) {
              elements.push(element);
            } else {
              // If there are no refs to the elements yet, there is nothing to do here.
              break;
            }
          } else if (hasFoundLastBotMessageGroupID) {
            break;
          }
        }
      }
      // Reverse so the older messages are first.
      return elements.reverse();
    }

    return [];
  }

  /**
   * The ref callback for the row of this message item, the same one on every render. React can
   * detach a ref and attach it again without unmounting the row (StrictMode, or a hidden subtree
   * shown again), so the callback puts itself back in the cache when it attaches.
   */
  private rowRefOf(messageItemID: string) {
    let ref = this.rowRefs.get(messageItemID);
    if (!ref) {
      ref = (component: MessageClass | null) => {
        if (component) {
          this.messageRefs.set(messageItemID, component);
          if (!this.rowRefs.has(messageItemID)) {
            this.rowRefs.set(messageItemID, ref);
          }
        } else {
          this.messageRefs.delete(messageItemID);
          if (this.rowRefs.get(messageItemID) === ref) {
            this.rowRefs.delete(messageItemID);
          }
        }
      };
      this.rowRefs.set(messageItemID, ref);
    }
    return ref;
  }

  /**
   * Renders the given message.
   *
   * @param localMessage The localMessage to be processed.
   * @param messageItem The item's entry in `instance.state.messageItems`.
   * @param fullMessage The full message to be processed.
   * @param messagesIndex The index of the message.
   * @param showBeforeWelcomeNodeElement Boolean indicating if this is the first message in the most recent welcome
   * node.
   * @param isMessageForInput Indicates if this message is part the most recent message response that allows for input.
   * @param isFirstMessageItem Indicates if this message item is the first item in a message response.
   * @param isLastMessageItem Indicates if this message item is the last item in a message response.
   * @param lastMessageID The ID of the last full message shown.
   */
  renderMessage(
    localMessage: LocalMessageItem,
    messageItem: Readonly<MessageItem>,
    fullMessage: Message,
    messagesIndex: number,
    showBeforeWelcomeNodeElement: boolean,
    isMessageForInput: boolean,
    isFirstMessageItem: boolean,
    isLastMessageItem: boolean,
    lastMessageID: string,
    previousIsUnnamedRequest?: boolean
  ) {
    const {
      serviceManager,
      requestInputFocus,
      disclaimersAccepted,
      assistantName,
      assistantAvatarUrl,
      isInputReadonly,
      disclaimerIsOn,
      persistFeedback,
      locale,
      isMessageLoadingCounter,
      hideAvatar,
      intl,
      carbonTheme,
      messageLanguagePack,
      aiEnabled,
      itemFlags,
    } = this.props;

    const { isHumanAgentTyping } = humanAgentDisplayStateOf(
      this.props.humanAgent
    );

    // If there is a disclaimer, messages should only be rendered once it's accepted.
    if (disclaimerIsOn && !disclaimersAccepted[window.location.hostname]) {
      return null;
    }

    const totalMessagesWithTyping =
      this.props.drawnItems.length +
      (isMessageLoadingCounter > 0 || isHumanAgentTyping ? 1 : 0);

    const isLastMessage = messagesIndex === totalMessagesWithTyping - 1;
    const className = cx({
      'cds-aichat--message--first-message': messagesIndex === 0,
      'cds-aichat--message--last-message': isLastMessage,
    });

    // Allow for feedback to persist if configured to otherwise user can only
    // provide feedback on the last message.
    const allowNewFeedback =
      persistFeedback || localMessage.fullMessageID === lastMessageID;

    const messageItemID = localMessage.ui_state.id;
    const flags = messageItemFlagsOf(itemFlags, messageItemID);
    const message = (
      <MessageComponent
        ref={this.rowRefOf(messageItemID)}
        className={className}
        localMessageItem={localMessage}
        messageItem={messageItem}
        message={fullMessage}
        requestInputFocus={requestInputFocus}
        serviceManager={serviceManager}
        messagesIndex={messagesIndex}
        assistantName={assistantName}
        assistantAvatarUrl={assistantAvatarUrl}
        disableUserInputs={isInputReadonly}
        isMessageForInput={isMessageForInput}
        showAvatarLine={isFirstMessageItem}
        hideAvatar={hideAvatar}
        requestMoveFocus={this.requestMoveFocus}
        scrollElementIntoView={this.scrollElementIntoView}
        isFirstMessageItem={isFirstMessageItem}
        isLastMessageItem={isLastMessageItem}
        previousIsUnnamedRequest={previousIsUnnamedRequest}
        locale={locale || 'en'}
        allowNewFeedback={allowNewFeedback}
        hideFeedback={false}
        languagePack={messageLanguagePack}
        intl={intl}
        useAITheme={aiEnabled}
        carbonTheme={carbonTheme}
        needsAnnouncement={flags?.needsAnnouncement}
        cannotDraw={Boolean(flags?.cannotDraw)}
      />
    );

    if (showBeforeWelcomeNodeElement) {
      return (
        <Fragment key={messageItemID}>
          <WriteableElement
            slotName={WriteableElementName.WELCOME_NODE_BEFORE_ELEMENT}
            id={`welcomeNodeBeforeElement${serviceManager.namespace.suffix}`}
          />
          {message}
        </Fragment>
      );
    }

    return <Fragment key={messageItemID}>{message}</Fragment>;
  }

  /**
   * Renders the agent banner that appears at the top of the messages list when connecting to an agent.
   */
  private renderHumanAgentBanner() {
    return (
      <HumanAgentBannerContainer
        bannerRef={this.agentBannerRef}
        onButtonClick={this.props.onEndHumanAgentChat}
      />
    );
  }

  /**
   * This is a callback called by a child message component to request that it move focus to a different message.
   */
  private requestMoveFocus = (
    moveFocusType: MoveFocusType,
    currentMessageIndex: number
  ) => {
    if (moveFocusType === MoveFocusType.INPUT) {
      this.props.requestInputFocus();
    } else {
      const { localMessageItems } = this;
      let index: number;
      switch (moveFocusType) {
        case MoveFocusType.LAST:
          index = localMessageItems.length - 1;
          break;
        case MoveFocusType.NEXT:
          index = currentMessageIndex + 1;
          // Stop at the last item instead of wrapping to the beginning
          if (index >= localMessageItems.length) {
            index = localMessageItems.length - 1;
          }
          break;
        case MoveFocusType.PREVIOUS:
          index = currentMessageIndex - 1;
          // Stop at the first item instead of wrapping to the end
          if (index < 0) {
            index = 0;
          }
          break;
        default:
          index = 0;
          break;
      }

      const messageItem = localMessageItems[index];
      const ref = this.messageRefs.get(messageItem?.ui_state.id);
      if (ref) {
        ref.requestHandleFocus();
      }
    }
  };

  /**
   * Renders an element that acts as a "handle" for the scroll panel. This is provided to allow the scroll panel to be
   * moved using the keyboard. When this element gets focus the keyboard can be used. Normally we would add
   * tabIndex=0 to the scroll panel itself but that has the unfortunate consequence of causing the scroll panel
   * to get focus when you click on it which we don't want. When this element gets focus it causes an extra class
   * name to be added to the scroll panel which displays a focus indicator on the scroll panel even though it
   * doesn't actually have focus. This element is not actually visible.
   *
   * In addition to providing the ability to scroll the panel, this acts as a button that will move focus to one of
   * the messages inside the scroll panel to provide additional navigation options.
   *
   * @param atTop Indicates if we're rendering the scroll handle at the top or bottom of the scroll panel.
   */
  private renderScrollHandle(atTop: boolean) {
    const { intl, languagePack, keyboardShortcutConfig } = this.props;

    let labelKey: keyof LanguagePack;
    let ariaLabel: string;

    if (IS_MOBILE) {
      ariaLabel =
        (atTop
          ? languagePack.messages_scrollHandle
          : languagePack.messages_scrollHandleEnd) ||
        languagePack.messages_scrollHandle;
    } else {
      if (keyboardShortcutConfig.isOn) {
        // Use messages with shortcut information
        labelKey = atTop
          ? 'messages_scrollHandleDetailed'
          : 'messages_scrollHandleEndDetailed';

        const shortcutText = formatShortcutForDisplay(keyboardShortcutConfig);

        // Format the message with the shortcut parameter
        ariaLabel = intl.formatMessage(
          { id: labelKey },
          { shortcut: shortcutText }
        );
      } else {
        // Use messages without shortcut information
        labelKey = atTop
          ? 'messages_scrollHandleDetailedNoShortcut'
          : 'messages_scrollHandleEndDetailedNoShortcut';

        ariaLabel = intl.formatMessage({ id: labelKey });
      }
    }

    const onClick = IS_MOBILE
      ? undefined
      : () =>
          this.requestMoveFocus(
            atTop ? MoveFocusType.FIRST : MoveFocusType.LAST,
            0
          );

    return (
      <MessagesScrollHandle
        buttonRef={atTop ? this.scrollHandleTopRef : this.scrollHandleBottomRef}
        ariaLabel={ariaLabel}
        onClick={onClick}
        onFocus={() => this.setState({ scrollHandleHasFocus: true })}
        onBlur={() => this.setState({ scrollHandleHasFocus: false })}
      />
    );
  }

  /**
   * Returns an array of React elements created by this.renderMessage starting from a given index and until the end of
   * the array OR optionally until we hit a new welcome node.
   *
   * @param messageIDForInput The ID of the last message response that can receive input.
   */
  renderMessages(messageIDForInput: string) {
    const { drawnItems, languagePack } = this.props;
    const renderMessageArray: ReactNode[] = [];
    const lastMessageID = drawnItems[drawnItems.length - 1]?.message.id;
    const metadataList = buildRenderableMessageMetadata(
      drawnItems,
      messageIDForInput
    );

    metadataList.forEach((metadata) => {
      if (metadata.isStandaloneSystemMessage) {
        const systemItem = metadata.localMessageItem.item as SystemMessageItem;
        renderMessageArray.push(
          <Fragment key={metadata.messageItemID}>
            <SystemMessage
              divider={
                systemItem.variant === 'divider' ||
                systemItem.variant === 'date' ||
                systemItem.variant === 'agent'
              }>
              {systemItem.title}
            </SystemMessage>
          </Fragment>
        );
        return;
      }
      renderMessageArray.push(
        this.renderMessage(
          metadata.localMessageItem,
          metadata.messageItem,
          metadata.fullMessage,
          metadata.messagesIndex,
          metadata.showBeforeWelcomeNodeElement,
          metadata.isMessageForInput,
          metadata.isFirstMessageItem,
          metadata.isLastMessageItem,
          lastMessageID,
          metadata.previousIsUnnamedRequest
        )
      );
      if (
        metadata.isLastMessageItem &&
        isRequest(metadata.fullMessage) &&
        metadata.fullMessage.history?.cancelled
      ) {
        // The resolve path announces a live stop, so the line adds no status region of its own.
        renderMessageArray.push(
          <Fragment key={`${metadata.fullMessage.id}:cancelled`}>
            <SystemMessage role="none">
              {languagePack.messages_requestCancelled}
            </SystemMessage>
          </Fragment>
        );
      }
    });

    return renderMessageArray;
  }

  render() {
    const {
      drawnItems,
      isMessageLoadingCounter,
      isMessageLoadingText,
      intl,
      assistantName,
      languagePack,
    } = this.props;
    const { isHumanAgentTyping } = humanAgentDisplayStateOf(
      this.props.humanAgent
    );
    const { scrollHandleHasFocus, scrollDown } = this.state;

    const messageIDForInput = getMessageIDForUserInput(
      this.localMessageItems,
      drawnMessagesByID(drawnItems)
    );

    const regularMessages = this.renderMessages(messageIDForInput);

    let isTypingMessage;
    if (isHumanAgentTyping) {
      isTypingMessage = intl.formatMessage({ id: 'messages_agentIsTyping' });
    } else if (isMessageLoadingCounter) {
      isTypingMessage = intl.formatMessage(
        { id: 'messages_assistantIsLoading' },
        {
          assistantName,
        }
      );
    }

    const isTypingVisible =
      Boolean(isMessageLoadingCounter) || isHumanAgentTyping;
    const typingIndicator = (
      <ProcessingWithText
        index={drawnItems.length}
        isTypingMessage={isTypingMessage}
        isVisible={isTypingVisible}
        statusMessage={
          isMessageLoadingCounter ? isMessageLoadingText : undefined
        }
        processingLabel={languagePack.messages_processingLabel}
      />
    );
    // Don't show scroll-down button when scroll handle has focus
    // (the handle's expansion can trigger false positive scroll detection)
    const scrollDownButton =
      scrollDown && !scrollHandleHasFocus ? (
        <MessagesScrollToBottomButton
          ariaLabel={languagePack.messages_scrollMoreButton}
          onClick={() =>
            this.scroll.doAutoScrollInternal({
              scrollToBottom: 0,
              preferAnimate: true,
            })
          }
          icon={
            <DownToBottom
              slot="icon"
              aria-label={languagePack.messages_scrollMoreButton}
            />
          }
        />
      ) : null;

    return (
      <MessagesView
        humanAgentBanner={this.renderHumanAgentBanner()}
        messagesContainerRef={this.messagesContainerWithScrollingRef}
        onScroll={() => {
          this.renderScrollDownNotification();
        }}
        topScrollHandle={this.renderScrollHandle(true)}
        regularMessages={regularMessages}
        typingIndicator={typingIndicator}
        bottomSpacerRef={this.bottomSpacerRef}
        scrollDownButton={scrollDownButton}
        bottomScrollHandle={this.renderScrollHandle(false)}
        scrollHandleHasFocus={scrollHandleHasFocus}
      />
    );
  }
}

// Module-level selector — only the slices/derived values MessagesComponent
// actually reads. With shallowEqual the whole config tree no longer pulls this
// component into every config-change re-render; each narrow field's
// reconciled reference / primitive value is compared instead.
const selectMessagesState = (
  state: AppState
): Omit<
  MessagesInjectedState,
  | 'languagePack'
  | 'messageLanguagePack'
  | 'itemFlags'
  | 'isMessageLoadingCounter'
  | 'isMessageLoadingText'
  | 'humanAgent'
  | 'publicMessagesByID'
> => ({
  disclaimersAccepted: state.view.persistedToBrowserStorage.disclaimersAccepted,
  isInputReadonly: selectInputIsReadonly(state),
  disclaimerIsOn: state.config.public.disclaimer?.isOn,
  persistFeedback: state.config.public.persistFeedback,
  hideAvatar: state.config.public.hideAvatar,
  // Reference-stable across config updates, which reconcile the derived values in the view
  // partition, so this survives shallowEqual.
  keyboardShortcutConfig:
    state.view.derivedConfig.keyboardShortcuts.messageFocusToggle,
  aiEnabled: state.view.derivedConfig.themeWithDefaults.aiEnabled,
});

// Selected separately (with its own shallowEqual) rather than folded into
// `selectMessagesState`: a nested fresh object inside that bag would fail its
// shallowEqual by reference on every commit. As its own narrow bag it changes
// only when one of these four strings changes.
const selectMessagesStrings = (
  state: AppState
): MessagesLanguagePackStrings => ({
  messages_scrollHandle: state.languagePack.messages_scrollHandle,
  messages_scrollHandleEnd: state.languagePack.messages_scrollHandleEnd,
  messages_processingLabel: state.languagePack.messages_processingLabel,
  messages_scrollMoreButton: state.languagePack.messages_scrollMoreButton,
  messages_requestCancelled: state.languagePack.messages_requestCancelled,
});

const selectPublicMessagesState = (state: PublicChatState) => ({
  publicMessagesByID: messagesByID(state.messages),
  isMessageLoadingCounter: state.isMessageLoadingCounter,
  isMessageLoadingText: state.isMessageLoadingText,
  humanAgent: state.humanAgent,
});

// Functional wrapper to supply the narrow state slice via hooks
const MessagesStateInjector = React.forwardRef<
  MessagesComponent,
  MessagesOwnProps
>((props, ref) => {
  const state = useSelector(selectMessagesState, shallowEqual);
  const languagePack = useSelector(selectMessagesStrings, shallowEqual);
  // Read once here for every row, so a row holds no store subscription.
  const messageLanguagePack = useSelector(
    selectMessageLanguagePackStrings,
    shallowEqual
  );
  const { publicStateService } = props.serviceManager;
  const selectItemFlags = useMemo(
    () => selectMessageItemFlagLookup(publicStateService),
    [publicStateService]
  );
  const itemFlags = useSelector(selectItemFlags, shallowEqual);
  const publicState = usePublicChatState(
    selectPublicMessagesState,
    shallowEqual
  );
  return (
    <MessagesComponent
      ref={ref}
      {...(props as MessagesOwnProps)}
      {...state}
      {...publicState}
      languagePack={languagePack}
      messageLanguagePack={messageLanguagePack}
      itemFlags={itemFlags}
    />
  );
});

export default withServiceManager(MessagesStateInjector);

export {
  MessagesComponent as MessagesComponentClass,
  messageItemFlagsOf,
  ScrollElementIntoViewFunction,
  selectMessageItemFlagLookup,
  selectMessagesState,
};
