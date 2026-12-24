/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Whether a particular Carbon AI Chat view is visible or not.
 *
 * @category Instance
 */
export interface ViewState {
  /**
   * Whether the launcher is visible or not.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher.
   */
  launcher: boolean;

  /**
   * Whether the main window is visible or not.
   */
  mainWindow: boolean;
}

/**
 * The different views that can be shown by Carbon AI Chat.
 *
 * @category Instance
 */
export enum ViewType {
  /**
   * The launcher view is used to open the main window.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher. To close the main window, call
   * {@link ChatInstance.changeView} with `{ mainWindow: false }`. That call leaves `launcher` as it
   * was, so it replaces this value only when `launcher.isOn` is `false`: with the built-in
   * launcher on, it closes the window without showing the launcher.
   */
  LAUNCHER = 'launcher',

  /**
   * The main window view is used to ask WA questions and converse with an agent, as well as many other things. The
   * string value is kept camel case to align with the viewState mainWindow property.
   */
  MAIN_WINDOW = 'mainWindow',
}

/**
 * Describes the different panel types that Carbon AI Chat supports.
 *
 * @category Instance
 */
export enum PanelType {
  /**
   * Opens the panel so that it overlays the main chat content.
   */
  DEFAULT = 'default',

  /**
   * Opens the panel in the Workspace layout.
   *
   * On large screens, the panel is placed at the `preferredLocation` (`start` or `end`)
   * and pushes the chat content.
   *
   * On small screens, the panel behaves like `DEFAULT`.
   *
   */
  WORKSPACE = 'workspace',

  /**
   * Opens the history panel.
   *
   * The history panel only appears in the chat panel when
   * config.history.isMobile is true. With `config.history.isOn` off, or
   * with the panel already open, opening it does nothing.
   *
   * `open()` fires {@link BusEventType.HISTORY_PANEL_PRE_OPEN} first, and
   * opens the panel only once its handlers accept. A canceled open resolves
   * with the panel still closed. A handler that throws keeps it closed too,
   * and `open()` rejects with the value it threw. If the panel closes,
   * another open starts, or history turns off while the handlers run,
   * `open()` resolves and this open leaves the panel as it is.
   */
  HISTORY = 'history',
}

export type PanelConfigOptionsByType = {
  [PanelType.DEFAULT]: DefaultCustomPanelConfigOptions;
  [PanelType.WORKSPACE]: WorkspaceCustomPanelConfigOptions;
};

/**
 * This manager handles fetching an instance for manipulating the custom panel.
 *
 * @category Instance
 */
export interface CustomPanels {
  /**
   * Gets a custom panel instance.
   */
  getPanel: (panel?: PanelType) => CustomPanelInstance;
}

/**
 * The custom panel instance for controlling and manipulating a custom panel in Carbon AI Chat.
 *
 * @category Instance
 */
export interface CustomPanelInstance {
  /**
   * The custom panel hostElement. Always `undefined`: no panel sets it.
   *
   * @deprecated Always `undefined`. Write panel content to the panel's writeable element instead
   * ({@link WriteableElementName.CUSTOM_PANEL_ELEMENT}, {@link WriteableElementName.WORKSPACE_PANEL_ELEMENT}, or
   * {@link WriteableElementName.HISTORY_PANEL_ELEMENT}). Removed in 2.0.0.
   */
  hostElement?: HTMLDivElement | undefined;

  /**
   * Opens the custom panel. For the default and workspace panels, the panel's pre-open event runs first and can
   * cancel the open; then the call resolves with nothing changed. A pre-open handler that throws or rejects makes the
   * call reject with the value it threw, also with nothing changed. The call doesn't wait for the open event's
   * handlers.
   *
   * Opening the workspace panel while a workspace is open runs the new `workspace:pre:open` first. Once it accepts,
   * the open workspace closes through its own `workspace:pre:close`; if that cancels or fails, the new workspace
   * doesn't open either.
   *
   * Workspace calls aren't queued. Await each call before making the next to keep its events and data together.
   * Overlapping calls can interleave; closing while a `workspace:pre:open` handler waits doesn't cancel that open.
   *
   * @param options Custom panel options.
   */
  open: (options?: CustomPanelOpenOptions) => Promise<void>;

  /**
   * Closes the custom panel. For the default and workspace panels, the panel's pre-close event runs first and can
   * cancel the close; then the call resolves with the panel still open. A pre-close handler that throws or rejects
   * makes the call reject with the value it threw. A workspace close doesn't wait for a pending open or cancel it.
   * Await the open before closing its workspace.
   */
  close: () => Promise<void>;
}

/**
 * Options that change how the custom panel looks. When a header is shown, it inherits styling and behavior from the
 * configured {@link HeaderConfig} (title, assistant name, AI slug, minimize button style, overflow menu, etc.) unless
 * explicitly overridden below.
 *
 * @category Instance
 *
 * @deprecated Use {@link DefaultCustomPanelConfigOptions} for default panels.
 *
 */
export interface CustomPanelConfigOptions {
  /**
   * The panel title displayed in the custom panel header. Left blank by default which causes the configured chat header
   * title/name to be shown instead. When a back button is visible the inherited header stays on screen above the panel
   * so this title acts like a breadcrumb; when the back button is hidden, the header fills the panel chrome and this
   * title becomes the primary heading within the overlay.
   */
  title?: string;

  /**
   * Indicates if the close/minimize button in the custom panel should be hidden.
   *
   * @deprecated Use {@link DefaultCustomPanelConfigOptions} for default panels.
   */
  hideCloseButton?: boolean;

  /**
   * Indicates if the panel header should be hidden. Hiding the header removes the inherited title, AI slug, minimize
   * button, and back button chrome entirely. Leave this undefined to animate the panel in with the standard header; set
   * it to true when you need a chrome-free experience (for example, when the panel content provides its own close
   * controls or you want the panel to cover the chat header without animating the header into view).
   *
   * @deprecated Use {@link DefaultCustomPanelConfigOptions} for default panels.
   */
  hidePanelHeader?: boolean;

  /**
   * Indicates if the back button in the custom panel should be hidden. When {@link hidePanelHeader} is true, the back
   * button is hidden automatically. When the back button is visible the panel opens beneath the chat header so users
   * can always access the assistant-level header controls while the panel is active.
   */
  hideBackButton?: boolean;

  /**
   * Called when the header's close/minimize button is clicked. By default Carbon AI Chat will run its normal close
   * behavior (which collapses the experience) before this callback fires; set {@link disableDefaultCloseAction} to true
   * if you plan to intercept the event and manage closing yourself. The callback still fires even when the default
   * action is disabled.
   *
   * @deprecated Use {@link DefaultCustomPanelConfigOptions} for default panels.
   */
  onClickClose?: () => void;

  /**
   * Called when the restart button in the header is clicked. Use this to trigger a conversation reset or your own
   * telemetry when the restart control is surfaced.
   *
   * @deprecated Use {@link DefaultCustomPanelConfigOptions} for default panels.
   */
  onClickRestart?: () => void;

  /**
   * Called after the header's back button closes the panel, so you can safely run follow-up logic or analytics once
   * the panel has been dismissed. If a `customPanel:pre:close` handler cancels or fails that close, the panel stays
   * open and this isn't called.
   *
   * @deprecated Use {@link DefaultCustomPanelConfigOptions} for default panels.
   */
  onClickBack?: () => void;

  /**
   * Determines if the panel open/close animation should be turned off.
   */
  disableAnimation?: boolean;

  /**
   * Disables the default action that is taken when the close button is clicked. Normally clicking the close/minimize
   * button will run Carbon AI Chat's standard close routine (after verifying no view change is in progress). Set this
   * to true when you want to keep the experience open or handle closing asynchronously; you'll need to perform the
   * desired close work inside {@link onClickClose}.
   *
   * @deprecated Use {@link DefaultCustomPanelConfigOptions} for default panels.
   */
  disableDefaultCloseAction?: boolean;
}

/**
 * Options supported by the default custom panel implementation.
 *
 * When {@link hideBackButton} is set to true, any {@link title} value defined here will override the title/name in
 * the main chat header.
 *
 * @category Instance
 */
export interface DefaultCustomPanelConfigOptions {
  /**
   * The panel title displayed in the custom panel header. When a back button is visible the inherited header remains
   * on screen above the panel so this title acts like a breadcrumb; when the back button is hidden, the header fills
   * the panel chrome and this title becomes the primary heading within the overlay.
   */
  title?: string;

  /**
   * Determines if the panel open/close animation should be turned off. By default, the panel will animate up from the
   * bottom of the chat window.
   */
  disableAnimation?: boolean;

  /**
   * Indicates if the back button in the custom panel should be hidden.
   */
  hideBackButton?: boolean;

  /**
   * Controls the icon used for the back button. Use "minimize" to indicate the
   * panel can be returned to, or "close" to indicate the panel will not return.
   */
  backButtonType?: 'minimize' | 'close';

  /**
   * Controls the position of the back button in the panel header.
   * Use "start" to position it at the beginning in the navigation slot,
   * or "end" to position it at the end in the toolbar actions.
   */
  backButtonPosition?: 'start' | 'end';

  /**
   * Shows the AI gradient background on your panel. Can be used with in concert with showFrame.
   */
  aiEnabled?: boolean;

  /**
   * Show a frame with the chat shell background instead of the gradient background for your panel content.
   */
  showFrame?: boolean;

  /**
   * By default, the panel will render at the width of the messages list. If you want to be able to render to a full screen
   * width slot, set fullWidth to true.
   */
  fullWidth?: boolean;

  /**
   * Make the main chat header visible while the panel is open.
   */
  showChatHeader?: boolean;

  /**
   * When true, the panel will slide in/out from the side instead of from the bottom.
   * By default, panels animate from the bottom.
   */
  openFromSide?: boolean;
}
/**
 * Options supported by the workspace custom panel implementation.
 *
 * @category Instance
 * @category SDK
 */
export interface WorkspaceCustomPanelConfigOptions {
  /**
   * The title of the workspace. Used for accessibility announcements.
   */
  title?: string;

  /**
   * Where the chat will attempt to render the workspace in logical terms. For a ltr layout "start" will render on the left and "end" will render on the right. If there is not enough room to render the workspace, it will be rendered as a panel overlaying the content with a back button.
   */
  preferredLocation?: 'start' | 'end';

  /**
   * The ID of the workspace being opened. This will be included in WORKSPACE_PRE_CLOSE and WORKSPACE_CLOSE events.
   */
  workspaceId?: string;

  /**
   * Additional metadata associated with the workspace. This will be included in WORKSPACE_PRE_CLOSE and WORKSPACE_CLOSE events.
   */
  additionalData?: unknown;
}

/**
 * Options accepted by {@link CustomPanelInstance.open}. Legacy consumers may continue to pass
 * {@link CustomPanelConfigOptions} until the next major release.
 *
 * @category Instance
 */
export type CustomPanelOpenOptions =
  | CustomPanelConfigOptions
  | DefaultCustomPanelConfigOptions
  | WorkspaceCustomPanelConfigOptions;
