/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cx from 'classnames';
import type { JSONContent } from '@tiptap/core';

import type {
  AppWindowHandle,
  ChatMountState,
} from '../services/chatMountState';

import type { AppState, TrackedUpload } from '../../types/state/AppState';
import type { IntlShape } from '../../sdk/utils/i18n';

import { ChatWidthBreakpoint } from '../../types/state/AppState';

import { CarbonTheme } from '../../types/config/CarbonTheme';

import {
  MessageSendSource,
  BusEventType,
} from '../../types/events/eventBusTypes';

import type { FileUpload } from '../../types/config/ServiceDeskConfig';

import type { ExtensionHosts } from '../services/extensionHosts';

import type { MessagesComponentClass } from '../components-legacy/MessagesComponent';

import type {
  ShellLayoutInputs,
  ShellLayoutTargets,
} from '../components/shell/renderShellLayout';

import type {
  PanelViewInputs,
  PanelCompositionCallbacks,
} from './panelComposition';

import type { InputFunctions, InputProps } from './inputTypes';
import type { IntlShape } from '../../sdk/utils/i18n';

import type { MainWindowFunctions } from '../../types/utilities/MainWindowFunctions';

import {
  InputCallbacks,
  requestInputFocus as focusInput,
  shouldDisableInput,
  shouldDisableSend,
  isUploadButtonDisabled,
} from '../services/inputCallbacks';

import { HumanAgentCallbacks } from '../services/humanAgentCallbacks';

import { WindowOpenState } from '../services/windowOpenState';
import { fireUserEvent } from '../services/fireUserEvent';

import { shallowEqual } from '../../sdk/store/appStore';

import {
  humanAgentDisplayStateOf,
  selectInputIsReadonly,
  selectInputIsDisabled,
  selectInputFieldVisible,
  selectInputUploadAndStreamingFields,
  selectStopStreamingButtonVisible,
} from '../../sdk/store/selectors';

import { getDerivedState } from './derivedState';
import type { PublicChatState } from '../../types/instance/PublicChatState';

import {
  type FocusTarget,
  requestChatFocus,
  requestFocusResult,
} from './focusManager';

import { connectMobileViewportLayout } from './mobileViewportLayout';

import { injectStyles } from './styleInjection';

import { observeResize } from './resizeObserver';

import { updateHistoryMobileDetection } from './historyMobileDetection';

import { calculateChatWidthBreakpoint } from './breakpointUtils';

import { createAssistantUploadCallbacks } from './assistantUploadCallbacks';

import { createPanelCallbacks } from './panelCallbacks';

import {
  composerHasFocus,
  requestComposerFocus,
  selectCustomPromptLineVisible,
} from './customPromptLine';

import { matchesShortcut } from './keyboardUtils';

import {
  focusOnFirstFocusableElement,
  getDeepActiveElement,
  isInertInFlatTree,
  SCROLLBAR_WIDTH,
} from './domUtils';

import {
  consoleError,
  consoleWarn,
  isEnableDebugLog,
} from '../../sdk/utils/miscUtils';

import {
  IS_MOBILE,
  IS_PHONE,
  IS_PHONE_IN_PORTRAIT_MODE,
  isBrowser,
} from '../../sdk/utils/browserUtils';

import { convertCSSVariablesToString, getThemeClassNames } from './styleUtils';

import {
  WriteableElementName,
  FileStatusValue,
} from '../../sdk/utils/constants';

import {
  hasMeaningfulContent,
  observeWriteableElementPresence,
} from './writeableElementPresence';

import {
  adoptOnRoot,
  setVarsForSelector,
} from '@carbon/ai-chat-components/es/globals/utils/dynamic-css-var-sheet.js';

import styles from '../AppShell.scss';
import {
  answerPrompt,
  DEFAULT_CUSTOM_PANEL_CONFIG_OPTIONS,
  viewActions,
} from '../state';

import { chatStore } from '../services/attachChatView';
import { composedContains } from '@carbon/ai-chat-components/es/globals/utils/focus-utils.js';

import { joinPersistedState } from '../state';
import { writeableElementsOf } from './writeableElements';

const applicationStylesheet =
  typeof CSSStyleSheet !== 'undefined' ? new CSSStyleSheet() : null;
const cssVariableOverrideStylesheet =
  typeof CSSStyleSheet !== 'undefined' ? new CSSStyleSheet() : null;
const SCROLLBAR_WIDTH_ATTR = 'data-cds-aichat-widget-id';
let scrollbarWidthCounter = 0;
const announcerOwners = new WeakMap<ChatMountState, ShellLifecycle>();
const WIDTH_BREAKPOINT_STANDARD = 'cds-aichat--standard-width';
const WIDTH_BREAKPOINT_NARROW = 'cds-aichat--narrow-width';
const WIDTH_BREAKPOINT_WIDE = 'cds-aichat--wide-width';

type UploadError = NonNullable<InputProps['uploadErrors']>[number];

/** Builds the input's error entry for an upload that failed. */
function toUploadError(
  upload: { id: string; file?: { name: string }; errorMessage?: string },
  intl: IntlShape,
  recoveryText: string | undefined
): UploadError {
  const filename = upload.file?.name ?? '';
  return {
    id: upload.id,
    filename,
    title: intl.formatMessage(
      { id: 'fileSharing_uploadErrorTitleWithName' },
      { filename }
    ),
    description: [upload.errorMessage, recoveryText].filter(Boolean).join(' '),
  };
}

export interface ShellOptions {
  hostElement?: Element;
  hosts: ExtensionHosts;
  writeableElementsPresentKeys?: string;
  /**
   * Custom prompt line presence as seen by the React owner of the input
   * configuration. It alone decides whether the built-in input renders, so
   * the input appears in the same update as its configuration.
   */
  customPromptLinePresent: boolean;
}
export type ShellInputConfig = Omit<
  NonNullable<ShellLayoutInputs['input']>,
  'inputProps' | 'contentOwner'
>;
export interface ShellContentState {
  nativePanelsReady: boolean;
  inputs: PanelViewInputs;
  callbacks: PanelCompositionCallbacks;
  requestFocus: () => void;
  requestInputFocus: () => void;
  showConfirmEndChat: () => void;
}

/** The shell's reads of public state, which re-render it when they change. */
export function selectShellChatState(state: PublicChatState) {
  const agent = humanAgentDisplayStateOf(state.humanAgent);
  return {
    agentConnected: agent.isConnectingOrConnected,
    agentDisablesInput: agent.disableInput,
    inputPlaceholderKey: agent.inputPlaceholderKey,
    agentUploadInProgress: Boolean(state.humanAgent.isUploadingFile),
  };
}

export function selectShellState(state: AppState) {
  return {
    theme: state.view.derivedConfig.themeWithDefaults,
    layout: state.view.derivedConfig.layout,
    launcher: state.view.derivedConfig.launcher,
    cssVariableOverrides: state.view.derivedConfig.cssVariableOverrides,
    header: state.view.derivedConfig.header,
    messageFocusToggleShortcut:
      state.view.derivedConfig.keyboardShortcuts.messageFocusToggle,
    publicConfig: state.config.public,
    languagePack: state.languagePack,
    isHydrated: state.isHydrated,
    mainWindow: state.view.persistedToBrowserStorage.viewState.mainWindow,
    launcherVisible: state.view.persistedToBrowserStorage.viewState.launcher,
    disclaimersAccepted:
      state.view.persistedToBrowserStorage.disclaimersAccepted,
    homeScreenOpen:
      state.view.persistedToBrowserStorage.homeScreenState.isHomeScreenOpen,
    catastrophicErrorType: state.view.catastrophicErrorType,
    catastrophicErrorPanelState: state.view.catastrophicErrorPanelState,
    workspacePanelState: state.view.workspacePanelState,
    historyPanelState: state.view.historyPanelState,
    customPanelState: state.view.customPanelState,
    responsePanelState: state.view.responsePanelState,
    responseHasMessage: Boolean(
      state.allMessagesByID[
        state.view.responsePanelState.localMessageItem?.fullMessageID
      ]
    ),
    iFramePanelState: state.view.iFramePanelState,
    viewSourcePanelState: state.view.viewSourcePanelState,
    showScreenShareRequest: state.humanAgentState.showScreenShareRequest,
    isInputReadonly: selectInputIsReadonly(state),
    isInputDisabled: selectInputIsDisabled(state),
    isInputFieldVisible: selectInputFieldVisible(state),
    customInputVisible: selectCustomPromptLineVisible(state),
    isStopStreamingButtonVisible: selectStopStreamingButtonVisible(state),
    chatWidthBreakpoint: state.view.chatWidthBreakpoint,
    prompt: state.view.prompt,
    ...selectInputUploadAndStreamingFields(state),
  };
}

export class ShellLifecycle {
  private connected = false;
  private registered = false;
  private generation = 0;
  private targets?: ShellLayoutTargets;
  private releases: (() => void)[] = [];
  private releaseResize?: () => void;
  private releaseMobile?: () => void;
  private releaseKeyboard?: () => void;
  private mobileEnabled?: boolean;
  private transformIcon?: ShellLayoutInputs['header']['transformIcon'];
  private styleInputs?: unknown[];
  /** Whether the home screen showed at the last loaded render. */
  private homeScreenShown?: boolean;
  private hadComposerFocus = false;
  private focusFrame?: number;
  private renderedPromptLine?: boolean;
  private moveComposerFocus = false;
  private customHeaderPresent?: boolean;
  private restoreDraft = false;
  private warnedCustomHeader = false;
  private inputHandle?: InputFunctions;
  private previousInputProps?: InputProps;
  private pendingUploads?: AppState['assistantInputState']['pendingUploads'];
  private displayUploads?: FileUpload[];
  private errorInputs?: unknown[];
  private uploadErrors?: InputProps['uploadErrors'];
  private previousContent?: ShellContentState;
  private panelsReady = false;
  private previousPanelInputs?: PanelViewInputs;
  private options?: ShellOptions;
  private inputConfig?: ShellInputConfig;
  private readonly initialContentRevision = {};
  private contentRevision: object = this.initialContentRevision;
  readonly inputCallbacks: InputCallbacks;
  readonly humanAgentCallbacks: HumanAgentCallbacks;
  private readonly uploads: ReturnType<typeof createAssistantUploadCallbacks>;
  private readonly window: WindowOpenState;
  readonly panelCallbacks: PanelCompositionCallbacks;
  readonly mainWindow: MainWindowFunctions;
  private readonly appWindow: AppWindowHandle;

  constructor(
    readonly viewState: ChatMountState,
    private invalidate: () => void,
    private getMessages: () => MessagesComponentClass | null,
    private whenReady: () => Promise<boolean>,
    private onContent: (content: ShellContentState) => void,
    private onPanelsReady: () => void
  ) {
    const manager = viewState.serviceManager;
    this.inputCallbacks = new InputCallbacks(manager, () =>
      this.getMessages()?.doAutoScroll()
    );
    this.humanAgentCallbacks = new HumanAgentCallbacks(viewState);
    this.uploads = createAssistantUploadCallbacks(manager);
    this.window = new WindowOpenState(
      this.windowOptions(),
      () => this.targets?.widget ?? null
    );
    this.mainWindow = {
      requestFocus: this.requestFocus,
      doAutoScroll: (options) => this.getMessages()?.doAutoScroll(options),
      doScrollToMessage: (id, animate = true) =>
        this.getMessages()?.doScrollToMessage(id, animate),
      getMessagesScrollBottom: () =>
        this.getMessages()?.getContainerScrollBottom() ?? 0,
    };
    const whenMainWindowOpen =
      <T>(request: () => T, closed: T) =>
      (): T => {
        try {
          if (
            chatStore(manager).getState().view.persistedToBrowserStorage
              .viewState.mainWindow
          ) {
            return request();
          }
        } catch (error) {
          consoleError('An error occurred in App.requestFocus', error);
        }
        return closed;
      };
    this.appWindow = {
      requestFocus: whenMainWindowOpen(
        () => requestFocusResult(this.focusTarget()),
        Promise.resolve(false)
      ),
      requestAutomaticFocus: whenMainWindowOpen(
        () => this.requestAutomaticFocus(),
        undefined
      ),
    };
    this.panelCallbacks = {
      ...createPanelCallbacks(this.requestAutomaticFocus),
      onClose: this.inputCallbacks.onClose,
      onRestart: this.inputCallbacks.onRestart,
      onToggleHomeScreen: this.inputCallbacks.onToggleHomeScreen,
      onAcceptDisclaimer: this.inputCallbacks.onAcceptDisclaimer,
      answerPrompt: (id, choice) =>
        answerPrompt(chatStore(manager), id, choice),
      fireCustomPanelEvent: (type) => {
        fireUserEvent(manager, { type });
      },
      resetCustomPanelOptions: () => {
        manager.store.dispatch(
          viewActions.setCustomPanelConfigOptions(
            DEFAULT_CUSTOM_PANEL_CONFIG_OPTIONS
          )
        );
      },
      closeCustomPanel: () => {
        manager.store.dispatch(viewActions.setCustomPanelOpen(false));
      },
      closeResponsePanel: () => {
        manager.store.dispatch(viewActions.setResponsePanelIsOpen(false));
      },
      clearResponsePanelContent: () => {
        manager.store.dispatch(
          viewActions.setResponsePanelContent(null, false)
        );
      },
      closeIFramePanel: () => {
        manager.store.dispatch(viewActions.closeIFramePanel());
      },
      closeViewSourcePanel: () => {
        manager.store.dispatch(viewActions.setViewSourcePanelIsOpen(false));
      },
      closeHistoryPanel: () => {
        manager.store.dispatch(viewActions.setHistoryPanelOpen(false));
      },
      updateScreenShareRequest: (state) => {
        manager.humanAgentService?.screenShareUpdateRequestState(state);
      },
      announce: (text) => viewState.announcer.announce(text),
    };
  }

  configure(
    options: ShellOptions,
    inputConfig: ShellInputConfig,
    contentRevision?: object,
    transformIcon?: ShellLayoutInputs['header']['transformIcon']
  ) {
    this.options = options;
    this.transformIcon = transformIcon;
    this.inputConfig = inputConfig;
    this.contentRevision = contentRevision ?? this.initialContentRevision;
  }

  /**
   * Starts window state stopped by `disconnectWindowState`. Before this owner
   * connects it does nothing: `connect` starts window state itself.
   */
  connectWindowState() {
    if (this.connected) {
      this.window.connect();
    }
  }

  /**
   * Stops window state until the next connect: cancels its close work. A
   * hydration focus frame still pending runs without moving focus, and the
   * next connect takes no hydration focus.
   */
  disconnectWindowState() {
    this.window.disconnect();
  }

  /** Forgets delivered content, so the next layout offers it again. */
  forgetContent() {
    this.previousContent = undefined;
  }

  publishHandles() {
    const { viewState } = this;
    viewState.setShellHandle('mainWindow', this.mainWindow);
    viewState.setShellHandle('appWindow', this.appWindow);
    viewState.setShellHandle('ariaAnnouncer', viewState.announcer.announce);
    announcerOwners.set(viewState, this);
    this.registered = true;
  }

  /**
   * Starts window state, style and layout work. A failed shell connects with
   * `publish` false: its error view stays styled and follows the window state,
   * but it owns no handles.
   */
  connect(publish = true) {
    if (this.connected) {
      return;
    }
    this.connected = true;
    if (publish) {
      this.publishHandles();
    }
    const manager = this.viewState.serviceManager;
    this.releases.push(this.window.subscribe(this.invalidate));
    this.window.connect();
    const trackFocus = () => {
      this.hadComposerFocus = composerHasFocus(manager);
    };
    document.addEventListener('focusin', trackFocus, true);
    this.releases.push(() =>
      document.removeEventListener('focusin', trackFocus, true)
    );
    // The custom prompt line's presence arrives from React through
    // `options.customPromptLinePresent`; only the header is observed here.
    this.releases.push(
      observeWriteableElementPresence(
        writeableElementsOf(manager)[WriteableElementName.CUSTOM_HEADER],
        (present) => {
          const previous = this.customHeaderPresent;
          this.customHeaderPresent = present;
          if (previous !== present) {
            this.invalidate();
          }
        }
      )
    );
  }

  update() {
    if (this.connected) {
      this.window.update(this.windowOptions());
    }
  }

  private windowOptions() {
    const state = chatStore(this.viewState.serviceManager).getState();
    return {
      viewStateMainWindow:
        state.view.persistedToBrowserStorage.viewState.mainWindow,
      isHydrated: state.isHydrated,
      useCustomHostElement: Boolean(this.options?.hostElement),
      initialViewChangeComplete: state.view.initialViewChangeComplete,
      // A mount that took over a running chat takes no page-load focus.
      takeFocusOnPageLoad:
        !state.view.isAdoptedMount &&
        (state.config.public.shouldTakeFocusIfOpensAutomatically ?? true),
      requestFocus: this.requestReadyFocus,
    };
  }

  /**
   * Moves focus for an automatic change, such as a panel opening. Skipped
   * during the page-load open when the host turned that focus off.
   */
  readonly requestAutomaticFocus = () => {
    if (this.window.allowsAutomaticFocus()) {
      this.requestFocus();
    }
  };

  /**
   * The home screen's Return to conversation. Its button leaves with the home
   * screen, so focus moves the way a reopen moves it once the shell is ready.
   * The header shares the plain toggle and keeps its own focus.
   */
  private readonly returnToConversation = () => {
    this.inputCallbacks.onToggleHomeScreen();
    this.requestReadyFocus();
  };
  readonly requestReadyFocus = () => {
    // Window state outlives a content hide, so a hydration frame can land
    // here while hidden. Drop it; a later show takes no focus.
    if (!this.connected) {
      return;
    }
    const generation = this.generation;
    void this.whenReady().then((ready) => {
      if (ready && this.connected && generation === this.generation) {
        this.requestFocus();
      }
    });
  };
  /**
   * Where focus belongs: the open panel on top, then the workspace when it
   * covers the input as a panel, else the input. On a phone the input is
   * never the target, since focusing it opens the on-screen keyboard.
   */
  private focusTarget(): FocusTarget | null {
    const manager = this.viewState.serviceManager;
    const panels = this.targets?.panels;
    const active = panels?.activePanel();
    if (active) {
      return panels.panelFocusTarget(active);
    }
    const workspace = this.coveringWorkspaceTarget();
    if (workspace) {
      return workspace;
    }
    if (IS_MOBILE) {
      return null;
    }
    return {
      focus: () => requestComposerFocus(manager),
      hasFocus: () => composerHasFocus(manager),
    };
  }
  /**
   * The open workspace's first control, when the workspace shows as a panel
   * over the messages and input. Beside them, the input stays the target.
   */
  private coveringWorkspaceTarget(): FocusTarget | null {
    const targets = this.targets;
    const workspace = targets?.widget?.querySelector<HTMLElement>(
      ':scope > [slot="workspace"]'
    );
    const covered = targets?.input ?? targets?.messages;
    if (
      !workspace ||
      !covered ||
      !chatStore(this.viewState.serviceManager).getState().view
        .workspacePanelState.isOpen ||
      !isInertInFlatTree(covered) ||
      isInertInFlatTree(workspace)
    ) {
      return null;
    }
    return {
      focus: () => focusOnFirstFocusableElement(workspace),
      // Host content is slotted in, so follow the flat tree.
      hasFocus: () => composedContains(workspace, getDeepActiveElement()),
    };
  }
  readonly requestFocus = () => requestChatFocus(this.focusTarget());
  private panelShown?: {
    intl: IntlShape;
    format: (panelName: string) => string;
  };
  /**
   * Names a panel that shows again after a cover closes. Kept per formatter,
   * so the shell's property changes only when the language does.
   */
  private panelShownFormatter(intl: IntlShape) {
    if (this.panelShown?.intl !== intl) {
      this.panelShown = {
        intl,
        format: (panelName) =>
          intl.formatMessage({ id: 'panel_shown' }, { panelName }),
      };
    }
    return this.panelShown.format;
  }
  readonly requestInputFocus = () => {
    const manager = this.viewState.serviceManager;
    focusInput(
      humanAgentDisplayStateOf(manager.instance.state.get().humanAgent),
      () => this.getMessages()?.requestHumanAgentBannerFocus(),
      () => requestComposerFocus(manager)
    );
  };
  private readonly sendFromInput = (
    text: string,
    displayContent?: JSONContent
  ) =>
    this.inputCallbacks.onSendInput(
      text,
      this.derived(chatStore(this.viewState.serviceManager).getState())
        .showHomeScreen
        ? MessageSendSource.HOME_SCREEN_INPUT
        : MessageSendSource.MESSAGE_INPUT,
      undefined,
      displayContent
    );
  private readonly filesForAgent = (uploads: FileUpload[]) => {
    const manager = this.viewState.serviceManager;
    const state = chatStore(manager).getState();
    this.humanAgentCallbacks.onFilesSelectedForUpload(
      uploads,
      humanAgentDisplayStateOf(manager.instance.state.get().humanAgent)
        .isConnectingOrConnected,
      selectInputUploadAndStreamingFields(state).allowMultipleFileUploads,
      this.requestInputFocus
    );
  };
  setInputHandle(handle: InputFunctions | null) {
    const { viewState } = this;
    if (handle || viewState.inputComponent === this.inputHandle) {
      viewState.setShellHandle('inputComponent', handle);
    }
    this.inputHandle = handle;
  }
  private derived(state: AppState) {
    return getDerivedState(
      {
        publicConfig: state.config.public,
        persistedToBrowserStorage: joinPersistedState(
          state.persistedToBrowserStorage,
          state.view.persistedToBrowserStorage
        ),
        // The view's own counter, not the deprecated public field (#2695).
        isHydratingCounter: state.view.isHydratingCounter,
        catastrophicErrorType: state.view.catastrophicErrorType,
        viewStateMainWindow:
          state.view.persistedToBrowserStorage.viewState.mainWindow,
      },
      isBrowser() ? window.location.hostname : 'localhost'
    );
  }
  createLayout(): ShellLayoutInputs | undefined {
    if (!this.options || !this.inputConfig) {
      return undefined;
    }
    const serviceManager = this.viewState.serviceManager;
    const state = chatStore(serviceManager).getState();
    const { hosts, hostElement, writeableElementsPresentKeys } = this.options;
    const { languagePack, isHydrated } = state;
    const {
      workspacePanelState,
      historyPanelState,
      customPanelState,
      responsePanelState,
      iFramePanelState,
      viewSourcePanelState,
      catastrophicErrorPanelState,
      chatWidthBreakpoint,
    } = state.view;
    const {
      themeWithDefaults: theme,
      layout,
      launcher,
      header,
    } = state.view.derivedConfig;
    const publicConfig = state.config.public;
    const intl = this.viewState.getSnapshot().intl;
    const namespaceName = serviceManager.namespace.originalName;
    const regionLabel = intl.formatMessage(
      {
        id: namespaceName
          ? 'window_ariaChatRegionNamespace'
          : 'window_ariaChatRegion',
      },
      { namespace: namespaceName }
    );
    const dir = isBrowser() ? document.dir || 'auto' : 'auto';
    const useCustomHostElement = Boolean(hostElement);
    const { open, closing } = this.window.getSnapshot();
    const inputFields = selectInputUploadAndStreamingFields(state);
    const { humanAgent } = this.viewState.serviceManager.instance.state.get();
    const agentDisplayState = humanAgentDisplayStateOf(humanAgent);
    const isInputReadonly = selectInputIsReadonly(state);
    const isInputFieldVisible = selectInputFieldVisible(state);
    const isStopStreamingButtonVisible =
      selectStopStreamingButtonVisible(state);
    const {
      showDisclaimer,
      showHomeScreen,
      shouldShowHydrationPanel,
      isHydratingComplete,
    } = this.derived(state);
    const showLauncher =
      launcher.isOn && state.view.persistedToBrowserStorage.viewState.launcher;
    const inputIsVisible = selectCustomPromptLineVisible(state);
    const { customPromptLinePresent } = this.options;
    const customHeaderPresent =
      this.customHeaderPresent ??
      hasMeaningfulContent(
        writeableElementsOf(serviceManager)[WriteableElementName.CUSTOM_HEADER]
      );
    if (customPromptLinePresent) {
      this.restoreDraft = true;
    }
    // Move focus only once the layout actually swaps composers.
    if (
      this.renderedPromptLine !== undefined &&
      this.renderedPromptLine !== customPromptLinePresent &&
      this.hadComposerFocus
    ) {
      this.moveComposerFocus = true;
    }
    this.renderedPromptLine = customPromptLinePresent;
    const restoreDraft = { current: this.restoreDraft };
    const {
      onSendInput,
      onStopStreaming,
      onRestart,
      onClose,
      onToggleHomeScreen,
    } = this.inputCallbacks;
    const requestInputFocus = this.requestInputFocus;
    const onSendInputFromInput = this.sendFromInput;
    const onUserTyping = this.humanAgentCallbacks.onUserTyping;
    const onFilesSelectedForUpload = this.filesForAgent;
    const { onAssistantFilesSelectedForUpload, onRemoveAssistantUpload } =
      this.uploads;
    const uploadConfig = publicConfig.upload;
    const isAssistantUploadEnabled =
      uploadConfig?.isOn === true &&
      Boolean(uploadConfig.onFileUpload) &&
      !agentDisplayState.isConnectingOrConnected;
    if (this.pendingUploads !== inputFields.pendingUploads) {
      this.pendingUploads = inputFields.pendingUploads;
      this.displayUploads = inputFields.pendingUploads.map(
        (u: TrackedUpload) => ({
          id: u.id,
          file: u.file,
          status:
            u.status === 'uploading'
              ? FileStatusValue.UPLOADING
              : FileStatusValue.EDIT,
          isError: u.status === 'error',
          errorMessage: u.errorMessage,
        })
      );
    }
    const assistantPendingUploadsForDisplay = this.displayUploads;
    const assistantUploadButtonDisabled =
      isAssistantUploadEnabled &&
      uploadConfig?.maxFiles !== undefined &&
      inputFields.pendingUploads.length >= uploadConfig.maxFiles;
    const humanAgentUploadButtonDisabled =
      isUploadButtonDisabled(
        inputFields.files?.length ?? 0,
        Boolean(humanAgent.isUploadingFile),
        inputFields.allowMultipleFileUploads
      ) ||
      (inputFields.maxFiles !== undefined &&
        inputFields.files.length >= inputFields.maxFiles);
    const errorInputs = [
      inputFields.files,
      inputFields.pendingUploads,
      isAssistantUploadEnabled,
      intl,
      languagePack.fileSharing_uploadErrorRecovery,
    ];
    if (!this.errorInputs || !shallowEqual(errorInputs, this.errorInputs)) {
      this.errorInputs = errorInputs;
      // With the attach button off, only the host's own control adds files (messaging.addFile),
      // so the input has nothing to remove and the host shows the failure itself.
      const recoveryText = languagePack.fileSharing_uploadErrorRecovery;
      const errors = [
        ...inputFields.files.filter((upload) => upload.isError),
        ...(isAssistantUploadEnabled ? inputFields.pendingUploads : []).filter(
          (upload) => upload.status === 'error'
        ),
      ].map((upload) => toUploadError(upload, intl, recoveryText));
      errors.sort((a, b) =>
        a.filename.localeCompare(b.filename, undefined, { sensitivity: 'base' })
      );
      this.uploadErrors = errors.length ? errors : undefined;
    }
    const inputUploadErrors = this.uploadErrors;
    const inputError = publicConfig.input?.error;
    const inputDisabled = shouldDisableInput(
      isInputReadonly,
      selectInputIsDisabled(state),
      agentDisplayState.disableInput
    );
    const headerConfigOverride =
      publicConfig.history?.isOn &&
      historyPanelState.isMobile &&
      (publicConfig.history?.showMobileMenu ?? true) &&
      !customHeaderPresent
        ? {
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
                  serviceManager.store.dispatch(
                    viewActions.setHistoryPanelOpen(true)
                  );
                },
              },
              ...(header?.menuOptions || []),
            ],
          }
        : undefined;
    const nextInputs: PanelViewInputs = {
      prompt: state.view.prompt,
      showScreenShareRequest: state.humanAgentState.showScreenShareRequest,
      isHydratingComplete,
      shouldShowHydrationPanel,
      isHomeScreenActive: showHomeScreen,
      customPanelState,
      historyPanelState,
      showDisclaimer,
      responsePanelState,
      responseHasMessage: Boolean(
        state.allMessagesByID[
          responsePanelState.localMessageItem?.fullMessageID
        ]
      ),
      iFramePanelState,
      viewSourcePanelState,
      isInputReadonly,
      catastrophicErrorPanelState,
      contentRevision: this.contentRevision,
    };
    const inputs =
      this.previousPanelInputs &&
      shallowEqual(this.previousPanelInputs, nextInputs)
        ? this.previousPanelInputs
        : nextInputs;
    this.previousPanelInputs = inputs;
    const panels: ShellLayoutInputs['panels'] = {
      inputs,
      callbacks: this.panelCallbacks,
      hosts,
      transformHeaderIcon: this.transformIcon,
      onTargetsReady: this.onPanelsReady,
    };
    const content = {
      nativePanelsReady: this.panelsReady,
      inputs,
      callbacks: this.panelCallbacks,
      requestFocus: this.requestFocus,
      requestInputFocus: this.requestInputFocus,
      showConfirmEndChat: this.humanAgentCallbacks.showConfirmEndChat,
    };
    if (!this.previousContent || !shallowEqual(this.previousContent, content)) {
      this.previousContent = content;
      this.onContent(content);
    }
    const inputSnapshot: InputProps = {
      restoreDraft: restoreDraft.current,
      disableInput: inputDisabled,
      disableSend: shouldDisableSend(inputDisabled, isHydrated),
      isInputVisible: isInputFieldVisible,
      onSendInput: onSendInputFromInput,
      onStopStreaming,
      onUserTyping,
      showUploadButton:
        inputFields.allowFileUploads || isAssistantUploadEnabled,
      disableUploadButton: inputFields.allowFileUploads
        ? humanAgentUploadButtonDisabled
        : assistantUploadButtonDisabled,
      allowedFileUploadTypes: inputFields.allowFileUploads
        ? inputFields.allowedFileUploadTypes
        : uploadConfig?.accept,
      allowMultipleFileUploads: inputFields.allowFileUploads
        ? inputFields.allowMultipleFileUploads
        : uploadConfig?.maxFiles === undefined || uploadConfig.maxFiles > 1,
      maxFileSizeBytes: inputFields.allowFileUploads
        ? inputFields.maxFileSizeBytes
        : uploadConfig?.maxFileSizeBytes,
      maxFiles: inputFields.allowFileUploads
        ? inputFields.maxFiles
        : uploadConfig?.maxFiles,
      pendingUploads: inputFields.allowFileUploads
        ? inputFields.files
        : assistantPendingUploadsForDisplay,
      onFilesSelectedForUpload: inputFields.allowFileUploads
        ? onFilesSelectedForUpload
        : onAssistantFilesSelectedForUpload,
      onRemoveFile:
        isAssistantUploadEnabled && !inputFields.allowFileUploads
          ? onRemoveAssistantUpload
          : undefined,
      placeholder: languagePack[agentDisplayState.inputPlaceholderKey],
      isStopStreamingButtonVisible,
      isStopStreamingButtonDisabled:
        inputFields.stopStreamingButtonState.isDisabled ||
        inputFields.stopStreamingButtonState.isMetadataDisabled,
      maxInputChars: publicConfig.input?.maxInputCharacters,
      trackInputState: true,
      rounded:
        chatWidthBreakpoint === ChatWidthBreakpoint.WIDE &&
        layout.hasContentMaxWidth &&
        (!IS_PHONE_IN_PORTRAIT_MODE ||
          !!publicConfig.disableCustomElementMobileEnhancements),
      error: inputError,
      uploadErrors: inputUploadErrors,
    };
    if (
      !this.previousInputProps ||
      !shallowEqual(this.previousInputProps, inputSnapshot)
    ) {
      this.previousInputProps = inputSnapshot;
    }
    const inputProps = this.previousInputProps;
    const inputConfig = this.inputConfig;
    const shellLayout: ShellLayoutInputs = {
      container: {
        className: cx(
          'cds-aichat--container--render',
          getThemeClassNames(theme),
          {
            'cds-aichat--container-disable-mobile-enhancements':
              hostElement &&
              publicConfig.disableCustomElementMobileEnhancements,
            'cds-aichat--is-phone':
              IS_PHONE && !publicConfig.disableCustomElementMobileEnhancements,
            'cds-aichat--is-phone-portrait-mode':
              IS_PHONE_IN_PORTRAIT_MODE &&
              !publicConfig.disableCustomElementMobileEnhancements,
          }
        ),
        theme: theme.derivedCarbonTheme,
        dir,
        namespace: namespaceName,
        label: regionLabel,
      },
      layer: {
        className: cx('cds-aichat--widget__layer', {
          'cds-aichat--widget__layer--hidden': !open,
        }),
        level:
          theme.derivedCarbonTheme === CarbonTheme.G10 ||
          theme.derivedCarbonTheme === CarbonTheme.G100
            ? 1
            : 0,
      },
      shell: {
        className: cx('cds-aichat--widget', {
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
        }),
        onPanelFocusFallback: requestInputFocus,
        props: {
          aiEnabled: theme.aiEnabled,
          showFrame: layout?.showFrame,
          cornerAll:
            theme.corners.startStart === theme.corners.startEnd &&
            theme.corners.startStart === theme.corners.endStart &&
            theme.corners.startStart === theme.corners.endEnd
              ? theme.corners.startStart
              : undefined,
          cornerStartStart: theme.corners.startStart,
          cornerStartEnd: theme.corners.startEnd,
          cornerEndStart: theme.corners.endStart,
          cornerEndEnd: theme.corners.endEnd,
          contentMaxWidth: layout.hasContentMaxWidth,
          showWorkspace: workspacePanelState.isOpen,
          focusWorkspaceOnOpen: Boolean(workspacePanelState.focusOnOpen),
          workspaceLocation: workspacePanelState.options.preferredLocation,
          showHistory:
            (publicConfig.history?.isOn ?? false) && historyPanelState.isOpen,
          workspaceAriaLabel: languagePack.aria_workspaceRegion,
          historyAriaLabel: languagePack.aria_historyRegion,
          messagesAriaLabel: languagePack.aria_messagesRegion,
          panelOpenedAnnouncement: languagePack.panel_opened,
          panelClosedAnnouncement: languagePack.panel_closed,
          formatPanelShownAnnouncement: this.panelShownFormatter(intl),
          workspaceOpenedAnnouncement: workspacePanelState.options.title
            ? intl.formatMessage(
                { id: 'workspace_opened' },
                { title: workspacePanelState.options.title }
              )
            : languagePack.workspace_opened_no_title,
          workspaceClosedAnnouncement: languagePack.workspace_closed,
          historyShownAnnouncement: languagePack.history_shown,
          historyHiddenAnnouncement: languagePack.history_hidden,
        },
      },
      panels,
      header:
        !customHeaderPresent && (header?.isOn || headerConfigOverride?.isOn)
          ? {
              onClose,
              onRestart,
              onToggleHomeScreen,
              isHomeScreenActive: showHomeScreen,
              headerConfigOverride,
              transformIcon: this.transformIcon,
            }
          : undefined,
      showHomeScreen,
      home: {
        isHydrated: true,
        onSendInput,
        onToggleHomeScreen: this.returnToConversation,
      },
      input: !customPromptLinePresent
        ? {
            inputProps,
            contentOwner: hosts.autocompleteContent,
            ...inputConfig,
          }
        : undefined,
      writeables: {
        suffix: serviceManager.namespace.suffix,
        showHomeScreen,
        writeableElementsPresentKeys,
        inputIsVisible,
        hasContentMaxWidth: header.hasContentMaxWidth ?? false,
        headerIsOn: header.isOn ?? true,
      },
      showLauncher,
    };
    return shellLayout;
  }

  markPanelsReady() {
    if (!this.panelsReady) {
      this.panelsReady = true;
      this.invalidate();
    }
  }

  attach(targets: ShellLayoutTargets) {
    // Also rebind when nothing is held: a disconnect releases the bindings,
    // and an update while detached may already have stored these targets.
    const changed =
      !this.releaseResize ||
      this.targets?.container !== targets.container ||
      this.targets?.widget !== targets.widget;
    this.targets = targets;
    if (!this.connected) {
      return;
    }
    if (changed) {
      this.releaseResize?.();
      this.releaseResize = observeResize(targets.widget, () => {
        if (!this.connected || this.targets?.widget !== targets.widget) {
          return;
        }
        const manager = this.viewState.serviceManager;
        const width = targets.widget.offsetWidth;
        manager.store.dispatch(viewActions.setViewValue('chatWidth', width));
        manager.store.dispatch(
          viewActions.setViewValue('chatHeight', targets.widget.offsetHeight)
        );
        manager.store.dispatch(
          viewActions.setViewValue(
            'chatWidthBreakpoint',
            calculateChatWidthBreakpoint(width)
          )
        );
        updateHistoryMobileDetection(
          {
            container: targets.widget,
            useCustomHostElement: Boolean(this.options?.hostElement),
            serviceManager: manager,
          },
          width
        );
      });
      let id = targets.widget.getAttribute(SCROLLBAR_WIDTH_ATTR);
      if (!id) {
        id = `widget-${++scrollbarWidthCounter}`;
        targets.widget.setAttribute(SCROLLBAR_WIDTH_ATTR, id);
      }
      const root = targets.widget.getRootNode();
      if (root instanceof Document || root instanceof ShadowRoot) {
        adoptOnRoot(root);
      }
      setVarsForSelector(`[${SCROLLBAR_WIDTH_ATTR}="${id}"]`, {
        '--cds-aichat-scrollbar-width': `${SCROLLBAR_WIDTH()}px`,
      });
    }
    this.updateDOM(changed);
    if (this.moveComposerFocus) {
      this.moveComposerFocus = false;
      if (this.focusFrame !== undefined) {
        cancelAnimationFrame(this.focusFrame);
      }
      const manager = this.viewState.serviceManager;
      this.focusFrame = requestAnimationFrame(() => {
        this.focusFrame = undefined;
        if (!this.connected || !this.hadComposerFocus) {
          return;
        }
        // The restored built-in input accepts focus once it is ready. Move
        // focus only if the user has not focused something else meanwhile;
        // removing the old composer fires no focusin, so the flag survives.
        const generation = this.generation;
        void this.whenReady().then((ready) => {
          if (
            ready &&
            this.connected &&
            generation === this.generation &&
            this.hadComposerFocus
          ) {
            requestComposerFocus(manager);
          }
        });
      });
    }
  }

  private updateDOM(changed: boolean) {
    const state = chatStore(this.viewState.serviceManager).getState();
    const container = this.targets?.container;
    if (!container || !this.options) {
      return;
    }
    const config = state.config.public;
    const enabled = IS_PHONE && !config.disableCustomElementMobileEnhancements;
    if (changed || this.mobileEnabled !== enabled) {
      this.releaseMobile?.();
      this.mobileEnabled = enabled;
      this.releaseMobile = connectMobileViewportLayout(enabled, container, 4);
    }
    const styleInputs = [
      container,
      this.options.hostElement,
      state.view.derivedConfig.cssVariableOverrides,
    ];
    if (!this.styleInputs || !shallowEqual(this.styleInputs, styleInputs)) {
      this.styleInputs = styleInputs;
      injectStyles({
        container,
        hostElement: this.options.hostElement,
        cssVariableOverrideString: convertCSSVariablesToString(
          state.view.derivedConfig.cssVariableOverrides
        ),
        appStyles: styles,
        applicationStylesheet,
        cssVariableOverrideStylesheet,
      });
    }
    const active = state.view.persistedToBrowserStorage.viewState.mainWindow;
    if (!active || changed) {
      this.releaseKeyboard?.();
      this.releaseKeyboard = undefined;
    }
    if (active && !this.releaseKeyboard) {
      container.addEventListener('keydown', this.handleKeyDown);
      this.releaseKeyboard = () =>
        container.removeEventListener('keydown', this.handleKeyDown);
    }
    // Announces the home screen only when it shows or hides. The first loaded
    // render has nothing to compare with, so it announces only a shown home
    // screen. Nothing is recorded while unhydrated, so a load after a restart
    // compares with the home screen before it.
    if (state.isHydrated) {
      const shown = Boolean(this.derived(state).showHomeScreen);
      if (shown !== this.homeScreenShown) {
        const seenBefore = this.homeScreenShown !== undefined;
        this.homeScreenShown = shown;
        if (shown) {
          this.viewState.announcer.announce(
            state.languagePack.homeScreen_shown
          );
        } else if (seenBefore) {
          this.viewState.announcer.announce(
            state.languagePack.homeScreen_hidden
          );
        }
      }
    }
    if (
      this.customHeaderPresent &&
      config.history?.isOn &&
      state.view.historyPanelState.isMobile &&
      !this.warnedCustomHeader &&
      isEnableDebugLog()
    ) {
      this.warnedCustomHeader = true;
      consoleWarn(
        'CUSTOM_HEADER is present while the history panel is in its mobile layout. The built-in mobile history menu no longer renders; supply your own controls. See docs/CustomHistory.md.'
      );
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    const manager = this.viewState.serviceManager;
    const shortcut =
      chatStore(manager).getState().view.derivedConfig.keyboardShortcuts
        .messageFocusToggle;
    if (shortcut.isOn && matchesShortcut(event, shortcut)) {
      let focused = false;
      if (composerHasFocus(manager)) {
        const messages = this.getMessages();
        if (messages) {
          messages.requestFocusOnFirstItemOfLastMessage();
          focused = true;
        }
      } else {
        focused = requestComposerFocus(manager);
      }
      if (focused) {
        event.preventDefault();
        event.stopPropagation();
      }
    } else if (event.key === 'Escape') {
      const active = getDeepActiveElement();
      const container = this.targets?.container;
      if (composerHasFocus(manager)) {
        requestComposerFocus(manager);
      } else if (
        active &&
        (container
          ?.querySelector('.cds-aichat--messages__wrapper')
          ?.contains(active) ||
          container?.querySelector('.cds-aichat--messages')?.contains(active))
      ) {
        if (requestComposerFocus(manager)) {
          event.preventDefault();
        }
      }
    }
  };

  /**
   * After a native render failure: gives up this owner's handles, input
   * handle and pending focus work. Window state, styles, resize and mobile
   * bindings keep serving the error view until a real detach.
   */
  releaseForFailure() {
    this.releaseRegistrations();
    this.setInputHandle(null);
  }

  private releaseRegistrations() {
    this.registered = false;
    this.generation += 1;
    if (this.focusFrame !== undefined) {
      cancelAnimationFrame(this.focusFrame);
    }
    this.focusFrame = undefined;
    this.moveComposerFocus = false;
    const { viewState } = this;
    if (viewState.mainWindow === this.mainWindow) {
      viewState.setShellHandle('mainWindow', undefined);
    }
    if (viewState.appWindow === this.appWindow) {
      viewState.setShellHandle('appWindow', undefined);
    }
    if (announcerOwners.get(viewState) === this) {
      announcerOwners.delete(viewState);
      if (viewState.ariaAnnouncer === viewState.announcer.announce) {
        viewState.setShellHandle('ariaAnnouncer', undefined);
      }
    }
  }

  /**
   * Stops this owner's work and gives up its handles. With `keepInput`, the
   * input's handle stays published: React hid the content, but the input is
   * still rendered, so the public input API keeps reaching it. Window state
   * keeps running too, so showing the content again is not a reopen;
   * `disconnectWindowState` stops it.
   */
  disconnect(keepInput = false) {
    // A hidden shell kept its input handle and window state; retiring it
    // later must drop both.
    if (!keepInput) {
      this.setInputHandle(null);
      this.window.disconnect();
    }
    if (!this.connected && !this.registered) {
      return;
    }
    this.connected = false;
    this.releaseRegistrations();
    this.inputCallbacks.disconnect();
    this.releases
      .splice(0)
      .reverse()
      .forEach((release) => release());
    this.releaseResize?.();
    this.releaseResize = undefined;
    this.releaseMobile?.();
    this.releaseMobile = undefined;
    this.releaseKeyboard?.();
    this.releaseKeyboard = undefined;
    this.renderedPromptLine = undefined;
    this.styleInputs = undefined;
    this.targets = undefined;
  }
}
