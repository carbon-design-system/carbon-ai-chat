/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The panel rules the native panel views compose from.
 *
 * Until the Lit panel cutover lands, the React panels in `AppShellPanels.tsx`
 * still run their own copies of the custom panel, end chat and focus rules
 * here, and only these copies are tested. A fix to one belongs in both until
 * the cutover moves React onto this file.
 */

import type { AppState } from '../../types/state/AppState';
import type { ChatPrompt } from '../../types/state/ViewPartitionState';
import type { PromptChoice } from '../state';
import type { DefaultCustomPanelConfigOptions } from '../../types/instance/apiTypes';
import type { ButtonItem } from '../../types/messaging/Messages';
import { BusEventType } from '../../types/events/eventBusTypes';
import { ScreenShareState } from '../../types/config/ServiceDeskConfig';
import { focusOnFirstFocusableElement } from './domUtils';

type PanelName =
  | 'error'
  | 'hydration'
  | 'disclaimer'
  | 'screenShare'
  | 'endChat'
  | 'custom'
  | 'response'
  | 'iframe'
  | 'citation'
  | 'history';

/** Panel open animations, as `cds-aichat-panel` names them. */
type PanelOpenAnimation =
  | 'none'
  | 'fade-in'
  | 'slide-in-from-bottom'
  | 'slide-in-from-start'
  | 'slide-in-from-end';

/** Panel close animations, as `cds-aichat-panel` names them. */
type PanelCloseAnimation =
  | 'none'
  | 'fade-out'
  | 'slide-out-to-bottom'
  | 'slide-out-to-top'
  | 'slide-out-to-start'
  | 'slide-out-to-end';

interface PanelViewInputs {
  /** The confirmation the end-chat panel shows, if any. */
  prompt: ChatPrompt | null;
  showScreenShareRequest: boolean;
  isHydratingComplete: boolean;
  shouldShowHydrationPanel: boolean;
  isHomeScreenActive: boolean;
  customPanelState: AppState['view']['customPanelState'];
  historyPanelState: AppState['view']['historyPanelState'];
  showDisclaimer: boolean;
  responsePanelState: AppState['view']['responsePanelState'];
  responseHasMessage: boolean;
  iFramePanelState: AppState['view']['iFramePanelState'];
  viewSourcePanelState: AppState['view']['viewSourcePanelState'];
  isInputReadonly: boolean;
  catastrophicErrorPanelState: AppState['view']['catastrophicErrorPanelState'];
  contentRevision: object;
}

type CustomPanelEventType =
  | BusEventType.CUSTOM_PANEL_PRE_OPEN
  | BusEventType.CUSTOM_PANEL_OPEN
  | BusEventType.CUSTOM_PANEL_PRE_CLOSE
  | BusEventType.CUSTOM_PANEL_CLOSE;

interface PanelCompositionCallbacks {
  onPanelOpenStart(isPanel: boolean): void;
  onPanelOpenEnd(event: CustomEvent): void;
  onPanelCloseStart(event: CustomEvent): void;
  onPanelCloseEnd(isPanel: boolean): void;
  onRestart(): void;
  onAcceptDisclaimer(): void;
  answerPrompt(id: string, choice: PromptChoice): void;
  fireCustomPanelEvent(type: CustomPanelEventType): void;
  resetCustomPanelOptions(): void;
  closeCustomPanel(): void;
  closeResponsePanel(): void;
  clearResponsePanelContent(): void;
  closeIFramePanel(): void;
  closeViewSourcePanel(): void;
  closeHistoryPanel(): void;
  updateScreenShareRequest(state: ScreenShareState): void;
  announce(text: string): void;
}

interface CustomPanelComposition {
  title: string | undefined;
  showPanelHeader: boolean;
  showBackButton: boolean;
  fullWidth: boolean;
  showFrame: boolean;
  aiEnabled: boolean;
  showChatHeader: boolean;
  openFromSide: boolean;
  animationOnOpen: PanelOpenAnimation;
  animationOnClose: PanelCloseAnimation;
  backButtonType: DefaultCustomPanelConfigOptions['backButtonType'];
  backButtonPosition: DefaultCustomPanelConfigOptions['backButtonPosition'];
}

function deriveCustomPanelComposition(
  options: DefaultCustomPanelConfigOptions
): CustomPanelComposition {
  const openFromSide = Boolean(options.openFromSide);
  let animationOnOpen: PanelOpenAnimation = 'slide-in-from-bottom';
  let animationOnClose: PanelCloseAnimation = 'slide-out-to-bottom';
  if (options.disableAnimation) {
    animationOnOpen = 'none';
    animationOnClose = 'none';
  } else if (openFromSide) {
    animationOnOpen = 'slide-in-from-start';
    animationOnClose = 'slide-out-to-start';
  }
  return {
    title: options.title,
    showPanelHeader: !('hidePanelHeader' in options && options.hidePanelHeader),
    showBackButton: !options.hideBackButton,
    fullWidth: Boolean(options.fullWidth),
    showFrame: Boolean(options.showFrame),
    aiEnabled: Boolean(options.aiEnabled),
    showChatHeader: Boolean(options.showChatHeader),
    openFromSide,
    animationOnOpen,
    animationOnClose,
    backButtonType: options.backButtonType,
    backButtonPosition: options.backButtonPosition,
  };
}

interface ResponsePanelComposition {
  title: string | undefined;
  fullWidth: boolean;
  showFrame: boolean;
  aiEnabled: boolean;
  showChatHeader: boolean;
  showPanelHeader: boolean;
}

function deriveResponsePanelComposition(
  state: PanelViewInputs['responsePanelState'],
  aiEnabled: boolean
): ResponsePanelComposition {
  const item = state.localMessageItem?.item as ButtonItem | undefined;
  const showFrame = item?.panel.show_frame;
  const useAiEnabled = item?.panel.ai_enabled;
  const showChatHeader = item?.panel.show_header;
  return {
    title: item?.panel.title,
    fullWidth: Boolean(item?.panel.full_width),
    showFrame: showFrame === undefined ? true : showFrame,
    aiEnabled: useAiEnabled === undefined ? aiEnabled : useAiEnabled,
    showChatHeader: showChatHeader === undefined ? true : showChatHeader,
    showPanelHeader: showChatHeader !== false,
  };
}

type EndChatPromptLabels = Pick<
  AppState['languagePack'],
  | 'agent_endChat'
  | 'agent_confirmCancelRequestTitle'
  | 'agent_confirmEndChat'
  | 'agent_confirmCancelRequestMessage'
  | 'agent_confirmEndChatNo'
  | 'agent_confirmEndSuspendedYes'
  | 'agent_confirmEndChatYes'
  | 'agent_confirmCancelRequestYes'
>;

/** The text a confirmation panel shows and announces. */
interface ConfirmationPrompt {
  title: string;
  message: string;
  cancelButtonLabel: string;
  confirmButtonLabel: string;
  announceMessage: string;
}

function deriveEndChatPrompt(
  confirmation: Pick<ChatPrompt, 'title' | 'message'> | null,
  isConnected: boolean,
  isSuspended: boolean,
  labels: EndChatPromptLabels
): ConfirmationPrompt {
  const title =
    confirmation?.title ||
    (isConnected
      ? labels.agent_endChat
      : labels.agent_confirmCancelRequestTitle);
  const message =
    confirmation?.message ||
    (isConnected
      ? labels.agent_confirmEndChat
      : labels.agent_confirmCancelRequestMessage);
  return {
    title,
    message,
    cancelButtonLabel: labels.agent_confirmEndChatNo,
    confirmButtonLabel: isSuspended
      ? labels.agent_confirmEndSuspendedYes
      : isConnected
        ? labels.agent_confirmEndChatYes
        : labels.agent_confirmCancelRequestYes,
    announceMessage: message,
  };
}

function deriveScreenSharePrompt(
  labels: Pick<
    AppState['languagePack'],
    | 'agent_sharingRequestTitle'
    | 'agent_sharingRequestMessage'
    | 'agent_sharingDeclineButton'
    | 'agent_sharingAcceptButton'
  >
): ConfirmationPrompt {
  return {
    title: labels.agent_sharingRequestTitle,
    message: labels.agent_sharingRequestMessage,
    cancelButtonLabel: labels.agent_sharingDeclineButton,
    confirmButtonLabel: labels.agent_sharingAcceptButton,
    announceMessage: labels.agent_sharingRequestMessage,
  };
}

function createPanelTransitionCallbacks(
  name: Exclude<PanelName, 'error' | 'screenShare' | 'endChat'>,
  callbacks: PanelCompositionCallbacks
) {
  const isPanel = name !== 'hydration' && name !== 'disclaimer';
  return {
    onOpenStart: () => {
      if (name === 'custom') {
        callbacks.fireCustomPanelEvent(BusEventType.CUSTOM_PANEL_PRE_OPEN);
      }
      callbacks.onPanelOpenStart(isPanel);
    },
    onOpenEnd: (event: CustomEvent) => {
      if (name === 'custom') {
        callbacks.fireCustomPanelEvent(BusEventType.CUSTOM_PANEL_OPEN);
      }
      callbacks.onPanelOpenEnd(event);
    },
    onCloseStart: (event: CustomEvent) => {
      if (name === 'custom') {
        callbacks.fireCustomPanelEvent(BusEventType.CUSTOM_PANEL_PRE_CLOSE);
      }
      callbacks.onPanelCloseStart(event);
    },
    onCloseEnd: (event?: Event) => {
      if (name === 'custom') {
        callbacks.fireCustomPanelEvent(BusEventType.CUSTOM_PANEL_CLOSE);
        callbacks.resetCustomPanelOptions();
      }
      callbacks.onPanelCloseEnd(isPanel);
      // A panel a cover makes inert also slides out, but it stays open and
      // shows again when the cover closes. Only a real close clears its
      // content.
      const stillOpen = Boolean(
        (event?.currentTarget as { open?: boolean } | null)?.open
      );
      if (name === 'response' && !stillOpen) {
        callbacks.clearResponsePanelContent();
      }
      if (name === 'history') {
        callbacks.closeHistoryPanel();
      }
    },
  };
}

function createCustomPanelActions(callbacks: PanelCompositionCallbacks) {
  return {
    onClickBack: () => {
      callbacks.closeCustomPanel();
    },
  };
}

/** Answers the shown prompt; with none shown, the buttons do nothing. */
function createEndChatActions(
  prompt: ChatPrompt | null,
  callbacks: PanelCompositionCallbacks
) {
  return {
    onConfirm: () => {
      if (prompt) {
        callbacks.answerPrompt(prompt.id, 'confirm');
      }
    },
    onCancel: () => {
      if (prompt) {
        callbacks.answerPrompt(prompt.id, 'cancel');
      }
    },
  };
}

function createScreenShareActions(callbacks: PanelCompositionCallbacks) {
  return {
    onConfirm: () =>
      callbacks.updateScreenShareRequest(ScreenShareState.ACCEPTED),
    onCancel: () =>
      callbacks.updateScreenShareRequest(ScreenShareState.DECLINED),
  };
}

function focusPanelBodyBeforeHeader(
  body?: HTMLElement,
  header?: HTMLElement
): boolean {
  if (body && focusOnFirstFocusableElement(body)) {
    return true;
  }
  return Boolean(header && focusOnFirstFocusableElement(header));
}

function handleConfirmationOpen(
  event: CustomEvent<{ isReactivation?: boolean }>,
  footer: HTMLElement | null,
  announceMessage: string,
  announce: (text: string) => void
): void {
  if (!event.detail?.isReactivation) {
    if (footer) {
      focusOnFirstFocusableElement(footer);
    }
    announce(announceMessage);
  }
}

function handleConfirmationKey(
  event: KeyboardEvent,
  onCancel: () => void
): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    onCancel();
  }
}

export type {
  PanelName,
  PanelViewInputs,
  PanelCompositionCallbacks,
  PanelOpenAnimation,
  PanelCloseAnimation,
  ConfirmationPrompt,
};
export {
  deriveCustomPanelComposition,
  deriveResponsePanelComposition,
  deriveEndChatPrompt,
  deriveScreenSharePrompt,
  createPanelTransitionCallbacks,
  createCustomPanelActions,
  createEndChatActions,
  createScreenShareActions,
  focusPanelBodyBeforeHeader,
  handleConfirmationOpen,
  handleConfirmationKey,
};
