/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { AppStore } from '../store/appStore';
import { IntlShape } from '../utils/i18n';
import type { AriaAnnouncerFunctionType } from './ariaAnnouncer';

import { EventBus } from '../events/EventBus';
import { AppState } from '../../types/state/AppState';
import { HumanAgentService } from './haa/HumanAgentService';
import { CustomPanelManager } from './CustomPanelManager';
import { HistoryService } from './HistoryService';
import { MessageUpsertCoordinator } from './messaging/inbound/MessageUpsertCoordinator';
import MessageService from './messaging/MessageService';
import { NamespaceService } from './NamespaceService';
import { ThemeWatcherService } from './ThemeWatcherService';
import { UserSessionStorageService } from './UserSessionStorageService';
import { ChatInstance } from '../../types/instance/ChatInstance';
import { WriteableElements } from '../../types/instance/WriteableElements';
import { BusEvent } from '../../types/events/eventBusTypes';
import type { MainWindowFunctions } from '../../types/utilities/MainWindowFunctions';
import { ChatInstanceService } from './ChatInstanceService';
import { ChunkProcessingService } from './messaging/inbound/ChunkProcessingService';
import { HydrationService } from './HydrationService';
import { InputActionsService } from './InputActionsService';
import { PublicStateService } from './PublicStateService';
import { MessageCoordinator } from './messaging/MessageCoordinator';
import { ReceiveService } from './messaging/inbound/ReceiveService';
import { SlotEventService } from './messaging/presentation/SlotEventService';
import { SendService } from './messaging/outbound/SendService';
import { StreamAnnouncerService } from './messaging/presentation/StreamAnnouncerService';
import { ViewService } from './ViewService';
import { HasRequestFocus } from '../../types/utilities/HasRequestFocus';
import type { InputFunctions } from '../utils/inputTypes';

interface UserDefinedElementRegistryItem {
  slotName: string;
}

/**
 * This is a global class responsible for managing and providing access to references of "services" in the application.
 * Services should not hold references to each other but rather should always use the service manager to access
 * other services. This will allow for services to be created lazily and to support circular dependencies.
 */

class ServiceManager {
  /**
   * The current instance of the Carbon AI Chat.
   */
  instance: ChatInstance;

  /**
   * The current instance of the {@link MainWindow} component. This value is not set until the window is mounted.
   */
  mainWindow: MainWindowFunctions;

  /**
   * The current instance of the {@link App} component. This value is not set until app is mounted.
   */
  appWindow: HasRequestFocus;

  /**
   * The current instance of the Input component. This value is not set until the input is mounted.
   */
  inputComponent: InputFunctions;

  /**
   * The class used by the client to execute various chat actions.
   */
  actions: ChatInstanceService;

  /**
   * Service handling input field mutations and file uploads.
   */
  inputActionsService: InputActionsService;

  /**
   * Service that tracks and fires stream-start announcements for screen readers.
   */
  streamAnnouncerService: StreamAnnouncerService;

  /**
   * Service that owns the chunk queue and processes incoming streaming chunks.
   */
  chunkProcessingService: ChunkProcessingService;

  /**
   * Service that wires user-defined response elements and fires footer-slot events.
   */
  slotEventService: SlotEventService;

  /**
   * Service that manages chat hydration, session restart, and session destruction.
   */
  hydrationService: HydrationService;

  /**
   * Service that projects store state into the public ChatState snapshot.
   */
  publicStateService: PublicStateService;

  /** Coordinates transient loading, send, stream, and error state. */
  messageCoordinator: MessageCoordinator;

  /**
   * Service that owns the inbound receive path.
   */
  receiveService: ReceiveService;

  /**
   * Service that owns the outbound send path.
   */
  sendService: SendService;

  /**
   * Service that manages view transitions and fires view-change events.
   */
  viewService: ViewService;

  /**
   * The optional custom element for rendering provided in the publicConfig.
   */
  customHostElement: HTMLElement;

  /**
   * The entire wrapping element for the chat that includes styles and render. This is the element that
   * is either appended to the body or the custom element. It includes the main window, and the launcher.
   */
  container: HTMLElement;

  /**
   * The event bus on which events can be fired.
   */
  eventBus: EventBus;

  /**
   * The redux store holding the application state.
   */
  store: AppStore<AppState>;

  /**
   * The message service used to send and receive messages.
   */
  messageService: MessageService;

  /**
   * Engine for {@link ChatInstanceMessaging#upsertMessage}: serializes calls for the
   * same message ID and tracks {@link MessageState} per ID so `addMessage`,
   * `addMessageChunk`, and `upsertMessage` can be mixed without double-firing
   * `pre:receive` / `receive`. {@link messageService} still owns the send / stream /
   * receive arc.
   */
  messageUpsertCoordinator: MessageUpsertCoordinator;

  /**
   * The service to use to connect to a human agent. Note that this value will not be defined if no service desk is
   * enabled.
   */
  humanAgentService: HumanAgentService | undefined;

  /**
   * The service to use to handle conversation history.
   */
  historyService: HistoryService;

  /**
   * This is a registry of the elements that act as the hosts for custom responses. The key of the map is the ID of
   * the message and the value is an object with the Element created by the widget that was provided to event listeners that they
   * can attach their own elements to. These elements are attached to the appropriate React component when rendered. Optionally, this
   * object can also include a slotName for when rendering the element into a slot when shadowRoot is enabled.
   */
  userDefinedElementRegistry: Map<string, UserDefinedElementRegistryItem> =
    new Map();

  /**
   * An object of elements we expose to developers to write to.
   */
  writeableElements: Partial<WriteableElements>;

  /**
   * A service to write and read items in browser storage related to the session.
   */
  userSessionStorageService: UserSessionStorageService;

  /**
   * An object defining the namespace of this Carbon AI Chat and derived properties from that namespace name.
   */
  namespace: NamespaceService;

  /**
   * This is a custom panel manager that currently only fetches 1 custom panel.
   */
  customPanelManager: CustomPanelManager;

  /**
   * Service that watches CSS variables and updates theme when CarbonTheme is not set.
   */
  themeWatcherService: ThemeWatcherService;

  /**
   * Indicates the number of times that a restart has occurred. This can be used by various asynchronous operations to
   * determine if a restart occurred during the operation and if the results should be ignored.
   */
  restartCount = 0;

  /**
   * An instance of the custom I18n formatter that can be used for formatting messages. Components read it through
   * the chat's view state with the useIntl() hook, which follows each new formatter. Set it only with `setIntl`.
   * This replaces the previous react-intl IntlShape.
   */
  intl: IntlShape;

  /**
   * The aria announcer function that can be used to make screen reader announcements.
   * `ShellLifecycle.publishHandles` sets it while the native shell is connected and
   * clears it on release.
   */
  ariaAnnouncer: AriaAnnouncerFunctionType;

  /**
   * As part of the view change work a bug was exposed where someone calling openWindow, closeWindow, or toggleOpen,
   * immediately after calling instance.render(), without waiting for render to finish, would trigger viewChange to
   * throw an error because it was in the middle of changing the view to set the view to the targetViewState and
   * couldn't accept another view change request at that time. The solution is to force the instance.openWindow,
   * instance.closeWindow, and instance.toggleOpen functions to wait for this renderPromise to complete before allowing
   * them to try and trigger a view change. This can be removed from the service manager when the deprecated window
   * methods and events are removed.
   */
  renderPromise: Promise<ChatInstance>;

  /**
   * Convenience functions for firing events on the event bus.
   */
  async fire<T extends BusEvent>(busEvent: T, isCurrent?: () => boolean) {
    return this.eventBus.fire(busEvent, this.instance, isCurrent);
  }

  /**
   * Live ref to the native input's imperative handle. `ChatInput` registers
   * it through `registerInputImperativeHandle` while connected and clears it
   * on release. `InputActionsService` uses it for content writes that must
   * reach the ProseMirror view synchronously (the legacy Redux-driven path
   * cannot dispatch PM transactions).
   */
  private _inputFunctionsRef: InputFunctions | null = null;

  setInputFunctionsRef(ref: InputFunctions | null): void {
    this._inputFunctionsRef = ref;
  }

  getInputFunctionsRef(): InputFunctions | null {
    return this._inputFunctionsRef;
  }
}

export { ServiceManager, UserDefinedElementRegistryItem };
