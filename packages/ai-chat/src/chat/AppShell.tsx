/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import cx from 'classnames';
import type CDSButton from '@carbon/web-components/es/components/button/button.js';
import { useIntl } from './hooks/useIntl';
import { useHistoryMobileDetection } from './hooks/useHistoryMobileDetection';
import { useAriaAnnouncer } from './hooks/useAriaAnnouncer';
import { matchesShortcut } from './utils/keyboardUtils';
import {
  composerHasFocus,
  requestComposerFocus,
} from './utils/customPromptLine';
import { getDeepActiveElement } from './utils/domUtils';

import AppShellErrorBoundary from './AppShellErrorBoundary';
import { LauncherContainer } from './components-legacy/launcher/LauncherContainer';
import { InputFunctions } from './components/input/Input';
import Layer from './components/carbon/Layer';
import ChatShell from '@carbon/ai-chat-components/es/react/chat-shell.js';
import { Header } from './components/header/Header';
import MessagesComponent, {
  MessagesComponentClass,
} from './components-legacy/MessagesComponent';
import { HomeScreen } from './components/homeScreen/HomeScreen';
import { Input } from './components/input/Input';
import { AppShellWriteableElements } from './AppShellWriteableElements';
import WriteableElement from './components/helpers/WriteableElement/WriteableElement';
import { createUnmappingMemoizer } from './utils/memoizerUtils';
import { WriteableElementName } from './utils/constants';
import { LocalMessageItem } from '../types/messaging/LocalMessageItem';
import { AppShellPanels } from './AppShellPanels';

import { HasServiceManager } from './hocs/withServiceManager';
import { fireUserEvent } from './services/fireUserEvent';
import { useMobileViewportLayout } from './hooks/useMobileViewportLayout';
import { useOnMount } from './hooks/useOnMount';
import { useSelector, useStateAccessSelector } from './hooks/useSelector';
import { useWindowOpenState } from './hooks/useWindowOpenState';
import { useFocusManager } from './hooks/useFocusManager';
import { useStyleInjection } from './hooks/useStyleInjection';
import { useDerivedState } from './hooks/useDerivedState';
import { useHumanAgentCallbacks } from './hooks/useHumanAgentCallbacks';
import { useAssistantUploadCallbacks } from './hooks/useAssistantUploadCallbacks';
import { usePanelCallbacks } from './hooks/usePanelCallbacks';
import { useInputCallbacks } from './hooks/useInputCallbacks';
import { useResizeObserver } from './hooks/useResizeObserver';
import {
  HumanAgentConfirmationContext,
  HumanAgentConfirmation,
} from './contexts/HumanAgentConfirmationContext';
import actions from './store/actions';
import {
  selectHumanAgentDisplayState,
  selectInputIsReadonly,
  selectInputFieldVisible,
  selectInputUploadAndStreamingFields,
  selectLanguagePack,
  selectLoadedLocale,
  selectStopStreamingButtonVisible,
} from './store/selectors';
import { shallowEqual } from './store/appStore';
import {
  consoleError,
  consoleWarn,
  createDidCatchErrorData,
  isEnableDebugLog,
} from './utils/miscUtils';
import { useWriteableElementPresence } from './hooks/useWriteableElementPresence';
import {
  IS_PHONE,
  IS_PHONE_IN_PORTRAIT_MODE,
  isBrowser,
} from './utils/browserUtils';
import { SCROLLBAR_WIDTH } from './utils/domUtils';
import {
  adoptOnRoot,
  setVarsForSelector,
} from '@carbon/ai-chat-components/es/components/shared/dynamic-css-var-sheet.js';

const SCROLLBAR_WIDTH_ATTR = 'data-cds-aichat-widget-id';
let scrollbarWidthCounter = 0;
import { calculateChatWidthBreakpoint } from './utils/breakpointUtils';
import {
  convertCSSVariablesToString,
  getThemeClassNames,
} from './utils/styleUtils';

import {
  AppState,
  ChatWidthBreakpoint,
  PendingUpload,
} from '../types/state/AppState';
import type { PublicChatState } from '../types/instance/PublicChatState';
import type { AutoScrollOptions } from '../types/utilities/HasDoAutoScroll';
import type { MainWindowFunctions } from '../types/utilities/MainWindowFunctions';
import { HasRequestFocus } from '../types/utilities/HasRequestFocus';
import type { CatastrophicErrorPanelHandle } from './components/panels/CatastrophicErrorPanel';
import { MessageSendSource, BusEventType } from '../types/events/eventBusTypes';
import type { JSONContent } from '@tiptap/core';
import { CarbonTheme } from '../types/config/CarbonTheme';
import { FileStatusValue } from './utils/constants';
import type { FileUpload } from '../types/config/ServiceDeskConfig';

import styles from './AppShell.scss';
import { PageObjectId } from '../testing/PageObjectId';

const applicationStylesheet =
  typeof CSSStyleSheet !== 'undefined' ? new CSSStyleSheet() : null;
const cssVariableOverrideStylesheet =
  typeof CSSStyleSheet !== 'undefined' ? new CSSStyleSheet() : null;

const WIDTH_BREAKPOINT_STANDARD = 'cds-aichat--standard-width';
const WIDTH_BREAKPOINT_NARROW = 'cds-aichat--narrow-width';
const WIDTH_BREAKPOINT_WIDE = 'cds-aichat--wide-width';

// Module-level selectors — stable references so useSelector can use Object.is
// to skip re-renders when the slice hasn't changed.
//
// Config is read field-by-field rather than as the whole `state.config` object:
// `reconcileObjectReferences` (config changes) and the `UPDATE_THEME_STATE`
// spread keep each unchanged sub-object's reference stable, so a change to one
// config field (e.g. a theme switch) only fires the selector that reads it,
// instead of re-rendering AppShell for any config change at all.
const selectThemeWithDefaults = (state: AppState) =>
  state.config.derived.themeWithDefaults;
const selectLayoutConfig = (state: AppState) => state.config.derived.layout;
const selectLauncherConfig = (state: AppState) => state.config.derived.launcher;
const selectCssVariableOverrides = (state: AppState) =>
  state.config.derived.cssVariableOverrides;
const selectHeaderConfig = (state: AppState) => state.config.derived.header;
const selectMessageFocusToggleShortcut = (state: AppState) =>
  state.config.derived.keyboardShortcuts.messageFocusToggle;
const selectPublicConfig = (state: AppState) => state.config.public;
const selectPersistedToBrowserStorage = (state: AppState) =>
  state.persistedToBrowserStorage;
const selectIsHydrated = (state: AppState) => state.isHydrated;
const selectInitialViewChangeComplete = (state: AppState) =>
  state.initialViewChangeComplete;
const selectTakeFocusOnPageLoad = (state: AppState) =>
  state.config.public.shouldTakeFocusIfOpensAutomatically ?? true;
const selectAssistantMessageState = (state: AppState) =>
  state.assistantMessageState;
const selectIsHydratingCounter = (state: PublicChatState) =>
  state.isHydratingCounter;
const selectHumanAgentStateSlice = (state: AppState) => state.humanAgentState;
const selectWorkspacePanelState = (state: AppState) =>
  state.workspacePanelState;
const selectHistoryPanelState = (state: AppState) => state.historyPanelState;
const selectAllMessageItemsByID = (state: AppState) =>
  state.allMessageItemsByID;
const selectAllMessagesByID = (state: AppState) => state.allMessagesByID;
const selectCatastrophicErrorType = (state: AppState) =>
  state.catastrophicErrorType;
const selectCatastrophicErrorPanelState = (state: AppState) =>
  state.catastrophicErrorPanelState;
const selectCatastrophicErrorPanelIsOpen = (state: AppState) =>
  Boolean(state.catastrophicErrorPanelState?.isOpen);
const selectIFramePanelState = (state: AppState) => state.iFramePanelState;
const selectViewSourcePanelState = (state: AppState) =>
  state.viewSourcePanelState;
const selectCustomPanelState = (state: AppState) => state.customPanelState;
const selectResponsePanelState = (state: AppState) => state.responsePanelState;
const selectChatWidthBreakpoint = (state: AppState) =>
  state.chatWidthBreakpoint;

interface AppShellProps extends HasServiceManager {
  hostElement?: Element;
  /**
   * Value-stable signal of which writeable-element slots have host content,
   * computed in `ChatAppEntry`. AppShell never receives the raw
   * `renderWriteableElements` map so that a host re-render (new node values) does
   * not break `React.memo(AppShell)`. `undefined` means the host omitted the map
   * entirely (render all default elements); see {@link AppShellWriteableElements}.
   */
  writeableElementsPresentKeys?: string;
}

/**
 * Wraps a focus request so it runs only while the main window is open.
 */
function whenMainWindowOpen(
  serviceManager: HasServiceManager['serviceManager'],
  request: () => boolean | void
) {
  return (): boolean => {
    try {
      if (
        serviceManager.store.getState().persistedToBrowserStorage.viewState
          .mainWindow
      ) {
        return Boolean(request());
      }
    } catch (error) {
      consoleError('An error occurred in App.requestFocus', error);
    }
    return false;
  };
}

/**
 * The store-driven application shell. This is the heavy, memoized boundary of
 * the chat: it must depend only on `serviceManager`, store-derived values (via
 * `useSelector`), and stable derived signals. It must never receive raw host
 * render-props — those break `React.memo(AppShell)` whenever a host re-renders
 * with new prop identities. See `ChatAppEntry` for the boundary contract and
 * where host render-props are routed instead (isolated portal siblings).
 */
function AppShell({
  hostElement,
  serviceManager,
  writeableElementsPresentKeys,
}: AppShellProps) {
  const intl = useIntl();
  const ariaAnnouncer = useAriaAnnouncer();

  // Make ariaAnnouncer available to services
  useEffect(() => {
    serviceManager.ariaAnnouncer = ariaAnnouncer;
  }, [serviceManager, ariaAnnouncer]);

  const persistedToBrowserStorage = useSelector(
    selectPersistedToBrowserStorage
  );
  const isHydrated = useSelector(selectIsHydrated);
  const initialViewChangeComplete = useSelector(
    selectInitialViewChangeComplete
  );
  const takeFocusOnPageLoad = useSelector(selectTakeFocusOnPageLoad);
  const assistantMessageState = useSelector(selectAssistantMessageState);
  const isHydratingCounter = useStateAccessSelector(
    serviceManager.instance.state,
    selectIsHydratingCounter
  );
  const humanAgentState = useSelector(selectHumanAgentStateSlice);
  const workspacePanelState = useSelector(selectWorkspacePanelState);
  const historyPanelState = useSelector(selectHistoryPanelState);
  const allMessageItemsByID = useSelector(selectAllMessageItemsByID);
  const allMessagesByID = useSelector(selectAllMessagesByID);
  const catastrophicErrorType = useSelector(selectCatastrophicErrorType);
  const catastrophicErrorPanelIsOpen = useSelector(
    selectCatastrophicErrorPanelIsOpen
  );
  const catastrophicErrorPanelState = useSelector(
    selectCatastrophicErrorPanelState
  );
  const iFramePanelState = useSelector(selectIFramePanelState);
  const viewSourcePanelState = useSelector(selectViewSourcePanelState);
  const customPanelState = useSelector(selectCustomPanelState);
  const responsePanelState = useSelector(selectResponsePanelState);
  const chatWidthBreakpoint = useSelector(selectChatWidthBreakpoint);

  const languagePack = useSelector(selectLanguagePack);
  const loadedLocale = useSelector(selectLoadedLocale);
  const theme = useSelector(selectThemeWithDefaults);
  const layout = useSelector(selectLayoutConfig);
  const launcher = useSelector(selectLauncherConfig);
  const cssVariableOverrides = useSelector(selectCssVariableOverrides);
  const header = useSelector(selectHeaderConfig);
  const messageFocusToggleShortcut = useSelector(
    selectMessageFocusToggleShortcut
  );
  const publicConfig = useSelector(selectPublicConfig);
  const namespaceName = serviceManager.namespace.originalName;
  const languageKey = namespaceName
    ? 'window_ariaChatRegionNamespace'
    : 'window_ariaChatRegion';
  const regionLabel = intl.formatMessage(
    { id: languageKey },
    { namespace: namespaceName }
  );
  const viewState = persistedToBrowserStorage.viewState;
  const showLauncher = launcher.isOn && viewState.launcher;
  const cssVariableOverrideString = useMemo(
    () => convertCSSVariablesToString(cssVariableOverrides),
    [cssVariableOverrides]
  );
  const useMobileEnhancements =
    IS_PHONE && !publicConfig.disableCustomElementMobileEnhancements;
  const dir = isBrowser() ? document.dir || 'auto' : 'auto';
  const mainWindowRef = useRef<MainWindowFunctions | null>(null);
  const [humanAgentConfirmation, setHumanAgentConfirmation] =
    useState<HumanAgentConfirmation | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationContainerRef = useRef<HTMLElement | null>(null);
  const catastrophicErrorPanelRef = useRef<CatastrophicErrorPanelHandle | null>(
    null
  );
  const disclaimerRef = useRef<CDSButton | null>(null);
  const iframePanelRef = useRef<HasRequestFocus | null>(null);
  const viewSourcePanelRef = useRef<HasRequestFocus | null>(null);
  const customPanelRef = useRef<HasRequestFocus | null>(null);
  const responsePanelRef = useRef<HasRequestFocus | null>(null);
  const messagesRef = useRef<MessagesComponentClass | null>(null);
  const inputRef = useRef<InputFunctions | null>(null);
  const customPromptLinePresent = useWriteableElementPresence(
    WriteableElementName.CUSTOM_PROMPT_LINE,
    serviceManager.writeableElements,
    writeableElementsPresentKeys
      ?.split(' ')
      .includes(WriteableElementName.CUSTOM_PROMPT_LINE)
  );
  const restoreDraft = useRef(false);
  if (customPromptLinePresent) {
    restoreDraft.current = true;
  }
  const setInputRef = useCallback(
    (input: InputFunctions | null) => {
      if (input || serviceManager.inputComponent === inputRef.current) {
        serviceManager.inputComponent = input;
      }
      inputRef.current = input;
    },
    [serviceManager]
  );
  const composerRef = useMemo(
    () => ({
      current: {
        requestFocus: () => requestComposerFocus(serviceManager),
        hasFocus: () => composerHasFocus(serviceManager),
      },
    }),
    [serviceManager]
  );
  const hadComposerFocus = useRef(false);
  useEffect(() => {
    const trackFocus = () => {
      hadComposerFocus.current = composerHasFocus(serviceManager);
    };
    document.addEventListener('focusin', trackFocus, true);
    return () => document.removeEventListener('focusin', trackFocus, true);
  }, [serviceManager]);
  useEffect(() => {
    if (!hadComposerFocus.current) {
      return undefined;
    }
    const frame = requestAnimationFrame(() =>
      requestComposerFocus(serviceManager)
    );
    return () => cancelAnimationFrame(frame);
  }, [customPromptLinePresent, serviceManager]);

  useMobileViewportLayout({
    enabled: useMobileEnhancements,
    containerRef,
    margin: 4,
  });

  // Memoizer for messages array
  const messagesToArray = useMemo(
    () => createUnmappingMemoizer<LocalMessageItem>(),
    []
  );
  const useCustomHostElement = Boolean(hostElement);
  // Narrow subscription to just the fields AppShell consumes from the active
  // input slice: file-upload + stop-streaming-button. With `shallowEqual`, this
  // avoids re-rendering on every keystroke (rawValue/displayValue updates).
  const inputFields = useSelector(
    selectInputUploadAndStreamingFields,
    shallowEqual
  );
  // Effective input flags derived from config + runtime override.
  const isInputReadonly = useSelector(selectInputIsReadonly);
  const isInputFieldVisible = useSelector(selectInputFieldVisible);
  const isStopStreamingButtonVisible = useSelector(
    selectStopStreamingButtonVisible
  );
  const agentDisplayState = useSelector(
    selectHumanAgentDisplayState,
    shallowEqual
  );

  // Use derived state hook for memoized calculations
  const {
    showDisclaimer,
    showHomeScreen,
    shouldShowHydrationPanel,
    isHydratingComplete,
  } = useDerivedState({
    publicConfig,
    persistedToBrowserStorage,
    isHydratingCounter,
    catastrophicErrorType,
    viewStateMainWindow: viewState.mainWindow,
  });

  // Create a ref to hold the requestFocus function to avoid circular dependency
  const requestFocusRef = useRef<(() => void) | null>(null);
  const requestFocusCallback = useCallback(() => {
    requestFocusRef.current?.();
  }, []);

  // Use window open state hook
  const { open, closing, widgetContainerRef, requestAutomaticFocus } =
    useWindowOpenState({
      viewStateMainWindow: viewState.mainWindow,
      isHydrated,
      useCustomHostElement,
      initialViewChangeComplete,
      takeFocusOnPageLoad,
      requestFocus: requestFocusCallback,
    });

  // Focus manager - provides requestFocus function
  const requestFocus = useFocusManager({
    catastrophicErrorPanelIsOpen,
    showDisclaimer,
    iFramePanelIsOpen: iFramePanelState.isOpen,
    viewSourcePanelIsOpen: viewSourcePanelState.isOpen,
    customPanelIsOpen: customPanelState.isOpen,
    responsePanelIsOpen: responsePanelState.isOpen,
    catastrophicErrorPanelRef,
    disclaimerRef,
    iframePanelRef,
    viewSourcePanelRef,
    customPanelRef,
    responsePanelRef,
    inputRef: composerRef,
  });

  // A layout effect, so the ref is set before child effects request focus on mount.
  useLayoutEffect(() => {
    requestFocusRef.current = requestFocus;
  }, [requestFocus]);

  // The window's opening focus request runs before the window shows, so the error panel's controls can't take focus
  // yet. Ask again once the window shows.
  const wasOpenRef = useRef(open);
  useEffect(() => {
    const opened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (opened && catastrophicErrorPanelIsOpen) {
      requestAutomaticFocus();
    }
  }, [open, catastrophicErrorPanelIsOpen, requestAutomaticFocus]);

  // Announce home screen visibility changes
  useEffect(() => {
    // Skip announcement on initial mount
    if (!isHydrated) {
      return;
    }

    if (showHomeScreen) {
      ariaAnnouncer(languagePack.homeScreen_shown);
    } else if (persistedToBrowserStorage.hasSentNonWelcomeMessage) {
      // Only announce returning to conversation if user has sent messages
      ariaAnnouncer(languagePack.homeScreen_hidden);
    }
  }, [
    showHomeScreen,
    isHydrated,
    ariaAnnouncer,
    languagePack,
    persistedToBrowserStorage.hasSentNonWelcomeMessage,
  ]);

  // Style injection
  useStyleInjection({
    containerRef,
    hostElement,
    cssVariableOverrideString,
    appStyles: styles,
    applicationStylesheet,
    cssVariableOverrideStylesheet,
  });

  // Input callbacks
  const {
    onSendInput,
    onStopStreaming,
    onRestart,
    onClose,
    onToggleHomeScreen,
    onAcceptDisclaimer,
    requestInputFocus,
    shouldDisableInput,
    shouldDisableSend,
    showUploadButtonDisabled,
  } = useInputCallbacks({
    serviceManager,
    agentDisplayState,
    isHydrated,
    messagesRef,
    humanAgentFileUploadInProgress: humanAgentState.fileUploadInProgress,
  });

  // Human agent callbacks
  const {
    showEndChatConfirmation,
    showConfirmEndChat,
    hideConfirmEndChat,
    confirmHumanAgentEndChat,
    onUserTyping,
    onFilesSelectedForUpload,
  } = useHumanAgentCallbacks({
    serviceManager,
    isConnectingOrConnected: agentDisplayState.isConnectingOrConnected,
    allowMultipleFileUploads: inputFields.allowMultipleFileUploads,
    requestInputFocus,
  });

  // Assistant upload callbacks (non-human-agent context)
  const { onAssistantFilesSelectedForUpload, onRemoveAssistantUpload } =
    useAssistantUploadCallbacks({ serviceManager });

  // Determine whether the assistant upload button should be shown.
  // It is shown when UploadConfig.isOn is true AND we are not in a human-agent session.
  const uploadConfig = publicConfig.upload;
  const isAssistantUploadEnabled =
    uploadConfig?.isOn === true &&
    Boolean(uploadConfig.onFileUpload) &&
    !agentDisplayState.isConnectingOrConnected;

  // Map PendingUpload[] → FileUpload[] so the shared Input component can render them.
  // PendingUpload uses status "uploading" | "complete" | "error"; FileUpload uses FileStatusValue.
  const assistantPendingUploadsForDisplay: FileUpload[] = useMemo(
    () =>
      inputFields.pendingUploads.map((u: PendingUpload) => ({
        id: u.id,
        file: u.file,
        status:
          u.status === 'uploading'
            ? FileStatusValue.UPLOADING
            : FileStatusValue.EDIT,
        isError: u.status === 'error',
        errorMessage: u.errorMessage,
      })),
    [inputFields.pendingUploads]
  );

  // Disable the assistant upload button when the max number of files has been reached.
  // Only disable if maxFiles is explicitly configured; if not set, there is no limit.
  const assistantUploadButtonDisabled =
    isAssistantUploadEnabled &&
    uploadConfig?.maxFiles !== undefined &&
    inputFields.pendingUploads.length >= uploadConfig.maxFiles;

  // One error entry per errored attachment, each naming the file. Rendered as
  // stacked rows in the field-messaging slot so every failure is visible at once
  // rather than only the first. Errors from `inputFields.files` (host-managed
  // uploads) and `inputFields.pendingUploads` (assistant-managed) are merged and
  // sorted alphabetically by file name — matching the chip ordering.
  const inputUploadErrors = useMemo(() => {
    type ErrorEntry = {
      id: string;
      filename: string;
      title: string;
      description?: string;
    };

    const entries: ErrorEntry[] = [];

    for (const f of inputFields.files) {
      if (!f.isError) {
        continue;
      }
      const filename = f.file?.name ?? '';
      entries.push({
        id: f.id,
        filename,
        title: intl.formatMessage(
          { id: 'fileSharing_uploadErrorTitleWithName' },
          { filename }
        ),
        description: [
          f.errorMessage,
          languagePack.fileSharing_uploadErrorRecovery,
        ]
          .filter(Boolean)
          .join(' '),
      });
    }

    for (const u of inputFields.pendingUploads) {
      if (u.status !== 'error') {
        continue;
      }
      const filename = u.file?.name ?? '';
      entries.push({
        id: u.id,
        filename,
        title: intl.formatMessage(
          { id: 'fileSharing_uploadErrorTitleWithName' },
          { filename }
        ),
        description: [
          u.errorMessage,
          languagePack.fileSharing_uploadErrorRecovery,
        ]
          .filter(Boolean)
          .join(' '),
      });
    }

    entries.sort((a, b) =>
      a.filename.localeCompare(b.filename, undefined, { sensitivity: 'base' })
    );

    return entries.length > 0 ? entries : undefined;
  }, [
    inputFields.files,
    inputFields.pendingUploads,
    intl,
    languagePack.fileSharing_uploadErrorRecovery,
  ]);

  // Config-provided error only; upload errors go through `inputUploadErrors`.
  const inputError = publicConfig.input?.error;

  // Disable the human-agent upload button once its (optional) max number of files
  // is reached, on top of the existing connection/streaming gating.
  const humanAgentUploadButtonDisabled =
    showUploadButtonDisabled ||
    (inputFields.maxFiles !== undefined &&
      inputFields.files.length >= inputFields.maxFiles);

  // Panel callbacks
  const {
    onPanelOpenStart,
    onPanelOpenEnd,
    onPanelCloseStart,
    onPanelCloseEnd,
  } = usePanelCallbacks({ requestFocus: requestAutomaticFocus });

  const customHeaderPresent = useWriteableElementPresence(
    WriteableElementName.CUSTOM_HEADER,
    serviceManager.writeableElements,
    writeableElementsPresentKeys
      ?.split(' ')
      .includes(WriteableElementName.CUSTOM_HEADER)
  );

  // Header config override for mobile history
  const headerConfigOverride = useMemo(() => {
    const showMobileMenu = publicConfig.history?.showMobileMenu ?? true;

    if (
      !publicConfig.history?.isOn ||
      !historyPanelState.isMobile ||
      !showMobileMenu ||
      customHeaderPresent
    ) {
      return undefined;
    }

    return {
      isOn: true,
      menuOptions: [
        {
          text: languagePack.history_new_chat,
          handler: () => {
            fireUserEvent(serviceManager, {
              type: BusEventType.HISTORY_PANEL_NEW_CHAT,
            });
          },
        },
        {
          text: languagePack.history_view_chats,
          handler: () => {
            fireUserEvent(serviceManager, {
              type: BusEventType.HISTORY_PANEL_PRE_OPEN,
            });

            serviceManager.store.dispatch(actions.setHistoryPanelOpen(true));
          },
        },
        ...(header?.menuOptions || []),
      ],
    };
  }, [
    historyPanelState.isMobile,
    header,
    serviceManager,
    languagePack.history_new_chat,
    languagePack.history_view_chats,
    publicConfig.history?.isOn,
    publicConfig.history?.showMobileMenu,
    customHeaderPresent,
  ]);

  const customHeaderMobileWarningFired = useRef(false);

  // True when the host is responsible for providing mobile history menu controls
  // (open/close) because CUSTOM_HEADER suppresses the built-in menu.
  const isHostControlledHistoryMenu =
    customHeaderPresent &&
    publicConfig.history?.isOn &&
    historyPanelState.isMobile;

  useEffect(() => {
    if (
      isHostControlledHistoryMenu &&
      !customHeaderMobileWarningFired.current &&
      isEnableDebugLog()
    ) {
      customHeaderMobileWarningFired.current = true;
      consoleWarn(
        'CUSTOM_HEADER is present while the history panel is in its mobile layout. The built-in mobile history menu no longer renders; supply your own controls. See docs/CustomHistory.md.'
      );
    }
  }, [isHostControlledHistoryMenu]);

  // History mobile detection hook
  const updateHistoryMobileDetection = useHistoryMobileDetection({
    container: widgetContainerRef.current,
    useCustomHostElement,
    serviceManager,
  });

  // Resize observer
  const handleResize = useCallback(() => {
    const container = widgetContainerRef.current;
    if (!container) {
      return;
    }
    const height = container.offsetHeight;
    const width = container.offsetWidth;
    const breakpoint = calculateChatWidthBreakpoint(width);
    serviceManager.store.dispatch(actions.setAppStateValue('chatWidth', width));
    serviceManager.store.dispatch(
      actions.setAppStateValue('chatHeight', height)
    );
    serviceManager.store.dispatch(
      actions.setAppStateValue('chatWidthBreakpoint', breakpoint)
    );

    // Update history mobile detection
    updateHistoryMobileDetection(width);
  }, [widgetContainerRef, serviceManager, updateHistoryMobileDetection]);

  useResizeObserver({
    containerRef: widgetContainerRef,
    onResize: handleResize,
  });

  useOnMount(() => {
    serviceManager.appWindow = {
      requestFocus: whenMainWindowOpen(serviceManager, () =>
        mainWindowRef.current?.requestFocus()
      ),
      requestAutomaticFocus: whenMainWindowOpen(
        serviceManager,
        requestAutomaticFocus
      ),
    };
  });

  const handleBoundaryError = useCallback(
    (error: Error, errorInfo: React.ErrorInfo) => {
      serviceManager.actions.errorOccurred(
        createDidCatchErrorData('AppShell', error, errorInfo, true)
      );
    },
    [serviceManager]
  );

  const doAutoScroll = useCallback((options?: AutoScrollOptions) => {
    messagesRef.current?.doAutoScroll(options);
  }, []);

  const getMessagesScrollBottom = useCallback(() => {
    return messagesRef.current?.getContainerScrollBottom() ?? 0;
  }, []);

  const doScrollToMessage = useCallback((messageID: string, animate = true) => {
    messagesRef.current?.doScrollToMessage(messageID, animate);
  }, []);

  const handleFocusToggle = useCallback(() => {
    if (composerRef.current.hasFocus()) {
      if (!messagesRef.current) {
        return false;
      }
      messagesRef.current.requestFocusOnFirstItemOfLastMessage();
      return true;
    }
    return composerRef.current.requestFocus();
  }, [composerRef]);

  // Stable wrapper so <Input> receives a referentially stable onSendInput prop.
  // When the home screen is active the single unconditional <Input> acts as the
  // home-screen prompt line, so it must emit HOME_SCREEN_INPUT; otherwise it is
  // the message-list input and emits MESSAGE_INPUT.
  const onSendInputFromInput = useCallback(
    (text: string, displayContent?: JSONContent) =>
      onSendInput(
        text,
        showHomeScreen
          ? MessageSendSource.HOME_SCREEN_INPUT
          : MessageSendSource.MESSAGE_INPUT,
        undefined,
        displayContent
      ),
    [onSendInput, showHomeScreen]
  );

  // Add keyboard event listener for focus toggle shortcut and Escape to exit message navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        messageFocusToggleShortcut.isOn &&
        matchesShortcut(event, messageFocusToggleShortcut)
      ) {
        if (handleFocusToggle()) {
          event.preventDefault();
          event.stopPropagation();
        }
      } else if (event.key === 'Escape') {
        // If focus is in the messages area, return to input field
        // Use getDeepActiveElement to traverse all shadow DOM levels
        const activeElement = getDeepActiveElement();

        // Search within containerRef, not the entire document
        const messagesWrapper = containerRef.current?.querySelector(
          '.cds-aichat--messages__wrapper'
        );
        const messagesContainer = containerRef.current?.querySelector(
          '.cds-aichat--messages'
        );
        if (composerRef.current.hasFocus()) {
          composerRef.current.requestFocus();
        } else if (
          activeElement &&
          (messagesWrapper?.contains(activeElement) ||
            messagesContainer?.contains(activeElement))
        ) {
          if (composerRef.current.requestFocus()) {
            event.preventDefault();
          }
        }
      }
    };

    // Only attach listener when chat is open and container is available
    if (viewState.mainWindow && containerRef.current) {
      const container = containerRef.current;
      container.addEventListener('keydown', handleKeyDown);
      return () => {
        container.removeEventListener('keydown', handleKeyDown);
      };
    }

    return undefined;
  }, [
    messageFocusToggleShortcut,
    composerRef,
    handleFocusToggle,
    viewState.mainWindow,
    containerRef,
  ]);

  const mainWindowFunctions = useMemo<MainWindowFunctions>(
    () => ({
      requestFocus,
      doAutoScroll,
      doScrollToMessage,
      getMessagesScrollBottom,
    }),
    [doAutoScroll, doScrollToMessage, getMessagesScrollBottom, requestFocus]
  );

  useEffect(() => {
    mainWindowRef.current = mainWindowFunctions;
    serviceManager.mainWindow = mainWindowFunctions;
  }, [mainWindowFunctions, serviceManager]);

  // Set scrollbar width CSS variable. Written via the shared dynamic
  // stylesheet.
  useEffect(() => {
    const container = widgetContainerRef.current;
    if (!container) {
      return;
    }
    let id = container.getAttribute(SCROLLBAR_WIDTH_ATTR);
    if (!id) {
      id = `widget-${++scrollbarWidthCounter}`;
      container.setAttribute(SCROLLBAR_WIDTH_ATTR, id);
    }
    const root = container.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) {
      adoptOnRoot(root);
    }
    setVarsForSelector(`[${SCROLLBAR_WIDTH_ATTR}="${id}"]`, {
      '--cds-aichat-scrollbar-width': `${SCROLLBAR_WIDTH()}px`,
    });
  }, [widgetContainerRef]);

  return (
    <div
      className={cx(
        `cds-aichat--container--render`,
        getThemeClassNames(theme),
        {
          'cds-aichat--container-disable-mobile-enhancements':
            hostElement && publicConfig.disableCustomElementMobileEnhancements,
          'cds-aichat--is-phone':
            IS_PHONE && !publicConfig.disableCustomElementMobileEnhancements,
          'cds-aichat--is-phone-portrait-mode':
            IS_PHONE_IN_PORTRAIT_MODE &&
            !publicConfig.disableCustomElementMobileEnhancements,
        }
      )}
      data-theme={theme.derivedCarbonTheme}
      dir={dir}
      data-namespace={namespaceName}
      ref={containerRef}
      role="region"
      aria-label={regionLabel}>
      <AppShellErrorBoundary onError={handleBoundaryError}>
        <HumanAgentConfirmationContext.Provider
          value={setHumanAgentConfirmation}>
          <Layer
            className={cx('cds-aichat--widget__layer', {
              'cds-aichat--widget__layer--hidden': !open,
            })}
            level={
              theme.derivedCarbonTheme === CarbonTheme.G10 ||
              theme.derivedCarbonTheme === CarbonTheme.G100
                ? 1
                : 0
            }>
            <ChatShell
              onPanelFocusFallback={requestInputFocus}
              data-testid={PageObjectId.CHAT_WIDGET}
              className={cx('cds-aichat--widget', {
                'cds-aichat-float--open': !useCustomHostElement && open,
                'cds-aichat-float--opening':
                  !useCustomHostElement && !closing && open,
                'cds-aichat-float--closing': !useCustomHostElement && closing,
                'cds-aichat-float--close': !useCustomHostElement && !open,
                'cds-aichat-float--mobile':
                  !useCustomHostElement &&
                  IS_PHONE &&
                  !publicConfig.disableCustomElementMobileEnhancements,
                'cds-aichat--widget--max-width':
                  chatWidthBreakpoint === ChatWidthBreakpoint.WIDE &&
                  layout.hasContentMaxWidth,
                [WIDTH_BREAKPOINT_NARROW]:
                  chatWidthBreakpoint === ChatWidthBreakpoint.NARROW,
                [WIDTH_BREAKPOINT_STANDARD]:
                  chatWidthBreakpoint === ChatWidthBreakpoint.STANDARD,
                [WIDTH_BREAKPOINT_WIDE]:
                  chatWidthBreakpoint === ChatWidthBreakpoint.WIDE,
              })}
              ref={(el: HTMLElement) => {
                widgetContainerRef.current = el;
                animationContainerRef.current = el;
              }}
              onScroll={(e: { currentTarget: { scrollTop: number } }) => {
                if (e.currentTarget.scrollTop !== 0) {
                  e.currentTarget.scrollTop = 0;
                }
              }}
              aiEnabled={theme.aiEnabled}
              showFrame={layout?.showFrame}
              cornerAll={
                theme.corners.startStart === theme.corners.startEnd &&
                theme.corners.startStart === theme.corners.endStart &&
                theme.corners.startStart === theme.corners.endEnd
                  ? theme.corners.startStart
                  : undefined
              }
              cornerStartStart={theme.corners.startStart}
              cornerStartEnd={theme.corners.startEnd}
              cornerEndStart={theme.corners.endStart}
              cornerEndEnd={theme.corners.endEnd}
              contentMaxWidth={layout.hasContentMaxWidth}
              showWorkspace={workspacePanelState.isOpen}
              workspaceLocation={workspacePanelState.options.preferredLocation}
              showHistory={
                (publicConfig.history?.isOn ?? false) &&
                historyPanelState.isOpen
              }
              workspaceAriaLabel={languagePack.aria_workspaceRegion}
              historyAriaLabel={languagePack.aria_historyRegion}
              messagesAriaLabel={languagePack.aria_messagesRegion}
              panelOpenedAnnouncement={languagePack.panel_opened}
              panelClosedAnnouncement={languagePack.panel_closed}
              workspaceOpenedAnnouncement={
                workspacePanelState.options.title
                  ? intl.formatMessage(
                      { id: 'workspace_opened' },
                      { title: workspacePanelState.options.title }
                    )
                  : languagePack.workspace_opened_no_title
              }
              workspaceClosedAnnouncement={languagePack.workspace_closed}
              historyShownAnnouncement={languagePack.history_shown}
              historyHiddenAnnouncement={languagePack.history_hidden}>
              <AppShellPanels
                endChatConfirmation={humanAgentConfirmation}
                showEndChatConfirmation={showEndChatConfirmation}
                confirmHumanAgentEndChat={confirmHumanAgentEndChat}
                hideConfirmEndChat={hideConfirmEndChat}
                showScreenShareRequest={humanAgentState.showScreenShareRequest}
                serviceManager={serviceManager}
                isHydratingComplete={isHydratingComplete}
                shouldShowHydrationPanel={shouldShowHydrationPanel}
                onPanelOpenStart={onPanelOpenStart}
                onPanelOpenEnd={onPanelOpenEnd}
                onPanelCloseStart={onPanelCloseStart}
                onPanelCloseEnd={onPanelCloseEnd}
                onClose={onClose}
                onRestart={onRestart}
                onToggleHomeScreen={onToggleHomeScreen}
                isHomeScreenActive={showHomeScreen}
                customPanelState={customPanelState}
                customPanelRef={customPanelRef}
                showDisclaimer={showDisclaimer}
                disclaimerRef={disclaimerRef}
                onAcceptDisclaimer={onAcceptDisclaimer}
                responsePanelState={responsePanelState}
                responsePanelRef={responsePanelRef}
                requestFocus={requestFocus}
                historyPanelState={historyPanelState}
                iFramePanelState={iFramePanelState}
                iframePanelRef={iframePanelRef}
                viewSourcePanelState={viewSourcePanelState}
                viewSourcePanelRef={viewSourcePanelRef}
                allMessagesByID={allMessagesByID}
                isInputReadonly={isInputReadonly}
                catastrophicErrorPanelState={catastrophicErrorPanelState}
                catastrophicErrorPanelRef={catastrophicErrorPanelRef}
              />

              {!customHeaderPresent &&
                (header?.isOn || headerConfigOverride?.isOn) && (
                  <div slot="header">
                    <Header
                      onClose={onClose}
                      onRestart={onRestart}
                      onToggleHomeScreen={onToggleHomeScreen}
                      isHomeScreenActive={showHomeScreen}
                      headerConfigOverride={headerConfigOverride}
                    />
                  </div>
                )}

              <AppShellWriteableElements
                serviceManager={serviceManager}
                showHomeScreen={showHomeScreen}
                writeableElementsPresentKeys={writeableElementsPresentKeys}
              />

              <div
                slot="messages"
                className="cds-aichat--widget--expand-to-fit"
                data-testid={PageObjectId.MAIN_PANEL}>
                {showHomeScreen ? (
                  <HomeScreen
                    isHydrated={true}
                    onSendInput={onSendInput}
                    onToggleHomeScreen={onToggleHomeScreen}
                  />
                ) : (
                  <MessagesComponent
                    ref={messagesRef}
                    messageState={assistantMessageState}
                    localMessageItems={messagesToArray(
                      assistantMessageState.localMessageIDs,
                      allMessageItemsByID
                    )}
                    requestInputFocus={requestInputFocus}
                    assistantName={publicConfig.assistantName}
                    assistantAvatarUrl={publicConfig.assistantAvatarUrl}
                    intl={intl}
                    onEndHumanAgentChat={showConfirmEndChat}
                    locale={loadedLocale}
                    carbonTheme={theme.derivedCarbonTheme}
                  />
                )}
              </div>

              {!customPromptLinePresent && (
                <div slot="input">
                  <Input
                    ref={setInputRef}
                    restoreDraft={restoreDraft.current}
                    disableInput={shouldDisableInput()}
                    disableSend={shouldDisableSend()}
                    isInputVisible={isInputFieldVisible}
                    onSendInput={onSendInputFromInput}
                    onStopStreaming={onStopStreaming}
                    onUserTyping={onUserTyping}
                    showUploadButton={
                      inputFields.allowFileUploads || isAssistantUploadEnabled
                    }
                    disableUploadButton={
                      inputFields.allowFileUploads
                        ? humanAgentUploadButtonDisabled
                        : assistantUploadButtonDisabled
                    }
                    allowedFileUploadTypes={
                      inputFields.allowFileUploads
                        ? inputFields.allowedFileUploadTypes
                        : uploadConfig?.accept
                    }
                    allowMultipleFileUploads={
                      inputFields.allowFileUploads
                        ? inputFields.allowMultipleFileUploads
                        : uploadConfig?.maxFiles === undefined ||
                          uploadConfig.maxFiles > 1
                    }
                    maxFileSizeBytes={
                      inputFields.allowFileUploads
                        ? inputFields.maxFileSizeBytes
                        : uploadConfig?.maxFileSizeBytes
                    }
                    maxFiles={
                      inputFields.allowFileUploads
                        ? inputFields.maxFiles
                        : uploadConfig?.maxFiles
                    }
                    pendingUploads={
                      inputFields.allowFileUploads
                        ? inputFields.files
                        : assistantPendingUploadsForDisplay
                    }
                    onFilesSelectedForUpload={
                      inputFields.allowFileUploads
                        ? onFilesSelectedForUpload
                        : onAssistantFilesSelectedForUpload
                    }
                    onRemoveFile={
                      isAssistantUploadEnabled && !inputFields.allowFileUploads
                        ? onRemoveAssistantUpload
                        : undefined
                    }
                    placeholder={
                      languagePack[agentDisplayState.inputPlaceholderKey]
                    }
                    isStopStreamingButtonVisible={isStopStreamingButtonVisible}
                    isStopStreamingButtonDisabled={
                      inputFields.stopStreamingButtonState.isDisabled ||
                      inputFields.stopStreamingButtonState.isMetadataDisabled
                    }
                    maxInputChars={publicConfig.input?.maxInputCharacters}
                    trackInputState
                    rounded={
                      chatWidthBreakpoint === ChatWidthBreakpoint.WIDE &&
                      layout.hasContentMaxWidth &&
                      (!IS_PHONE_IN_PORTRAIT_MODE ||
                        !!publicConfig.disableCustomElementMobileEnhancements)
                    }
                    error={inputError}
                    uploadErrors={inputUploadErrors}
                  />
                </div>
              )}

              <div
                slot="workspace"
                className="cds-aichat--widget--expand-to-fit">
                <WriteableElement
                  slotName={WriteableElementName.WORKSPACE_PANEL_ELEMENT}
                  className="cds-aichat--workspace-writeable-element cds-aichat--widget--expand-to-fit"
                  id={`workspacePanelElement${serviceManager.namespace.suffix}`}
                />
              </div>

              <div slot="history" className="cds-aichat--widget--expand-to-fit">
                <WriteableElement
                  slotName={WriteableElementName.HISTORY_PANEL_ELEMENT}
                  className="cds-aichat--history-writeable-element cds-aichat--widget--expand-to-fit"
                  id={`historyPanelElement${serviceManager.namespace.suffix}`}
                />
              </div>
            </ChatShell>
          </Layer>
        </HumanAgentConfirmationContext.Provider>
      </AppShellErrorBoundary>
      {showLauncher && <LauncherContainer />}
    </div>
  );
}

export default React.memo(AppShell);
