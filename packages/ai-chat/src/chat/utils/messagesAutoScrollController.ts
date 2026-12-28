/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import throttle from 'lodash-es/throttle.js';
import prefix from '@carbon/ai-chat-components/es/globals/settings.js';

/**
 * Framework-agnostic scroll controller, connected to the view through {@link ScrollHost}.
 *
 * A new request stays near the viewport top while its response fills the space below.
 * The list's minimum height keeps that position reachable through transient layout changes,
 * including content that shrinks and regrows before ResizeObserver runs.
 *
 * The per-message observer reconciles actual sizes before paint. During streaming the spacer
 * only grows; afterward each resize trims it to the minimum needed for the current position.
 * A deliberate scroll-away releases the pin's minimum height and disables pin restoration.
 */

// ============================================================================
// Host adapter types
// ============================================================================

/**
 * A framework-neutral view of a single message row, as seen by the scroll engine.
 * The host computes the semantic flags; the controller only ever needs the element.
 */
export interface PortableMessage {
  /** Stable per-row id (the local message item's `ui_state.id`). */
  id: string;
  /**
   * The id of the full message this row belongs to. Unlike `id`, it survives a message's
   * items being rebuilt (e.g. when a stream finalizes).
   */
  messageId: string;
  /** The rendered root element for this row, or null if not yet mounted. */
  element: HTMLElement | null;
  /**
   * Whether this row qualifies as a pin target. The host computes this as
   * `isRequest(msg)` OR (`isResponse(msg)` AND its request's `history.silent`).
   */
  isPinnable: boolean;
  /** Whether this row is currently streaming (`streamingState && !streamingState.isDone`). */
  isStreaming: boolean;
  /** Whether this row's full message is a response. */
  isResponse: boolean;
}

/**
 * Options for controlling how the scrolling occurs. Mirrors the public
 * `AutoScrollOptions` shape but is defined locally to keep the controller
 * free of `@carbon/ai-chat` imports.
 */
export interface ScrollOptions {
  scrollToTop?: number;
  scrollToBottom?: number;
  preferAnimate?: boolean;
}

/**
 * The adapter the host (React `MessagesComponent` today, Lit `messages-shell`
 * later) implements so the controller can read/write the DOM without knowing
 * about the host framework.
 */
export interface ScrollHost {
  /** The scrollable container (`.cds-aichat--messages__wrapper`). */
  getScrollContainer(): HTMLElement | null;
  /** The bottom spacer element that is measured/grown to keep the pin reachable. */
  getSpacer(): HTMLElement | null;
  /** Apply the spacer's block size (host keeps CSP/root knowledge). */
  setSpacerHeight(px: number): void;
  /** Keep the scroll range reachable through transient content collapse. */
  setScrollHeightFloor(px: number): void;
  /** All message rows in document order; host computes the flags. */
  getMessages(): PortableMessage[];
  /** Full messages can exist before their replacement rows mount. */
  hasMessage(messageId: string): boolean;
  /** Notify the host that scroll geometry changed (repaint scroll-to-bottom button). */
  onScrollGeometryChanged(): void;
}

// ============================================================================
// Constants
// ============================================================================

const DEBUG_AUTO_SCROLL = false;
const STREAM_END_NEAR_PIN_THRESHOLD_PX = 60;
const SCROLL_DOWN_THRESHOLD_PX = 60;

/**
 * How far above the pin the user must scroll before we treat it as a deliberate
 * "scroll away" that disengages auto-scroll. Matches the streaming restore threshold.
 */
const USER_SCROLL_AWAY_THRESHOLD_PX = 50;

/**
 * Window resize handler throttle - recalculates layout when browser window is resized.
 * User-initiated window resizing doesn't need sub-frame precision.
 */
const WINDOW_RESIZE_THROTTLE_MS = 200;

/**
 * A hidden list that shows again has settled once its size holds still for this many frames. Rows
 * are laid out for a narrow chat at first, and again once the chat has measured its width, a frame
 * or two later. Frames rather than time, so a slow device gets as long as it needs.
 */
const REOPEN_SETTLED_FRAMES = 10;

/**
 * General auto-scroll operations throttle - triggered by message updates.
 * Balance between responsiveness and avoiding excessive scroll calculations.
 */
const AUTO_SCROLL_THROTTLE_MS = 150;

/**
 * When we auto-scroll to a message, we want to scroll a bit more than necessary because messages have a lot of
 * padding on the top that we want to cut off when scrolling. This is the extra amount we scroll by.
 * Note: A negative value will leave more of the previous message visible above the target message.
 * For example, -60 will show approximately 60px of the previous conversation above the new message.
 */
const AUTO_SCROLL_EXTRA = -60;

/**
 * The visible portion (in pixels) to show at the bottom of a tall message when auto-scrolling.
 * Ensures the response isn't completely hidden when the request message is very tall.
 */
const VISIBLE_BOTTOM_PORTION_PX = 100;

/**
 * The threshold ratio for determining if a message is "very tall".
 * A message is considered very tall if its height exceeds this ratio of the scroller height.
 */
const TALL_MESSAGE_THRESHOLD_RATIO = 0.25; // 1/4

// ============================================================================
// Small DOM helpers (copied from ai-chat `domUtils` to keep the import boundary
// clean — these are trivial and framework-agnostic).
// ============================================================================

/**
 * Sets the scroll position on the given scrollable element to the given top and left values.
 */
function doScrollElement(
  element: Element,
  scrollTop: number,
  scrollLeft: number,
  animate = false
): void {
  if (element) {
    if (animate && element.scroll) {
      element.scroll({
        top: scrollTop,
        left: scrollLeft,
        behavior: 'smooth',
      });
    } else {
      element.scrollTop = scrollTop;
      element.scrollLeft = scrollLeft;
    }
  }
}

/**
 * Returns the "scrollBottom" value for the given element. This is similar to "scrollTop" except that it represents
 * the distance the element has been scrolled from the bottom.
 */
function getScrollBottom(element: HTMLElement | null): number {
  if (element) {
    return element.scrollHeight - element.offsetHeight - element.scrollTop;
  }
  return 0;
}

// ============================================================================
// Types and Interfaces (engine-internal)
// ============================================================================

/**
 * Declarative decision output consumed by the controller's action executor.
 * Keeping this explicit makes branching behavior testable and easy to inspect.
 */
type AutoScrollAction =
  | {
      scrollTop: number;
      type: 'scroll_to_top';
    }
  | {
      preferAnimate: boolean;
      scrollTop: number;
      type: 'scroll_to_bottom';
    }
  | {
      type: 'reset_to_top';
    }
  | {
      message: PortableMessage;
      type: 'pin_message';
    }
  | {
      type: 'recalculate_spacer';
    }
  | {
      type: 'noop';
    };

interface ResolveAutoScrollActionParams {
  messages: PortableMessage[];
  options: ScrollOptions;
  pinnedMessageId: string | null;
  scrollElement: HTMLElement;
}

interface PinAndScrollResult {
  // Mirrors the spacer DOM write that was just performed.
  currentSpacerHeight: number;
  // Baseline used by streaming delta tracking.
  lastScrollHeight: number;
  // The message now considered "pinned".
  pinnedMessageId: string;
  scrollTop: number;
}

interface SpacerRecalculationResult {
  deficit: number;
  scrollTop: number;
}

interface MessageArrayChangeFlags {
  countChanged: boolean;
  itemsChanged: boolean;
}

interface StreamingTransition {
  enteredStreaming: boolean;
  exitedStreaming: boolean;
  isCurrentlyStreaming: boolean;
  wasStreaming: boolean;
}

type StreamEndAction = 're_pin_and_scroll' | 'recalculate_and_preserve_scroll';

interface PublicSpacerReconciliationAction {
  type: 'noop' | 'recalculate_spacer_preserve_scroll';
}

/**
 * State for the message resize observer instance.
 */
interface MessageResizeObserverState {
  /** The ResizeObserver instance. */
  observer: ResizeObserver;
  /** Tracks the last known size of each observed message element. */
  messageSizes: Map<Element, number>;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Iterates backwards through `messages` to find the last row that qualifies as a
 * scroll target (`isPinnable`). Returns the matching message, or null if none found.
 *
 * Index 0 is never considered a pin target, which avoids pinning to the very first
 * entry on initial render.
 */
function findLastPinnable(messages: PortableMessage[]): PortableMessage | null {
  let messageIndex = messages.length - 1;

  // Index 0 is not a pin target — this avoids pinning to the very first entry on
  // initial render.
  while (messageIndex >= 1) {
    const message = messages[messageIndex];

    if (message?.isPinnable) {
      return message;
    }
    messageIndex--;
  }

  return null;
}

/**
 * Calculates the base scroll position needed to place the target message at the top of the
 * visible scroll area. Adds `AUTO_SCROLL_EXTRA` padding to cut the message's top padding.
 */
function calculateBaseScrollTop(
  targetRect: DOMRect,
  scrollerRect: DOMRect,
  currentScrollTop: number
): number {
  const targetOffsetWithinScroller =
    targetRect.top - scrollerRect.top + currentScrollTop;
  return Math.max(
    0,
    Math.floor(targetOffsetWithinScroller + AUTO_SCROLL_EXTRA)
  );
}

/**
 * Adjusts the scroll position for very tall messages to ensure the response below remains
 * visible. If the target message exceeds 25% of the scroller height, we scroll past most of
 * it, leaving only `VISIBLE_BOTTOM_PORTION_PX` visible at the bottom.
 */
function adjustScrollTopForTallMessage(
  baseScrollTop: number,
  targetHeight: number,
  scrollerHeight: number
): number {
  const isVeryTall =
    targetHeight > scrollerHeight * TALL_MESSAGE_THRESHOLD_RATIO;

  if (!isVeryTall) {
    return baseScrollTop;
  }

  const tallAdjustment = Math.max(0, targetHeight - VISIBLE_BOTTOM_PORTION_PX);

  return baseScrollTop + tallAdjustment;
}

/**
 * Calculates how tall the spacer div at the bottom of the message list needs to be so that
 * the scroll container can actually reach `finalScrollTop`. Without extra space at the bottom,
 * the browser will cap `scrollTop` at `scrollHeight - clientHeight`.
 */
function calculateSpacerDeficit(
  spacerElem: HTMLElement,
  scrollElement: HTMLElement,
  scrollerRect: DOMRect,
  finalScrollTop: number
): number {
  const spacerRect = spacerElem.getBoundingClientRect();
  const spacerOffset =
    spacerRect.top - scrollerRect.top + scrollElement.scrollTop;
  const visibleBottom = finalScrollTop + scrollElement.clientHeight;

  return Math.max(0, Math.ceil(visibleBottom - spacerOffset));
}

/**
 * Keeps a restored place from going past the end of the messages, which can be shorter than before
 * the list hid. It never goes above the pin.
 */
function limitToContent(
  scrollTop: number,
  pinnedScrollTop: number,
  spacerElem: HTMLElement,
  scrollElement: HTMLElement
): number {
  const contentEnd =
    spacerElem.getBoundingClientRect().top -
    scrollElement.getBoundingClientRect().top +
    scrollElement.scrollTop;
  return Math.min(
    scrollTop,
    Math.max(
      pinnedScrollTop,
      Math.ceil(contentEnd) - scrollElement.clientHeight
    )
  );
}

/** True for a list in `display: none`, where every size measures as 0. */
function isNotDisplayed(scrollElement: HTMLElement): boolean {
  return scrollElement.clientHeight === 0 && scrollElement.scrollHeight === 0;
}

function hasActiveStreaming(messages: PortableMessage[]): boolean {
  return messages.some((message) => message.isStreaming);
}

function getMessageArrayChangeFlags({
  oldItems,
  newItems,
}: {
  oldItems: PortableMessage[];
  newItems: PortableMessage[];
}): MessageArrayChangeFlags {
  return {
    countChanged: newItems.length !== oldItems.length,
    itemsChanged: newItems !== oldItems,
  };
}

/**
 * True when every previously rendered message is gone — a restart or other full clear. A
 * replacement list (e.g. a welcome message added in the same frame) still counts, so this does
 * not depend on the host ever committing an empty list. Compares full-message ids, since row
 * ids can be regenerated for a message that is still present.
 */
function didClearAllMessages({
  oldItems,
  newItems,
}: {
  oldItems: PortableMessage[];
  newItems: PortableMessage[];
}): boolean {
  if (!oldItems.length) {
    return false;
  }
  const oldIds = new Set(oldItems.map((message) => message.messageId));
  return !newItems.some((message) => oldIds.has(message.messageId));
}

function getStreamingTransition({
  oldItems,
  newItems,
}: {
  oldItems: PortableMessage[];
  newItems: PortableMessage[];
}): StreamingTransition {
  const wasStreaming = hasActiveStreaming(oldItems);
  const isCurrentlyStreaming = hasActiveStreaming(newItems);
  return {
    enteredStreaming: !wasStreaming && isCurrentlyStreaming,
    exitedStreaming: wasStreaming && !isCurrentlyStreaming,
    isCurrentlyStreaming,
    wasStreaming,
  };
}

function getAnchoringRestoreTarget({
  currentScrollTop,
  snapshot,
}: {
  currentScrollTop: number;
  snapshot: number | null;
}): number | null {
  if (snapshot === null || currentScrollTop >= snapshot) {
    return null;
  }
  return snapshot;
}

function resolveStreamEndAction({
  nearPinThresholdPx,
  pinnedScrollTop,
  scrollTop,
  maxScrollTop,
}: {
  nearPinThresholdPx: number;
  pinnedScrollTop: number;
  scrollTop: number;
  maxScrollTop?: number;
}): StreamEndAction {
  // Content shrank and the browser capped scrollTop below the pin — this is
  // browser-initiated, not a user scroll, so we must still re-pin. Mirrors the
  // `wasBrowserCapped` exception in the streaming ResizeObserver guard.
  const wasBrowserCapped =
    maxScrollTop !== undefined &&
    scrollTop >= maxScrollTop - 2 &&
    scrollTop < pinnedScrollTop;

  // Symmetric distance check: a manual scroll in EITHER direction past the
  // threshold means the user moved away from the pin, so we preserve their
  // position instead of yanking them back. A one-directional check here would
  // miss upward scrolls and re-pin over the top of them.
  const scrolledAway =
    Math.abs(scrollTop - pinnedScrollTop) > nearPinThresholdPx;

  if (!scrolledAway || wasBrowserCapped) {
    return 're_pin_and_scroll';
  }
  return 'recalculate_and_preserve_scroll';
}

/**
 * Decides whether a scroll position represents a DELIBERATE user scroll away from the pin, as
 * opposed to a browser-initiated cap (content shrank, so the browser lowered scrollTop to the
 * max reachable value). Both lower scrollTop below the pin, but a cap parks the user exactly at
 * `maxScrollTop` with no room below, whereas a deliberate scroll-up leaves room to scroll
 * further down. Evaluated from a settled `scroll` event, this latches user intent so that a
 * later mid-animation `maxScrollTop` dip (a reasoning step collapsing) cannot be misread as the
 * user moving.
 *
 * @returns `true` to disengage auto-scroll (user parked above the pin with room below),
 * `false` to (re)engage (user is at/below the pin, i.e. following), or `null` when the position
 * is ambiguous (e.g. pinned to the bottom by a cap) and the caller should leave the flag as-is.
 */
function resolveUserScrollAway({
  scrollTop,
  pinnedScrollTop,
  maxScrollTop,
  thresholdPx,
}: {
  scrollTop: number;
  pinnedScrollTop: number;
  maxScrollTop: number;
  thresholdPx: number;
}): boolean | null {
  const abovePin = scrollTop < pinnedScrollTop - thresholdPx;
  const roomBelow = scrollTop < maxScrollTop - thresholdPx;
  if (abovePin && roomBelow) {
    return true;
  }
  if (scrollTop >= pinnedScrollTop - thresholdPx) {
    return false;
  }
  return null;
}

function hasMessagesOutOfView({
  clientHeight,
  domSpacerHeight,
  scrollHeight,
  scrollTop,
  thresholdPx,
}: {
  clientHeight: number;
  domSpacerHeight: number;
  scrollHeight: number;
  scrollTop: number;
  thresholdPx: number;
}): boolean {
  const effectiveScrollHeight = scrollHeight - domSpacerHeight;
  const remainingPixelsToScroll =
    effectiveScrollHeight - scrollTop - clientHeight;
  return remainingPixelsToScroll > thresholdPx;
}

function resolvePublicSpacerReconciliationAction({
  pinnedMessageId,
}: {
  pinnedMessageId: string | null;
}): PublicSpacerReconciliationAction {
  if (!pinnedMessageId) {
    return { type: 'noop' };
  }
  return { type: 'recalculate_spacer_preserve_scroll' };
}

/**
 * Chooses the next auto-scroll action with strict precedence:
 * 1) explicit API override (`scrollToTop`, `scrollToBottom`)
 * 2) empty-list reset
 * 3) pin a newly qualifying message
 * 4) recalculate spacer for the existing pin
 * 5) no-op
 *
 * This function only decides; it does not mutate scroll/spacer state.
 */
function resolveAutoScrollAction({
  messages,
  options,
  pinnedMessageId,
  scrollElement,
}: ResolveAutoScrollActionParams): AutoScrollAction {
  const { scrollToBottom, scrollToTop } = options;

  if (scrollToTop !== undefined) {
    return { type: 'scroll_to_top', scrollTop: scrollToTop };
  }

  if (scrollToBottom !== undefined) {
    return {
      type: 'scroll_to_bottom',
      scrollTop:
        scrollElement.scrollHeight -
        scrollElement.offsetHeight -
        scrollToBottom,
      preferAnimate: options.preferAnimate ?? false,
    };
  }

  if (!messages.length) {
    // Without messages, clear stale browser-restored positions.
    return { type: 'reset_to_top' };
  }

  const candidate = findLastPinnable(messages);

  // `candidate.element` may be null when the row hasn't mounted yet — a missing
  // element means there is nothing to pin.
  if (candidate?.element && candidate.id !== pinnedMessageId) {
    return { type: 'pin_message', message: candidate };
  }

  if (pinnedMessageId) {
    // Keep the current pin stable when layout changes but target has not changed.
    return { type: 'recalculate_spacer' };
  }

  // Nothing to pin and no pinned target to maintain.
  return { type: 'noop' };
}

function calculatePinnedScrollTop(
  targetElement: HTMLElement,
  scrollElement: HTMLElement
): number {
  const targetRect = targetElement.getBoundingClientRect();
  const scrollerRect = scrollElement.getBoundingClientRect();
  const baseScrollTop = calculateBaseScrollTop(
    targetRect,
    scrollerRect,
    scrollElement.scrollTop
  );
  return adjustScrollTopForTallMessage(
    baseScrollTop,
    targetRect.height,
    scrollerRect.height
  );
}

function pinMessageAndScroll({
  message,
  scrollElement,
  spacerElem,
  setSpacerHeight,
}: {
  message: PortableMessage;
  scrollElement: HTMLElement;
  spacerElem: HTMLElement | null;
  setSpacerHeight: (px: number) => void;
}): PinAndScrollResult | null {
  const targetElem = message?.element;
  if (!spacerElem || !targetElem) {
    return null;
  }

  const scrollTop = calculatePinnedScrollTop(targetElem, scrollElement);
  const scrollerRect = scrollElement.getBoundingClientRect();

  const deficit = calculateSpacerDeficit(
    spacerElem,
    scrollElement,
    scrollerRect,
    scrollTop
  );

  // Spacer must be written before setting scrollTop so the target position is reachable.
  setSpacerHeight(deficit);
  scrollElement.scrollTop = scrollTop;

  return {
    currentSpacerHeight: deficit,
    lastScrollHeight: scrollElement.scrollHeight,
    pinnedMessageId: message.id,
    scrollTop,
  };
}

function recalculatePinnedMessageSpacer({
  pinnedElement,
  scrollElement,
  spacerElem,
  setSpacerHeight,
}: {
  pinnedElement: HTMLElement | null;
  scrollElement: HTMLElement;
  spacerElem: HTMLElement | null;
  setSpacerHeight: (px: number) => void;
}): SpacerRecalculationResult | null {
  const targetElem = pinnedElement;
  if (!spacerElem || !targetElem) {
    return null;
  }

  // SIMPLIFIED APPROACH: During resize events (e.g., reasoning steps closing), we don't
  // need to recalculate where the message SHOULD be - we just need to preserve the
  // CURRENT scroll position. The complex calculations (adjustScrollTopForTallMessage, etc.)
  // are only needed during initial pinning. Here, we just ensure the spacer is large
  // enough to keep the current scrollTop reachable.

  // Batch DOM reads
  const currentScrollTop = scrollElement.scrollTop;
  const clientHeight = scrollElement.clientHeight;
  const spacerRect = spacerElem.getBoundingClientRect();
  const scrollerRect = scrollElement.getBoundingClientRect();

  // Calculate minimum spacer needed to maintain current scroll position.
  // The spacer must ensure that (scrollTop + clientHeight) is reachable.
  const spacerOffset = spacerRect.top - scrollerRect.top + currentScrollTop;
  const visibleBottom = currentScrollTop + clientHeight;
  const deficit = Math.max(0, Math.ceil(visibleBottom - spacerOffset));

  // Write spacer (no need to set scrollTop - we're preserving it)
  setSpacerHeight(deficit);

  return { deficit, scrollTop: currentScrollTop };
}

/**
 * ============================================================================
 * Message Resize Observer Utilities
 * ============================================================================
 *
 * Utilities for observing message element size changes to detect async content
 * loading (images, audio, video, user-defined content, streaming text) and reconcile
 * the scroll spacer against the new height.
 */

function createMessageResizeObserver(config: {
  onResize: () => void;
  hasPinnedMessage: () => boolean;
}): MessageResizeObserverState {
  const messageSizes = new Map<Element, number>();
  const observer = new ResizeObserver((entries: ResizeObserverEntry[]) => {
    let changed = false;
    entries.forEach((entry) => {
      if (!messageSizes.has(entry.target)) {
        return;
      }
      const { blockSize } = entry.borderBoxSize[0];
      changed ||= messageSizes.get(entry.target) !== blockSize;
      messageSizes.set(entry.target, blockSize);
    });
    if (changed && config.hasPinnedMessage()) {
      // ResizeObserver runs before paint. Deferring this write exposes a frame with a capped scrollTop.
      // Only message rows are observed; changing their sibling spacer does not resize them.
      config.onResize();
    }
  });
  return { observer, messageSizes };
}

/**
 * Updates which message elements are being observed.
 * Call this when messages are added, removed, or the message array changes.
 */
function updateObservedMessages(
  state: MessageResizeObserverState,
  messageElements: HTMLElement[]
): void {
  const { observer, messageSizes } = state;

  const currentElements = new Set<Element>(messageElements);
  messageSizes.forEach((_size, element) => {
    if (!currentElements.has(element)) {
      observer.unobserve(element);
      messageSizes.delete(element);
    }
  });
  currentElements.forEach((element) => {
    if (!messageSizes.has(element)) {
      messageSizes.set(element, NaN);
      observer.observe(element, { box: 'border-box' });
    }
  });
}

/**
 * Cleans up the ResizeObserver and all associated state.
 */
function cleanupMessageResizeObserver(state: MessageResizeObserverState): void {
  const { observer, messageSizes } = state;

  // Disconnect observer
  observer.disconnect();

  // Clear size tracking
  messageSizes.clear();
}

/**
 * Checks if any new non-streaming response messages are in the message list.
 *
 * This is used to determine if we need to schedule a deferred spacer recalculation,
 * as non-streaming responses may not have their full content rendered when the initial
 * pin calculation occurs, resulting in an oversized spacer.
 */
function hasNewNonStreamingResponse(messages: PortableMessage[]): boolean {
  return messages.some((message) => {
    // Skip streaming items - they handle their own spacer updates
    if (message.isStreaming) {
      return false;
    }

    // Check if this is a response message
    return message.isResponse;
  });
}

/**
 * Calculates the scroll position to restore after Safari's scroll anchoring behavior.
 *
 * Safari can automatically adjust scrollTop during DOM updates (scroll anchoring).
 * This function determines if we need to restore the user's intended scroll position
 * by comparing the current scrollTop with the pre-update snapshot.
 */
function applySafariScrollAnchoringRestore(
  currentScrollTop: number,
  snapshot: number | null
): number | null {
  return getAnchoringRestoreTarget({
    currentScrollTop,
    snapshot,
  });
}

function debugAutoScroll(message: string): void {
  if (DEBUG_AUTO_SCROLL) {
    console.log(message);
  }
}

// ============================================================================
// The controller
// ============================================================================

export class MessagesScrollController {
  private host: ScrollHost;

  /**
   * The observer used to monitor for changes in the scroll panel size.
   */
  private scrollPanelObserver: ResizeObserver | null = null;

  /**
   * State for the message resize observer that detects async content loading.
   */
  private messageResizeObserverState: MessageResizeObserverState | null = null;

  /**
   * The pin from before the chat was hidden, and how far the list was from it, once the list is
   * laid out again. `isUnknown` marks a place not to restore: the list lost its height before it
   * was hidden, or the host scrolled it since. `restored` is set once the list is back at its
   * place, while its rows can still change size. Null once the list has settled.
   */
  private placeBeforeHide: {
    ownerId: string | null;
    pin: number;
    offset?: number;
    isUnknown?: boolean;
    restored?: { scrollTop: number };
  } | null = null;

  /** The next frame of `followUntilSettled`. */
  private settleFrame: number | null = null;

  /** Where the list was last scrolled to, not counting moves while it was hidden or restored. */
  private lastScrollTop = 0;

  /**
   * The pin as last measured. `pinnedScrollTop` keeps its older value while the user reads below
   * the pin, or when something above the rows grows, and is then too old to restore a place from.
   */
  private measuredPin = 0;

  /**
   * The id of the message most recently pinned to the top of the visible scroll area.
   * Updated when pinning/re-pinning chooses a different target.
   */
  private pinnedMessageId: string | null = null;

  private pinnedOwnerId: string | null = null;

  private readingScrollTop: number | null = null;

  private hasStreamedForPin = false;

  private scrollGeneration = 0;

  private disconnected = false;

  /**
   * The scrollTop value set at the moment of the last pin. Compared against the current
   * scrollTop at stream end to detect whether the user scrolled away from the pin during
   * streaming.
   */
  private pinnedScrollTop = 0;

  /**
   * The spacer height that is actually written to the DOM. Used by isScrolledAwayFromBottom
   * to prevent the scroll-to-bottom button from appearing for blank spacer space.
   */
  private domSpacerHeight = 0;

  /**
   * Whether the user has deliberately scrolled away (up) from the pin. While true, every
   * auto-scroll restore/re-pin path is suppressed so we never yank the user back down; it is
   * set/cleared by the `scroll` listener (`handleUserScroll`) and reset when a new message is
   * pinned. This is what makes manual scroll-up stop auto-scroll during content changes.
   */
  private userScrolledAwayFromPin = false;

  /**
   * The last message array observed by onHostUpdated, so we can compute change flags and
   * streaming transitions against the previous host state.
   */
  private previousMessages: PortableMessage[] = [];

  /**
   * Numbers each scroll request so older ones can be told apart from the newest.
   * A request saves the number it was given. If the counter has moved on by the time the
   * request runs, a newer request (or `disconnect()`) replaced it, so it must do nothing.
   */
  private scrollCounter = 0;

  constructor(host: ScrollHost) {
    this.host = host;
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  connect(): void {
    this.disconnected = false;
    this.scrollGeneration++;
    const scrollContainer = this.host.getScrollContainer();

    // Use requestAnimationFrame to avoid ResizeObserver loop errors
    this.scrollPanelObserver = new ResizeObserver(() => {
      // The rows may not change size with the container, so follow a hidden list here too, and
      // restore its place before paint.
      if (
        !this.isWaitingForHeight() &&
        this.placeBeforeHide &&
        this.host.getScrollContainer()?.clientHeight
      ) {
        this.handleMessageResize();
      }
      const generation = this.scrollGeneration;
      requestAnimationFrame(() => {
        if (this.isCurrentScrollWork(generation)) {
          this.onContainerResize();
        }
      });
    });
    if (scrollContainer) {
      this.scrollPanelObserver.observe(scrollContainer);
    }

    this.messageResizeObserverState = createMessageResizeObserver({
      onResize: this.handleMessageResize,
      hasPinnedMessage: () => this.pinnedMessageId !== null,
    });

    // Start observing current messages
    this.updateObservedMessages();

    // Track deliberate user scroll-away so auto-scroll can disengage. Passive: we only read
    // scroll geometry, never call preventDefault.
    scrollContainer?.addEventListener('scroll', this.handleUserScroll, {
      passive: true,
    });

    // Seed the previous-messages baseline so the first onHostUpdated compares
    // against the state present at connect time.
    this.previousMessages = this.host.getMessages();

    // A chat that starts hidden has no resize to note it from.
    this.isWaitingForHeight();
  }

  disconnect(): void {
    this.scrollCounter++;
    this.disconnected = true;
    if (this.settleFrame !== null) {
      cancelAnimationFrame(this.settleFrame);
      this.settleFrame = null;
    }
    this.placeBeforeHide = null;
    this.lastScrollTop = 0;
    this.measuredPin = 0;
    this.scrollGeneration++;
    this.readingScrollTop = null;
    this.pinnedOwnerId = null;
    this.pinnedMessageId = null;
    this.hasStreamedForPin = false;
    this.host.setScrollHeightFloor(0);
    if (this.host.getSpacer()) {
      this.host.setSpacerHeight(0);
    }
    // Remove the listeners and observers set up in connect().
    if (this.scrollPanelObserver) {
      this.scrollPanelObserver.disconnect();
      this.scrollPanelObserver = null;
    }
    if (this.messageResizeObserverState) {
      cleanupMessageResizeObserver(this.messageResizeObserverState);
      this.messageResizeObserverState = null;
    }
    const scrollContainer = this.host.getScrollContainer();
    scrollContainer?.removeEventListener('scroll', this.handleUserScroll);
    this.doAutoScrollThrottled.cancel();
    this.onContainerResizeThrottled.cancel();
  }

  /**
   * Runs the scroll-maintenance branch for a host update (message add/remove or streaming chunk).
   *
   * @param preCommitScrollTop - The scrollTop captured before the host commit
   * (React `getSnapshotBeforeUpdate`), used for Safari scroll-anchoring restore.
   */
  onHostUpdated(preCommitScrollTop: number | null): void {
    if (this.disconnected) {
      return;
    }
    const newItems = this.host.getMessages();
    const oldItems = this.previousMessages;

    // countChanged means a new message, itemsChanged means an actual message item changed (streaming, likely)
    const { countChanged, itemsChanged } = getMessageArrayChangeFlags({
      oldItems,
      newItems,
    });

    // No structural or reference change means no scroll maintenance needed.
    if (!countChanged && !itemsChanged) {
      return;
    }

    this.updateReadingTargetForHost(oldItems, newItems, preCommitScrollTop);
    // Keep row order while the owner awaits replacement rows; earlier requests may mount first.
    if (
      !this.hasRetainedOwner() ||
      newItems.some((item) => item.messageId === this.pinnedOwnerId)
    ) {
      this.previousMessages = newItems;
    }

    // A cleared conversation must drop the old pin before anything below reads it; otherwise the
    // stale pin keeps its spacer and scroll position under the new messages.
    if (
      didClearAllMessages({ oldItems, newItems }) &&
      !this.hasRetainedOwner()
    ) {
      this.resetForClearedConversation();
    }

    this.host.onScrollGeometryChanged();

    // Update observed messages when the message array changes
    if (itemsChanged) {
      this.updateObservedMessages();
    }

    if (this.reconcileRetainedPosition()) {
      return;
    }

    if (countChanged) {
      this.handleCountChanged();
      return;
    }

    // Array reference changed but count is the same. In this codebase, that means
    // in-place evolution (typically streaming chunks or item-level state updates).
    // Only perform spacer maintenance if we have a pinned message.
    if (!this.pinnedMessageId) {
      return;
    }

    const { isCurrentlyStreaming, wasStreaming } = getStreamingTransition({
      oldItems,
      newItems,
    });

    if (isCurrentlyStreaming) {
      this.handleStreamingUpdate(preCommitScrollTop);
    } else if (wasStreaming) {
      this.handleStreamEndUpdate(preCommitScrollTop);
    }
  }

  /**
   * Runs internal auto-scroll to ensure proper scrolling behavior when the container resizes.
   * (Was the scroll work inside `MessagesComponent.onResize`.)
   */
  onContainerResize = (): void => {
    this.onContainerResizeThrottled(++this.scrollCounter);
  };

  private onContainerResizeThrottled = throttle(
    (counter: number) => {
      if (
        counter !== this.scrollCounter ||
        this.disconnected ||
        this.isWaitingForHeight()
      ) {
        return;
      }
      // Resize can invalidate both "scroll down" visibility and pin geometry.
      this.updateScrollHeightFloor();
      this.host.onScrollGeometryChanged();
      this.doAutoScrollInternal();
    },
    WINDOW_RESIZE_THROTTLE_MS,
    { leading: true, trailing: true }
  );

  // --------------------------------------------------------------------------
  // Observed-message maintenance
  // --------------------------------------------------------------------------

  /**
   * Updates which message elements are being observed by the messageResizeObserver.
   * Called when messages are added, removed, or the message array changes.
   *
   * Observes ALL messages including streaming ones. ResizeObserver handles
   * both streaming content growth and animated size changes (like reasoning steps
   * collapsing) smoothly without manual timing intervention.
   */
  private updateObservedMessages(): void {
    if (!this.messageResizeObserverState) {
      return;
    }

    // Get all current message elements (including streaming messages)
    const messageElements: HTMLElement[] = [];
    this.host.getMessages().forEach((message) => {
      const element = message.element;
      if (element) {
        messageElements.push(element);
      }
    });

    // Update observations using utility function
    updateObservedMessages(this.messageResizeObserverState, messageElements);
  }

  // --------------------------------------------------------------------------
  // Pin / spacer execution
  // --------------------------------------------------------------------------

  /**
   * Clears pin state and the spacer, then returns to the top. Only for a full clear — removing
   * some messages keeps the user's scroll position.
   */
  private resetForClearedConversation(): void {
    this.scrollGeneration++;
    this.readingScrollTop = null;
    this.pinnedOwnerId = null;
    this.hasStreamedForPin = false;
    this.pinnedMessageId = null;
    this.pinnedScrollTop = 0;
    this.userScrolledAwayFromPin = false;
    this.domSpacerHeight = 0;
    this.previousMessages = [];
    this.doAutoScrollThrottled.cancel();
    this.host.setScrollHeightFloor(0);
    if (this.host.getSpacer()) {
      this.host.setSpacerHeight(0);
    }
    const scrollElement = this.host.getScrollContainer();
    if (scrollElement) {
      scrollElement.scrollTop = 0;
    }
    this.lastScrollTop = 0;
    this.measuredPin = 0;
    this.placeBeforeHide = null;
    this.isWaitingForHeight();
  }

  private getPinnedElement(): HTMLElement | null {
    if (!this.pinnedMessageId) {
      return null;
    }
    return (
      this.host
        .getMessages()
        .find((message) => message.id === this.pinnedMessageId)?.element ?? null
    );
  }

  /**
   * Pin a message to the top of the visible scroll area and scroll to it instantly.
   * Runs synchronously inside a requestAnimationFrame — must only be called from within one.
   */
  private executePinAndScroll(
    message: PortableMessage,
    scrollElement: HTMLElement
  ): void {
    // The chat can hide before its observers run. Note the old pin before a hidden row replaces it.
    this.isWaitingForHeight();
    const result = pinMessageAndScroll({
      message,
      scrollElement,
      spacerElem: this.host.getSpacer(),
      setSpacerHeight: (px) => this.host.setSpacerHeight(px),
    });
    if (!result) {
      return;
    }

    if (message.messageId !== this.pinnedOwnerId) {
      this.hasStreamedForPin = hasActiveStreaming(this.host.getMessages());
    }

    // Keep controller-level tracking aligned with the DOM writes performed above.
    this.domSpacerHeight = result.currentSpacerHeight;
    this.pinnedMessageId = result.pinnedMessageId;
    this.pinnedOwnerId = message.messageId ?? this.pinnedOwnerId;
    this.readingScrollTop = null;
    this.measuredPin = result.scrollTop;
    this.pinnedScrollTop = result.scrollTop;

    // Establishing a pin re-engages auto-scroll: a newly pinned message resets any prior
    // scroll-away. (The re-pin restore paths are gated on this flag, so they only reach here
    // when it is already false — this reset matters for pinning a genuinely new message.)
    this.userScrolledAwayFromPin = false;
    this.updateScrollHeightFloor();

    debugAutoScroll(
      `[autoScroll] Pinned message, scrollTop=${result.scrollTop}, spacer=${result.currentSpacerHeight}px`
    );
  }

  /**
   * Waits for nested markdown component to finish rendering before measuring
   * the message for pinning and scrolling.
   */
  private async waitForMessageComponentLayout(
    message: PortableMessage
  ): Promise<void> {
    const targetElem = message?.element;
    if (!targetElem) {
      return;
    }

    const markdownElement = targetElem.querySelector(`${prefix}-markdown`) as
      (Element & { updateComplete?: Promise<unknown> }) | null;

    if (!markdownElement) {
      return;
    }

    await markdownElement.updateComplete?.catch((): undefined => undefined);

    await new Promise<void>((resolve): void => {
      requestAnimationFrame(() => resolve());
    });
  }

  /**
   * Recalculate the spacer height for the currently pinned message without touching scrollTop.
   * Used when content below the pin changes (resize, non-streaming response, streaming done).
   * Runs synchronously inside a requestAnimationFrame — must only be called from within one.
   */
  private executeRecalculateSpacer(scrollElement: HTMLElement): void {
    if (
      this.isWaitingForHeight() ||
      isNotDisplayed(scrollElement) ||
      this.reconcileReadingPosition()
    ) {
      return;
    }
    const result = recalculatePinnedMessageSpacer({
      pinnedElement: this.getPinnedElement(),
      scrollElement,
      spacerElem: this.host.getSpacer(),
      setSpacerHeight: (px) => this.host.setSpacerHeight(px),
    });
    if (result === null) {
      return;
    }
    this.domSpacerHeight = result.deficit;
  }

  /**
   * `scroll` listener that latches whether the user has deliberately scrolled away (up) from the
   * pin. Runs from a settled scroll position, so `resolveUserScrollAway` can distinguish a real
   * scroll-up (room below the current position) from a browser cap (parked at the bottom because
   * content shrank). Once latched, mid-animation geometry dips can't flip it, so the restore
   * paths stay disengaged until the user returns toward the pin or a new message is pinned.
   */
  private handleUserScroll = (): void => {
    const scrollElement = this.host.getScrollContainer();
    const pinnedElement = this.getPinnedElement();
    if (scrollElement?.clientHeight) {
      if (!this.placeBeforeHide || this.placeBeforeHide.restored) {
        this.lastScrollTop = scrollElement.scrollTop;
        if (pinnedElement) {
          this.measuredPin = calculatePinnedScrollTop(
            pinnedElement,
            scrollElement
          );
        }
      }
      this.dropPlaceOnScroll(scrollElement, pinnedElement);
    }
    if (
      !scrollElement ||
      this.isRestorePending() ||
      (!pinnedElement && !this.hasRetainedOwner())
    ) {
      return;
    }
    // Native anchoring can move scrollTop with a resized row above the pin.
    const measuredPin = pinnedElement
      ? calculatePinnedScrollTop(pinnedElement, scrollElement)
      : this.pinnedScrollTop;
    if (this.isReadingPositionCapped(scrollElement.scrollTop, scrollElement)) {
      return;
    }
    const nearPreviousPin =
      Math.abs(scrollElement.scrollTop - this.pinnedScrollTop) <=
      USER_SCROLL_AWAY_THRESHOLD_PX;
    if (
      measuredPin !== this.pinnedScrollTop &&
      (this.userScrolledAwayFromPin || nearPreviousPin)
    ) {
      return;
    }
    const decision = resolveUserScrollAway({
      scrollTop: scrollElement.scrollTop,
      pinnedScrollTop: measuredPin,
      maxScrollTop: scrollElement.scrollHeight - scrollElement.clientHeight,
      thresholdPx: USER_SCROLL_AWAY_THRESHOLD_PX,
    });
    if (decision !== null) {
      if (
        Math.abs(
          scrollElement.scrollTop -
            (this.readingScrollTop ?? this.pinnedScrollTop)
        ) > 2
      ) {
        this.scrollGeneration++;
      }
      this.userScrolledAwayFromPin = decision;
      this.captureReadingPosition(scrollElement.scrollTop);
      this.updateScrollHeightFloor();
    }
  };

  /**
   * The user or the app can scroll before the rows settle. That scroll wins over the restored
   * place. A resize is handled before its scroll event, when several moves by the browser can add
   * up, so `tolerance` says how far off counts as a scroll.
   */
  private dropPlaceOnScroll(
    scrollElement: HTMLElement,
    pinnedElement: HTMLElement | null,
    tolerance = 2
  ): void {
    const place = this.placeBeforeHide;
    if (!place?.restored || !pinnedElement) {
      return;
    }
    const previous = place.restored.scrollTop;
    // Scroll anchoring moves the list with a row that changes size, up to as far as the pin moves.
    const anchored =
      previous +
      calculatePinnedScrollTop(pinnedElement, scrollElement) -
      place.pin;
    // A container that grows makes the browser cap the scroll position.
    const maxScrollTop =
      scrollElement.scrollHeight - scrollElement.clientHeight;
    if (
      scrollElement.scrollTop <
        Math.min(previous, anchored, maxScrollTop) - tolerance ||
      scrollElement.scrollTop > Math.max(previous, anchored) + tolerance
    ) {
      this.placeBeforeHide = null;
    }
  }

  private captureReadingPosition(
    scrollTop: number,
    allowNewTarget = false
  ): void {
    if (!this.pinnedOwnerId) {
      this.readingScrollTop = null;
      return;
    }
    if (this.isRestorePending()) {
      return;
    }
    const scrollElement = this.host.getScrollContainer();
    if (
      scrollElement &&
      this.isReadingPositionCapped(scrollTop, scrollElement)
    ) {
      return;
    }
    if (
      (this.readingScrollTop !== null || allowNewTarget) &&
      scrollElement &&
      resolveUserScrollAway({
        scrollTop,
        pinnedScrollTop: this.pinnedScrollTop,
        maxScrollTop: scrollElement.scrollHeight - scrollElement.clientHeight,
        thresholdPx: USER_SCROLL_AWAY_THRESHOLD_PX,
      }) === true
    ) {
      this.scrollGeneration++;
      this.userScrolledAwayFromPin = true;
      this.readingScrollTop = null;
      this.updateScrollHeightFloor();
      return;
    }
    if (
      allowNewTarget &&
      scrollElement &&
      scrollTop >= this.pinnedScrollTop - USER_SCROLL_AWAY_THRESHOLD_PX
    ) {
      this.userScrolledAwayFromPin = false;
    }
    if (this.userScrolledAwayFromPin) {
      this.readingScrollTop = null;
      return;
    }
    if (scrollTop <= this.pinnedScrollTop + 2) {
      this.readingScrollTop = null;
    } else if (
      this.readingScrollTop !== null ||
      allowNewTarget ||
      this.hasStreamedForPin ||
      hasActiveStreaming(this.previousMessages) ||
      hasActiveStreaming(this.host.getMessages())
    ) {
      this.readingScrollTop = scrollTop;
    }
    this.updateScrollHeightFloor();
  }

  private updateReadingTargetForHost(
    oldItems: PortableMessage[],
    newItems: PortableMessage[],
    snapshot: number | null
  ): void {
    const candidate = findLastPinnable(newItems);
    const candidateIndex = oldItems.findIndex(
      (item) => item.messageId === candidate?.messageId
    );
    const ownerIndex = oldItems.findIndex(
      (item) => item.messageId === this.pinnedOwnerId
    );
    const isEarlierCandidate =
      this.hasRetainedOwner() &&
      candidateIndex >= 0 &&
      (ownerIndex < 0 || candidateIndex < ownerIndex);
    if (
      candidate &&
      candidate.messageId !== this.pinnedOwnerId &&
      !isEarlierCandidate
    ) {
      if (findLastPinnable(oldItems)?.messageId !== candidate.messageId) {
        this.scrollGeneration++;
      }
      this.readingScrollTop = null;
      this.userScrolledAwayFromPin = false;
      return;
    }
    if (this.pinnedOwnerId && !this.host.hasMessage(this.pinnedOwnerId)) {
      this.scrollGeneration++;
      this.readingScrollTop = null;
      this.pinnedOwnerId = null;
      this.pinnedMessageId = null;
      this.hasStreamedForPin = false;
      this.host.setScrollHeightFloor(0);
      return;
    }
    this.hasStreamedForPin ||=
      hasActiveStreaming(oldItems) || hasActiveStreaming(newItems);
    if (
      snapshot !== null &&
      (this.readingScrollTop !== null || hasActiveStreaming(oldItems))
    ) {
      this.captureReadingPosition(snapshot, hasActiveStreaming(oldItems));
    }
  }

  private hasReadingOwner(): boolean {
    return (
      this.readingScrollTop !== null &&
      Boolean(this.pinnedOwnerId && this.host.hasMessage(this.pinnedOwnerId))
    );
  }

  private hasRetainedOwner(): boolean {
    return (
      this.hasReadingOwner() ||
      Boolean(
        this.userScrolledAwayFromPin &&
        this.pinnedOwnerId &&
        this.host.hasMessage(this.pinnedOwnerId)
      )
    );
  }

  private rebindPinnedOwnerRow(): void {
    const ownerRow = this.host
      .getMessages()
      .find(
        (message) =>
          message.messageId === this.pinnedOwnerId &&
          message.isPinnable &&
          message.element
      );
    if (ownerRow) {
      this.pinnedMessageId = ownerRow.id;
    }
  }

  private reconcileRetainedPosition(): boolean {
    if (this.reconcileReadingPosition()) {
      return true;
    }
    if (!this.userScrolledAwayFromPin || !this.hasRetainedOwner()) {
      return false;
    }
    this.rebindPinnedOwnerRow();
    const scrollElement = this.host.getScrollContainer();
    if (scrollElement) {
      this.executeRecalculateSpacer(scrollElement);
    }
    return true;
  }

  private isReadingPositionCapped(
    scrollTop: number,
    scrollElement: HTMLElement
  ): boolean {
    const maxScrollTop =
      scrollElement.scrollHeight - scrollElement.clientHeight;
    return (
      this.readingScrollTop !== null &&
      scrollTop < this.readingScrollTop - 2 &&
      maxScrollTop < this.readingScrollTop - 2 &&
      scrollTop >= maxScrollTop - 2
    );
  }

  private reconcileReadingPosition(): boolean {
    if (this.readingScrollTop === null || !this.pinnedOwnerId) {
      return false;
    }
    if (!this.host.hasMessage(this.pinnedOwnerId)) {
      this.readingScrollTop = null;
      this.pinnedOwnerId = null;
      this.pinnedMessageId = null;
      this.hasStreamedForPin = false;
      this.scrollGeneration++;
      this.host.setScrollHeightFloor(0);
      return false;
    }
    const scrollElement = this.host.getScrollContainer();
    const spacer = this.host.getSpacer();
    if (!scrollElement?.isConnected || !spacer) {
      return true;
    }
    this.rebindPinnedOwnerRow();
    this.updateScrollHeightFloor();
    const height = calculateSpacerDeficit(
      spacer,
      scrollElement,
      scrollElement.getBoundingClientRect(),
      this.readingScrollTop
    );
    if (height !== this.domSpacerHeight) {
      this.domSpacerHeight = height;
      this.host.setSpacerHeight(height);
    }
    if (scrollElement.scrollTop !== this.readingScrollTop) {
      scrollElement.scrollTop = this.readingScrollTop;
    }
    this.host.onScrollGeometryChanged();
    return true;
  }

  private isCurrentScrollWork(generation: number): boolean {
    return !this.disconnected && generation === this.scrollGeneration;
  }

  /**
   * Scrolls the list, which ends a restore. Until the scroll runs, the restore goes on, so the
   * browser's own moves aren't taken for a user scroll that cancels it.
   */
  private scrollList(...args: Parameters<typeof doScrollElement>): void {
    if (this.placeBeforeHide?.restored) {
      this.placeBeforeHide = null;
    }
    doScrollElement(...args);
  }

  private prepareExplicitScroll(): void {
    this.lastScrollTop = 0;
    if (this.placeBeforeHide && !this.placeBeforeHide.restored) {
      this.placeBeforeHide = {
        ownerId: this.pinnedOwnerId,
        pin: 0,
        isUnknown: true,
      };
    }
    this.scrollGeneration++;
    this.readingScrollTop = null;
    this.userScrolledAwayFromPin = true;
    this.host.setScrollHeightFloor(0);
  }

  private updateScrollHeightFloor(): void {
    const scrollElement = this.host.getScrollContainer();
    const minimumHeight =
      scrollElement && this.pinnedMessageId && !this.userScrolledAwayFromPin
        ? (this.readingScrollTop ?? this.pinnedScrollTop) +
          scrollElement.clientHeight
        : 0;
    // A forced layout can clamp scrollTop during a collapse that regrows before ResizeObserver runs.
    this.host.setScrollHeightFloor(minimumHeight);
  }

  /**
   * True while a list that was hidden is laid out again in a container with no height. A host can
   * show the chat one frame before it gives it a size, and measuring then would drop the spacer
   * and the pin. Notes the list's place on the way, to restore once there is a height.
   */
  private isWaitingForHeight(): boolean {
    const scrollElement = this.host.getScrollContainer();
    if (!scrollElement || scrollElement.clientHeight > 0) {
      return false;
    }
    // Hidden again before the rows settled: the place from before the first time still holds.
    delete this.placeBeforeHide?.restored;
    if (isNotDisplayed(scrollElement)) {
      if (!this.placeBeforeHide) {
        // A message can be pinned from here on, with a pin that measures as 0. Keep the last real one.
        this.placeBeforeHide = {
          ownerId: this.pinnedOwnerId,
          pin: this.measuredPin,
        };
        // A list that shows again before the next frame reports no resize to restore the place on.
        requestAnimationFrame(() => {
          if (
            this.placeBeforeHide &&
            !this.placeBeforeHide.restored &&
            this.host.getScrollContainer()?.clientHeight
          ) {
            this.handleMessageResize();
          }
        });
      }
      return false;
    }
    this.placeBeforeHide ??= {
      ownerId: this.pinnedOwnerId,
      pin: this.pinnedScrollTop,
      isUnknown: true,
    };
    if (this.placeBeforeHide.isUnknown) {
      return false;
    }
    this.placeBeforeHide.offset ??= this.measureOffset(
      scrollElement,
      this.placeBeforeHide.pin
    );
    return true;
  }

  /** True from the moment a hidden list is laid out again until it has settled at its place. */
  private isRestorePending(): boolean {
    return (
      this.isWaitingForHeight() || this.placeBeforeHide?.offset !== undefined
    );
  }

  /**
   * Keeps the restored place until the list's size holds still, then lets it go. Rows don't count:
   * a streaming reply keeps changing them, and a user who scrolled up shouldn't move with it.
   */
  private followUntilSettled(): void {
    let previous = '';
    let unchangedFrames = 0;
    const checkFrame = () => {
      this.settleFrame = null;
      if (!this.placeBeforeHide?.restored) {
        return;
      }
      const scrollElement = this.host.getScrollContainer();
      const current = [
        scrollElement?.clientWidth,
        scrollElement?.clientHeight,
      ].join(' ');
      unchangedFrames = current === previous ? unchangedFrames + 1 : 0;
      previous = current;
      if (unchangedFrames >= REOPEN_SETTLED_FRAMES) {
        this.placeBeforeHide = null;
        return;
      }
      this.settleFrame = requestAnimationFrame(checkFrame);
    };
    this.settleFrame = requestAnimationFrame(checkFrame);
  }

  /**
   * How far the list was from its pin. The rows can be shorter when the list shows again, and the
   * browser then caps the scroll position, so the place noted before that counts.
   */
  private measureOffset(scrollElement: HTMLElement, pin: number): number {
    return Math.max(this.lastScrollTop, scrollElement.scrollTop) - pin;
  }

  /**
   * How far from the pin to put a list that was hidden, or undefined when there is no place to
   * restore. A request sent since then goes to its own pin.
   */
  private getRestoreOffset(scrollElement: HTMLElement): number | undefined {
    const place = this.placeBeforeHide;
    if (!place) {
      return undefined;
    }
    if (place.ownerId !== this.pinnedOwnerId) {
      return 0;
    }
    if (place.isUnknown) {
      return undefined;
    }
    place.offset ??= this.measureOffset(scrollElement, place.pin);
    return place.offset;
  }

  private handleMessageResize = (): void => {
    const scrollElement = this.host.getScrollContainer();
    if (
      this.disconnected ||
      this.isWaitingForHeight() ||
      !scrollElement ||
      isNotDisplayed(scrollElement)
    ) {
      return;
    }
    // Below the pin, scroll anchoring can also follow the reply's own changes, by any amount, so
    // only a scroll event drops the place there.
    if (
      scrollElement.clientHeight &&
      this.placeBeforeHide?.restored &&
      (this.placeBeforeHide.offset ?? 0) <= 0
    ) {
      this.dropPlaceOnScroll(
        scrollElement,
        this.getPinnedElement(),
        USER_SCROLL_AWAY_THRESHOLD_PX
      );
    }
    const pinOffset = scrollElement.clientHeight
      ? this.getRestoreOffset(scrollElement)
      : undefined;
    if (scrollElement.clientHeight) {
      this.placeBeforeHide = null;
    }
    const isReading = this.reconcileReadingPosition();
    const pinnedElement = this.getPinnedElement();
    if (pinnedElement && scrollElement.clientHeight) {
      this.measuredPin = calculatePinnedScrollTop(pinnedElement, scrollElement);
    }
    if (isReading) {
      return;
    }
    const spacerElem = this.host.getSpacer();
    if (!spacerElem || !pinnedElement) {
      return;
    }

    const previousPinnedScrollTop = this.pinnedScrollTop;
    this.pinnedScrollTop = scrollElement.clientHeight
      ? this.measuredPin
      : calculatePinnedScrollTop(pinnedElement, scrollElement);
    const maxScrollTop =
      scrollElement.scrollHeight - scrollElement.clientHeight;
    const wasBrowserCapped =
      scrollElement.scrollTop >= maxScrollTop - 2 &&
      scrollElement.scrollTop < this.pinnedScrollTop;
    const nearPin =
      Math.min(
        Math.abs(scrollElement.scrollTop - previousPinnedScrollTop),
        Math.abs(scrollElement.scrollTop - this.pinnedScrollTop)
      ) <= USER_SCROLL_AWAY_THRESHOLD_PX;
    const restorePin =
      pinOffset !== undefined ||
      (!this.userScrolledAwayFromPin && (nearPin || wasBrowserCapped));
    const targetScrollTop = restorePin
      ? limitToContent(
          this.pinnedScrollTop + (pinOffset ?? 0),
          this.pinnedScrollTop,
          spacerElem,
          scrollElement
        )
      : scrollElement.scrollTop;
    // scrollHeight floors at clientHeight, so only the spacer offset measures a deep shrink correctly.
    const minimumHeight = calculateSpacerDeficit(
      spacerElem,
      scrollElement,
      scrollElement.getBoundingClientRect(),
      targetScrollTop
    );
    const height = hasActiveStreaming(this.host.getMessages())
      ? Math.max(this.domSpacerHeight, minimumHeight)
      : minimumHeight;
    this.updateScrollHeightFloor();
    if (height !== this.domSpacerHeight) {
      this.domSpacerHeight = height;
      this.host.setSpacerHeight(height);
    }
    if (restorePin) {
      scrollElement.scrollTop = targetScrollTop;
    }
    if (pinOffset !== undefined) {
      // Rows can wrap differently or grow for a few frames, and scroll anchoring then moves the
      // list. Keep the place, so each change puts the list back at the same distance from the pin.
      this.placeBeforeHide = {
        ownerId: this.pinnedOwnerId,
        pin: this.pinnedScrollTop,
        offset: pinOffset,
        restored: { scrollTop: scrollElement.scrollTop },
      };
      if (this.settleFrame === null) {
        this.followUntilSettled();
      }
    }
    this.host.onScrollGeometryChanged();
  };

  private async executeResolvedAutoScrollAction(
    options: ScrollOptions,
    scrollElement: HTMLElement,
    counter: number,
    generation: number
  ): Promise<void> {
    const messages = this.host.getMessages();
    if (
      options.scrollToTop === undefined &&
      options.scrollToBottom === undefined &&
      this.reconcileRetainedPosition()
    ) {
      return;
    }
    const action = resolveAutoScrollAction({
      messages,
      options,
      pinnedMessageId: this.pinnedMessageId,
      scrollElement,
    });

    switch (action.type) {
      case 'scroll_to_top':
        this.scrollList(scrollElement, action.scrollTop, 0);
        return;
      case 'scroll_to_bottom': {
        // During streaming `scrollHeight` includes the blank spacer, so
        // `scrollHeight - offsetHeight` points into blank spacer territory.
        // Subtract domSpacerHeight to land at the bottom of real content.
        const isStreaming = messages.some((message) => message.isStreaming);
        const scrollTop = isStreaming
          ? Math.max(0, action.scrollTop - this.domSpacerHeight)
          : action.scrollTop;
        this.scrollList(
          scrollElement,
          scrollTop,
          0,
          action.preferAnimate && !isStreaming
        );
        return;
      }
      case 'reset_to_top':
        // No messages — scroll to top so the browser doesn't restore a stale position.
        scrollElement.scrollTop = 0;
        return;
      case 'pin_message':
        await this.waitForMessageComponentLayout(action.message);
        // Stop if a newer request replaced this one while we waited, or if the target
        // message was removed in the meantime (for example, the chat was cleared).
        if (
          counter !== this.scrollCounter ||
          !this.isCurrentScrollWork(generation) ||
          !scrollElement.isConnected ||
          !this.host
            .getMessages()
            .some((message) => message.id === action.message.id)
        ) {
          return;
        }
        this.executePinAndScroll(action.message, scrollElement);
        return;
      case 'recalculate_spacer':
        this.executeRecalculateSpacer(scrollElement);
        return;
      default:
        return;
    }
  }

  private reconcileSpacerAfterPublicDoAutoScroll(
    scrollElement: HTMLElement
  ): void {
    const reconciliationAction = resolvePublicSpacerReconciliationAction({
      pinnedMessageId: this.pinnedMessageId,
    });
    if (reconciliationAction.type === 'noop') {
      return;
    }

    const savedScrollTop = scrollElement.scrollTop;
    this.executeRecalculateSpacer(scrollElement);
    if (scrollElement.scrollTop < savedScrollTop) {
      scrollElement.scrollTop = savedScrollTop;
    }
    this.host.onScrollGeometryChanged();
  }

  /**
   * Handles updates when the message count changes (messages added or removed).
   *
   * 1. Re-runs the auto-scroll policy to pin a new target or maintain the current pin
   * 2. Checks for new non-streaming responses that may need deferred spacer recalculation
   * 3. Schedules a throttled recalculation if needed
   */
  private handleCountChanged(): void {
    // Message list length changed (add/remove). Re-run auto-scroll policy so we either
    // pin a new target, maintain the current pin, or reset for empty state.
    this.doAutoScrollInternal();

    // For non-streaming MessageResponse items added via addMessage(), the initial pin
    // calculation may occur before response content is fully rendered, resulting in an
    // oversized spacer. Schedule a deferred recalculation to correct the spacer after
    // layout settles. Only do this for responses, as requests are the pinned targets
    // themselves and don't affect spacer calculation the same way.
    const hasNewResponse = hasNewNonStreamingResponse(this.host.getMessages());

    if (hasNewResponse) {
      // Use the same throttled approach as streaming to recalculate after content settles.
      // This is more reliable than trying to time rAF perfectly.
      this.doAutoScrollThrottled(this.scrollCounter);
    }
  }

  /**
   * Handles scroll position maintenance during active streaming.
   *
   * Safari's scroll anchoring can decrease scrollTop during streaming updates.
   * This method applies a fix to restore the user's intended scroll position.
   */
  private handleStreamingUpdate(snapshot: number | null): void {
    // Prevent Safari's scroll anchoring from decreasing scrollTop during streaming.
    const el = this.host.getScrollContainer();
    if (!el) {
      return;
    }

    const restoreTarget = applySafariScrollAnchoringRestore(
      el.scrollTop,
      snapshot
    );

    if (restoreTarget !== null) {
      el.scrollTop = restoreTarget;
    }
  }

  /**
   * Handles the transition when streaming completes.
   *
   * 1. Applies Safari scroll anchoring fix for the final stream commit
   * 2. Schedules a requestAnimationFrame to determine the final scroll action
   * 3. Either re-pins and scrolls to the message, or preserves the user's position
   */
  private handleStreamEndUpdate(snapshot: number | null): void {
    // Safari fires scroll anchoring during the final stream commit (same as mid-stream
    // commits). Apply the directional restore here too so the rAF's position check sees
    // the user's actual scrollTop, not the anchoring-adjusted one.
    const scrollElement = this.host.getScrollContainer();
    if (!scrollElement) {
      return;
    }

    const restoreTarget = applySafariScrollAnchoringRestore(
      scrollElement.scrollTop,
      snapshot
    );

    if (restoreTarget !== null) {
      scrollElement.scrollTop = restoreTarget;
    }

    // Schedule the stream-end scroll action
    this.executeStreamEndScrollAction(snapshot);
  }

  /**
   * Executes the final scroll action after streaming completes.
   *
   * This method runs in a requestAnimationFrame to ensure DOM/layout has settled.
   * It determines whether to re-pin and scroll to the message, or preserve the
   * user's scroll position if they scrolled away during streaming.
   */
  private executeStreamEndScrollAction(snapshot: number | null): void {
    const generation = this.scrollGeneration;
    requestAnimationFrame(() => {
      if (
        !this.isCurrentScrollWork(generation) ||
        this.reconcileReadingPosition()
      ) {
        return;
      }
      const scrollElement = this.host.getScrollContainer();
      const pinnedElement = this.getPinnedElement();
      if (
        !scrollElement?.isConnected ||
        !pinnedElement ||
        !this.pinnedOwnerId ||
        !this.host.hasMessage(this.pinnedOwnerId)
      ) {
        return;
      }

      // Use the pre-commit snapshot as the stream-end decision baseline. Safari can
      // adjust scrollTop during the final commit (not always in one direction), and
      // using post-commit scrollTop here can misclassify "near pin" vs "away from pin".
      const scrollTopForDecision = snapshot ?? scrollElement.scrollTop;

      // A deliberate scroll-away disengages the stream-end re-pin as well.
      const streamEndAction: StreamEndAction = this.userScrolledAwayFromPin
        ? 'recalculate_and_preserve_scroll'
        : resolveStreamEndAction({
            nearPinThresholdPx: STREAM_END_NEAR_PIN_THRESHOLD_PX,
            pinnedScrollTop: this.pinnedScrollTop,
            scrollTop: scrollTopForDecision,
            maxScrollTop:
              scrollElement.scrollHeight - scrollElement.clientHeight,
          });

      if (streamEndAction === 're_pin_and_scroll') {
        this.executePinAndScroll(
          {
            id: this.pinnedMessageId as string,
            messageId: this.pinnedOwnerId as string,
            element: pinnedElement,
          } as PortableMessage,
          scrollElement
        );
      } else {
        // Preserve the user's pre-commit position when they are away from pin.
        // Zero the spacer directly.
        const savedScrollTop = scrollTopForDecision;
        const spacerElem = this.host.getSpacer();
        if (spacerElem) {
          this.host.setSpacerHeight(0);
        }
        this.domSpacerHeight = 0;
        if (scrollElement.scrollTop < savedScrollTop) {
          scrollElement.scrollTop = savedScrollTop;
        }
      }
    });
  }

  private scheduleAutoScroll = (
    options: ScrollOptions = {},
    includePublicSpacerReconciliation = false
  ): void => {
    if (
      options.scrollToTop !== undefined ||
      options.scrollToBottom !== undefined
    ) {
      this.prepareExplicitScroll();
    }
    const counter = ++this.scrollCounter;
    const generation = this.scrollGeneration;
    requestAnimationFrame(() => {
      void (async () => {
        if (
          counter !== this.scrollCounter ||
          !this.isCurrentScrollWork(generation)
        ) {
          return;
        }
        // Execute after DOM/layout settles for the current frame so measurements
        // (scrollHeight, rects) match what the user can actually see.
        const scrollElement = this.host.getScrollContainer();
        if (!scrollElement?.isConnected) {
          return;
        }

        await this.executeResolvedAutoScrollAction(
          options,
          scrollElement,
          counter,
          generation
        );
        if (
          includePublicSpacerReconciliation &&
          counter === this.scrollCounter &&
          this.isCurrentScrollWork(generation)
        ) {
          this.reconcileSpacerAfterPublicDoAutoScroll(scrollElement);
        }
      })();
    });
  };

  /**
   * Internal auto-scroll path used by the host lifecycle and internal handlers
   * (e.g. the scroll-to-bottom button). Does not run the public spacer-reconciliation pass.
   */
  doAutoScrollInternal = (options: ScrollOptions = {}): void => {
    try {
      this.scheduleAutoScroll(options, false);
    } catch (error) {
      // Just ignore any errors. It's not the end of the world if scrolling doesn't work for any reason.

      console.error('An error occurred while attempting to scroll.', error);
    }
  };

  /**
   * Public auto-scroll entry point exposed through ChatInstance/AppShell.
   * In addition to normal auto-scroll resolution, this always runs a spacer
   * reconciliation pass so external callers get up-to-date pin/spacer geometry.
   */
  doAutoScroll = (options: ScrollOptions = {}): void => {
    try {
      this.scheduleAutoScroll(options, true);
    } catch (error) {
      // Just ignore any errors. It's not the end of the world if scrolling doesn't work for any reason.

      console.error('An error occurred while attempting to scroll.', error);
    }
  };

  /**
   * Throttled auto-scroll method for automatic scroll operations (e.g., message updates).
   * This is throttled to prevent excessive scrolling during rapid updates.
   */
  private doAutoScrollThrottled = throttle(
    (counter: number) => {
      if (counter === this.scrollCounter) {
        this.doAutoScrollInternal();
      }
    },
    AUTO_SCROLL_THROTTLE_MS,
    { leading: true, trailing: true }
  );

  /**
   * Returns the current scrollBottom value for the message scroll panel.
   */
  getContainerScrollBottom = (): number => {
    return getScrollBottom(this.host.getScrollContainer());
  };

  /**
   * Scrolls the given element into view so that it is fully visible. If the element is already visible, then no
   * scrolling will be done.
   *
   * @param element The element to scroll into view.
   * @param paddingTop An additional pixel value that will over scroll by this amount to give a little padding between
   * the element and the top of the scroll area.
   * @param paddingBottom An additional pixel value that will over scroll by this amount to give a little padding
   * between the element and the top of the scroll area.
   * @param animate Prefer animation
   */
  scrollElementIntoView = (
    element: HTMLElement,
    paddingTop = 8,
    paddingBottom = 8,
    animate = false
  ): void => {
    const scrollElement = this.host.getScrollContainer();

    if (!scrollElement) {
      return;
    }

    const scrollRect = scrollElement.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();

    // The distance the top and bottom of the element is from the top of the message list.
    const topDistanceFromTop =
      elementRect.top - scrollRect.top + scrollElement.scrollTop - paddingTop;
    const bottomDistanceFromTop =
      elementRect.bottom -
      scrollRect.top +
      scrollElement.scrollTop +
      paddingBottom;
    const elementHeight = element.offsetHeight + paddingTop + paddingBottom;

    if (
      topDistanceFromTop < scrollElement.scrollTop ||
      elementHeight > scrollElement.offsetHeight
    ) {
      // The top of the element is above the fold or the element doesn't fully fit. Scroll it so its top is at the top
      // of the scroll panel.
      this.prepareExplicitScroll();
      this.scrollList(scrollElement, topDistanceFromTop, 0);
    } else if (
      bottomDistanceFromTop >
      scrollElement.scrollTop + scrollElement.offsetHeight
    ) {
      // The bottom of the element is below the fold. Scroll it so its bottom is at the bottom of the scroll panel.
      this.prepareExplicitScroll();
      this.scrollList(
        scrollElement,
        bottomDistanceFromTop - scrollElement.offsetHeight,
        0,
        animate
      );
    }
  };

  /**
   * Scrolls to the message with the given id. The `element` for that id is measured directly.
   *
   * @param messageElement The element of the message to scroll to.
   * @param animate Whether or not the scroll should be animated. Defaults to false.
   */
  doScrollToMessageElement(
    messageElement: HTMLElement | null,
    animate = false
  ): void {
    try {
      if (messageElement) {
        const scrollElement = this.host.getScrollContainer();

        if (!scrollElement) {
          return;
        }

        // Scroll to the top of the message.
        const setScrollTop = messageElement.offsetTop;

        // Do the scrolling.
        this.prepareExplicitScroll();
        this.scrollList(scrollElement, setScrollTop, 0, animate);
      }
    } catch (error) {
      // Just ignore any errors. It's not the end of the world if scrolling doesn't work for any reason.

      console.error('An error occurred while attempting to scroll.', error);
    }
  }

  /**
   * Calculates if there are any messages at the bottom out of the scroll view of the container.
   * The result determines if the user should be told if they need to scroll down to view more
   * messages or not. (Was `checkMessagesOutOfView`.)
   */
  isScrolledAwayFromBottom(): boolean {
    const scrollElement = this.host.getScrollContainer();

    if (!scrollElement) {
      return false;
    }

    // Subtract the real DOM spacer height to get the effective scroll height.
    // This prevents the scroll-to-bottom button from appearing for blank spacer space.
    return hasMessagesOutOfView({
      clientHeight: scrollElement.clientHeight,
      domSpacerHeight: this.domSpacerHeight,
      scrollHeight: scrollElement.scrollHeight,
      scrollTop: scrollElement.scrollTop,
      thresholdPx: SCROLL_DOWN_THRESHOLD_PX,
    });
  }
}

// ============================================================================
// Exported pure helpers
// ----------------------------------------------------------------------------
// These are the controller's decision/math mechanics. The single
// `MessagesScrollController` class is the sole owner of scroll state; exporting
// these stateless helpers keeps them independently unit-testable (they are NOT a
// "second brain"). Signatures are adapted to the `PortableMessage`-based model.
// ============================================================================

export {
  applySafariScrollAnchoringRestore,
  didClearAllMessages,
  getAnchoringRestoreTarget,
  getMessageArrayChangeFlags,
  getStreamingTransition,
  hasMessagesOutOfView,
  hasNewNonStreamingResponse,
  pinMessageAndScroll,
  recalculatePinnedMessageSpacer,
  resolveAutoScrollAction,
  resolvePublicSpacerReconciliationAction,
  resolveStreamEndAction,
  resolveUserScrollAway,
  type AutoScrollAction,
  type MessageResizeObserverState,
};
