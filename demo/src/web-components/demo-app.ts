/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '@carbon/web-components/es/components/ai-skeleton/index.js';
import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
import '@carbon/ai-chat-components/es/components/launcher/index.js';
import './user-defined-response-example';
import './writeable-element-example';
import type WriteableElementExample from './writeable-element-example';
import './workspace-writeable-element-example';
import './history-writeable-element-example';
import './explainability-popover-example';

import {
  BusEvent,
  BusEventHistoryBegin,
  BusEventMessageItemCustom,
  BusEventPreReceive,
  BusEventType,
  BusEventViewChange,
  BusEventViewPreChange,
  ChatInstance,
  GenericItem,
  MarkdownRendererTableArgs,
  PublicConfig,
  RenderUserDefinedState,
  ServiceDesk,
  ServiceDeskFactoryParameters,
  UserDefinedItem,
  ViewType,
  WCMarkdown,
  RenderCustomRequestFooterState,
  TypeAndHandler,
  WriteableElementName,
} from '@carbon/ai-chat';
// Raw CSS text of the shipped sidebar layout. demo-app keeps its shadow DOM, so
// the compiled stylesheet is imported as a string (Vite `?raw`) and adopted
// into `static styles` below via `unsafeCSS`.
import sidebarLayoutCss from '@carbon/ai-chat/css/chat-sidebar-layout.css?raw';
// The float layout and launcher sheets, adopted the same way.
import floatLayoutCss from '@carbon/ai-chat/css/chat-float-layout.css?raw';
import launcherLayoutCss from '@carbon/ai-chat/css/chat-launcher-layout.css?raw';
import { css, html, LitElement, PropertyValues, unsafeCSS } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { DeepPartial } from '../types/DeepPartial';

import { addCustomFooterSlots } from '../framework/custom-footer-slots';
import { REMOUNT_CHAT_EVENT } from '../framework/demo-lifecycle-switcher';
import { Settings } from '../framework/types';
import { MockServiceDesk } from '../mockServiceDesk/mockServiceDesk';

async function sleep(milliseconds: number) {
  await new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

const serviceDeskFactory = (parameters: ServiceDeskFactoryParameters) =>
  Promise.resolve(new MockServiceDesk(parameters) as ServiceDesk);

/**
 * Returning null drops the footer the chat created, so a user message with slots hidden costs no extra height.
 */
const hideCustomRequestFooter = (): HTMLElement | null => null;

/**
 * Turns off the built-in launcher in every layout. The float and fullscreen
 * layouts render their own `cds-aichat-launcher`; the sidebar opens from the
 * demo header. One object, so the chat sees the same config on every render.
 */
const BUILT_IN_LAUNCHER_OFF = { isOn: false };

/**
 * Whether the user asked for reduced motion. The float CSS then plays no
 * animation, so no animationend arrives to end a phase.
 */
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Where the float layout is in its open and close animation. */
type FloatPhase = 'idle' | 'opening' | 'open' | 'closing' | 'closed';

/**
 * `DemoApp` is a custom Lit element representing usage of AI chat with a web component.
 */
@customElement('demo-app')
export class DemoApp extends LitElement {
  static styles = [
    // Base / closing / closed sidebar positioning shipped by @carbon/ai-chat.
    unsafeCSS(sidebarLayoutCss),
    // Float window and host launcher positioning for the float layout.
    unsafeCSS(floatLayoutCss),
    unsafeCSS(launcherLayoutCss),
    css`
      :host {
        /* Tuck the docked sidebar below the demo's 48px header. */
        --cds-aichat-sidebar-inset-block-start: 48px;
      }

      cds-ai-skeleton-placeholder {
        width: 100%;
      }

      .fullScreen {
        position: fixed;
        bottom: 0;
        inset-inline-end: 0;
        height: calc(100vh - 48px);
        width: calc(100vw - 320px - 2rem);
        z-index: 9999;
      }

      /* Workspace expansion: widen the panel to make room for the workspace UI.
         The 320px gutter is the demo's config nav-block width. */
      .cds-aichat-sidebar--expanded {
        width: calc(100vw - 320px - 2rem);
      }

      /* While expanding / contracting, transition width alongside the open/close
         slide. inset-inline-end keeps the slide correct in RTL; width is
         direction-agnostic and is what the transitionend handler watches for.
         Carbon motion tokens: motion.$duration-moderate-02 (240ms) and
         motion.$duration-slow-01 (400ms) with motion.motion(standard, productive). */
      .cds-aichat-sidebar--expanding,
      .cds-aichat-sidebar--contracting {
        transition:
          inset-inline-end 240ms cubic-bezier(0.2, 0, 0.38, 0.9),
          width 400ms cubic-bezier(0.2, 0, 0.38, 0.9);
      }

      /* Collapse the panel back to its base width while it slides out, so an
         expanded panel does not slide off-screen at full expanded width. */
      .cds-aichat-sidebar--closing,
      .cds-aichat-sidebar--closed {
        width: var(--cds-aichat-sidebar-width, 360px);
      }
    `,
  ];

  @property({ type: Object })
  accessor settings!: Settings;

  @property({ type: Object })
  accessor config!: PublicConfig;

  @property({ type: Object })
  accessor onChatInstanceReady: ((instance: ChatInstance) => void) | undefined =
    undefined;

  @state()
  accessor sideBarOpen: boolean = false;

  @state()
  accessor sideBarClosing: boolean = false;

  @state()
  accessor workspaceExpanded: boolean = false;

  @state()
  accessor workspaceAnimating: 'expanding' | 'contracting' | null = null;

  @state()
  accessor instance!: ChatInstance;

  @state()
  accessor customFooterSlotNames: string[] = [];

  @state()
  accessor valueFromParent: string = Date.now().toString();

  /** Changing it renders a new chat element; see the lifecycle switcher. */
  @state()
  accessor mountKey: number = 0;

  /**
   * True once the chat has rendered. The demo launcher waits for it, so a
   * click always reaches a ready instance, and tests can read "no launcher"
   * as "the chat hasn't started".
   */
  @state()
  accessor chatReady: boolean = false;

  /** Whether the main window is open, for the fullscreen layout's launcher. */
  @state()
  accessor chatOpen: boolean = false;

  @state()
  accessor floatPhase: FloatPhase = 'idle';

  /** Resolves the float layout's pending close once its animation ends. */
  private floatClosingDone: (() => void) | null = null;

  private remountChat = () => {
    this.chatReady = false;
    this.floatPhase = 'idle';
    this.floatClosingDone = null;
    this.mountKey += 1;
  };

  /**
   * The handlers the last mount added. A chat with reuse on keeps them through
   * a remount, so onBeforeRender removes them before it adds them again.
   */
  private addedHandlers: TypeAndHandler[] = [];

  /**
   * Tracks user-defined-response elements created by the callback so we can
   * push parent-state updates (like valueFromParent) to them reactively.
   */
  private _userDefinedElements = new Set<HTMLElement>();

  /**
   * One node per table slot, kept so the callback returns the same reference
   * across renders — a streaming table re-invokes it on every chunk, and a new
   * element each time would tear the consumer's subtree down and rebuild it.
   */
  private _customTableNodes = new Map<string, HTMLElement>();

  /**
   * Rebuilt in `willUpdate` rather than per render: `.markdown` is compared by
   * reference, and the parent-state timer re-renders this element every 1.5s,
   * so a fresh literal would restart the chat's markdown config on every tick.
   */
  private _markdownConfig?: WCMarkdown;

  private _interval?: ReturnType<typeof setInterval>;

  protected firstUpdated(_changedProperties: PropertyValues): void {
    // Mirrors DemoApp.tsx: continuously updates parent state to exercise live
    // host-state propagation. Skipped via `?disableParentStateTimer` so the
    // chat's render performance can be profiled without this constant noise.
    if (
      new URLSearchParams(window.location.search).has('disableParentStateTimer')
    ) {
      return;
    }
    this._interval = setInterval(() => {
      this.valueFromParent = Date.now().toString();
    }, 1500);
  }

  /**
   * Stand-in for a consumer's own table component. The class is the only hook
   * a page stylesheet has: the chat's own CSS lives in a shadow root, so a
   * page rule that lands on this node proves the chat put it in page light
   * DOM.
   */
  private renderCustomTable = ({
    headers,
    rows,
    slotName,
  }: MarkdownRendererTableArgs) => {
    let node = this._customTableNodes.get(slotName);
    if (!node) {
      node = document.createElement('div');
      node.className = 'demo-markdown-custom-table';
      node.dataset.testid = 'demo_markdown_custom_table';
      this._customTableNodes.set(slotName, node);
    }
    node.textContent = `Custom table: ${headers.length} columns, ${rows.length} rows`;
    return node;
  };

  protected willUpdate(changedProperties: PropertyValues): void {
    if (changedProperties.has('config') || changedProperties.has('settings')) {
      this._markdownConfig =
        this.settings.markdownCustomRenderers === 'true'
          ? {
              ...this.config.markdown,
              customRenderers: { table: this.renderCustomTable },
            }
          : this.config.markdown;
    }
  }

  protected updated(changedProperties: PropertyValues): void {
    if (changedProperties.has('valueFromParent')) {
      for (const el of this._userDefinedElements) {
        if (!el.isConnected) {
          this._userDefinedElements.delete(el);
          continue;
        }
        (el as any).valueFromParent = this.valueFromParent;
      }
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(REMOUNT_CHAT_EVENT, this.remountChat);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener(REMOUNT_CHAT_EVENT, this.remountChat);
    if (this._interval) {
      clearInterval(this._interval);
    }
  }

  /**
   * Listens for view changes on the AI chat.
   */
  onViewPreChange = async (
    event: BusEventViewPreChange,
    _instance: ChatInstance
  ) => {
    if (!event.newViewState.mainWindow) {
      this.sideBarClosing = true;
      // In production, should really be using AnimationEvent event here instead of a hard coded timeout.
      await sleep(250);
    }
  };

  /**
   * Listens for view changes on the AI chat.
   */
  onViewChange = (event: BusEventViewChange, _instance: ChatInstance) => {
    if (event.newViewState.mainWindow) {
      this.sideBarOpen = true;
    } else {
      this.sideBarOpen = false;
      this.sideBarClosing = false;
    }
  };

  /**
   * Starts the float layout's closing animation. The chat waits for the
   * returned promise before it closes, so its contents stay in the window
   * while the window animates out.
   */
  onFloatViewPreChange = (event: BusEventViewPreChange) => {
    const closing =
      event.oldViewState.mainWindow && !event.newViewState.mainWindow;
    if (!closing || prefersReducedMotion()) {
      return undefined;
    }
    this.floatPhase = 'closing';
    return new Promise<void>((resolve) => {
      this.floatClosingDone = resolve;
    });
  };

  /**
   * Drives the float classes. Passing a view-change handler also stops the
   * chat from hiding itself, so the float classes alone decide visibility.
   */
  onFloatViewChange = (event: BusEventViewChange, _instance: ChatInstance) => {
    if (!event.newViewState.mainWindow) {
      this.floatPhase = 'closed';
    } else {
      this.floatPhase = prefersReducedMotion() ? 'open' : 'opening';
    }
  };

  /**
   * Ends the float layout's opening or closing phase when its animation does.
   */
  onFloatAnimationEnd = (event: AnimationEvent) => {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (this.floatPhase === 'opening') {
      this.floatPhase = 'open';
    } else if (this.floatPhase === 'closing') {
      this.floatClosingDone?.();
      this.floatClosingDone = null;
    }
  };

  getFloatClassName() {
    switch (this.floatPhase) {
      case 'opening':
        return 'cds-aichat-float--open cds-aichat-float--opening';
      case 'open':
        return 'cds-aichat-float--open';
      case 'closing':
        return 'cds-aichat-float--open cds-aichat-float--closing';
      default:
        return 'cds-aichat-float--close';
    }
  }

  onAfterRender = (instance: ChatInstance) => {
    this.chatOpen = instance.getState().viewState.mainWindow;
    this.chatReady = true;
  };

  /**
   * Opens the main window from the demo launcher.
   */
  openChat = () => {
    void this.instance?.changeView(ViewType.MAIN_WINDOW);
  };

  /**
   * Listens for clicks from buttons with custom events attached.
   */
  customButtonHandler = (event: BusEvent) => {
    const { messageItem } = event as BusEventMessageItemCustom;
    // The 'custom_event_name' property comes from the button response type with button_type of custom_event.
    if (messageItem.custom_event_name === 'alert_button') {
      // eslint-disable-next-line no-alert
      window.alert(messageItem.user_defined?.text);
    }
  };

  /**
   * The onBeforeRender prop lets as setup our event handlers and set the instance to state so we can access it
   * whenever we need to later.
   */
  onBeforeRender = (instance: ChatInstance) => {
    this.instance = instance;

    // Notify parent component that instance is ready
    this.onChatInstanceReady?.(instance);

    // Populate the explainability popover slots imperatively so that
    // useWriteableElementPresence can detect them via the host node's children.
    const popoverContentNode =
      instance.writeableElements[
        WriteableElementName.EXPLAINABILITY_POPOVER_CONTENT
      ];
    if (popoverContentNode && !popoverContentNode.firstChild) {
      const el = document.createElement('explainability-popover-content');
      popoverContentNode.appendChild(el);
    }
    const popoverActionsNode =
      instance.writeableElements[
        WriteableElementName.EXPLAINABILITY_POPOVER_ACTIONS
      ];
    if (popoverActionsNode && !popoverActionsNode.firstChild) {
      const el = document.createElement('explainability-popover-actions');
      popoverActionsNode.appendChild(el);
    }

    instance.off(this.addedHandlers);
    this.addedHandlers = [
      {
        type: BusEventType.MESSAGE_ITEM_CUSTOM,
        handler: this.customButtonHandler,
      },
      // User defined responses are handled by the renderUserDefinedResponse callback
      // on the chat element, so no manual event handlers needed here.
      {
        type: BusEventType.CUSTOM_FOOTER_SLOT,
        handler: this.customFooterHandler,
      },
      // Tracks the view for the fullscreen layout's launcher.
      {
        type: BusEventType.VIEW_CHANGE,
        handler: (event: BusEvent) => {
          this.chatOpen = (event as BusEventViewChange).newViewState.mainWindow;
        },
      },
      // With the slots shown, replies get a footer slot before the chat reads them: live ones on pre:receive, restored
      // ones on history:begin, which never passes through pre:receive.
      {
        type: BusEventType.PRE_RECEIVE,
        handler: (event: BusEvent) => {
          if (this.settings.writeableElements === 'true') {
            addCustomFooterSlots((event as BusEventPreReceive).data);
          }
        },
      },
      {
        type: BusEventType.HISTORY_BEGIN,
        handler: (event: BusEvent) => {
          if (this.settings.writeableElements === 'true') {
            (event as BusEventHistoryBegin).messages.forEach(
              addCustomFooterSlots
            );
          }
        },
      },

      // Listen for workspace pre-open event to expand sidebar
      {
        type: BusEventType.WORKSPACE_PRE_OPEN,
        handler: () => {
          if (this.settings.layout === 'sidebar') {
            console.log('Web Component: Expanding sidebar - workspace opening');
            this.workspaceAnimating = 'expanding';
            this.workspaceExpanded = true;
          }
        },
      },

      // Listen for workspace pre-close event to contract sidebar
      {
        type: BusEventType.WORKSPACE_PRE_CLOSE,
        handler: () => {
          if (this.settings.layout === 'sidebar') {
            console.log(
              'Web Component: Contracting sidebar - workspace closing'
            );
            this.workspaceAnimating = 'contracting';
            this.workspaceExpanded = false;
          }
        },
      },

      // Listen for when new chat option is selected from the chat header overflow menu
      {
        type: BusEventType.HISTORY_PANEL_NEW_CHAT,
        handler: () => window.alert('Creating new chat from header menu'),
      },
    ];
    instance.on(this.addedHandlers);
  };

  /**
   * Callback to render user_defined responses. The library manages event listening, slot tracking,
   * streaming state, and element lifecycle. We just return an HTMLElement.
   *
   * We track created elements in _userDefinedElements so parent state like valueFromParent
   * can be pushed to them reactively via updated().
   */
  renderUserDefinedCallback = (
    state: RenderUserDefinedState
  ): HTMLElement | null => {
    // Handle streaming — show partial content as it arrives
    if (state.partialItems?.length) {
      const firstChunk = state.partialItems[0] as DeepPartial<UserDefinedItem>;
      switch (firstChunk.user_defined?.user_defined_type) {
        case 'green': {
          const text = state.partialItems
            .map(
              (item: DeepPartial<GenericItem>) =>
                (item as DeepPartial<UserDefinedItem>).user_defined?.text
            )
            .join('');
          const el = document.createElement(
            'user-defined-response-example'
          ) as any;
          el.text = text;
          el.valueFromParent = this.valueFromParent;
          this._userDefinedElements.add(el);
          return el;
        }
        default:
          // Show skeleton for unknown streaming types
          return document.createElement('cds-ai-skeleton-text');
      }
    }

    // Handle complete responses
    if (state.messageItem) {
      const userDefinedMessage = state.messageItem as UserDefinedItem;
      switch (userDefinedMessage.user_defined?.user_defined_type) {
        case 'green': {
          const el = document.createElement(
            'user-defined-response-example'
          ) as any;
          el.text = userDefinedMessage.user_defined.text as string;
          el.valueFromParent = this.valueFromParent;
          this._userDefinedElements.add(el);
          return el;
        }
        default:
          return null;
      }
    }

    return null;
  };

  /**
   * Each custom footer event is tied to a slot deeply rendered with-in AI chat that is generated at runtime.
   * Here we make sure we store all these slot names in order to be able to dynamically render the content to be
   * slotted when this.renderCustomFooterSlots() is called in the render function.
   */
  customFooterHandler = (event: any) => {
    const { slotName } = event.data;

    if (!this.customFooterSlotNames.includes(slotName)) {
      this.customFooterSlotNames = [...this.customFooterSlotNames, slotName];
    }
  };

  /**
   * This renders each of the slots that were generated by the AI chat. Like the writeable elements, the footers
   * fill with a green box and follow the demo's slot-visibility toggle.
   */
  renderCustomFooterSlots() {
    if (this.settings.writeableElements !== 'true') {
      return null;
    }

    return this.customFooterSlotNames.map(
      (slotName) =>
        html`<div slot=${slotName}>
          <writeable-element-example
            location="renderCustomMessageFooter"
            .valueFromParent=${this.valueFromParent}></writeable-element-example>
        </div>`
    );
  }

  /**
   * One footer element per slot, so the callback below hands back the same node each time.
   */
  private requestFooters = new Map<string, WriteableElementExample>();

  /**
   * Called on every render, once per user message that has a footer slot. The library tracks the slot and manages
   * the element's lifecycle, so there is no event handler and no slot map on this side — the contrast with the
   * incoming footer above is the point. Returning the same element leaves the DOM alone.
   */
  renderCustomRequestFooterCallback = (
    state: RenderCustomRequestFooterState
  ): HTMLElement | null => {
    let footer = this.requestFooters.get(state.slotName);
    if (!footer) {
      footer = document.createElement(
        'writeable-element-example'
      ) as WriteableElementExample;
      footer.location = 'renderCustomRequestFooter';
      this.requestFooters.set(state.slotName, footer);
    }
    footer.valueFromParent = this.valueFromParent;
    return footer;
  };

  /**
   * Which renderer the chat gets, by the demo's slot-visibility toggle. The two are separate functions because the
   * chat only re-runs the renderer when the property it was handed changes: one function reading the setting would
   * leave the footers already on screen as they were until the next message.
   */
  private get requestFooterRenderer() {
    return this.settings.writeableElements === 'true'
      ? this.renderCustomRequestFooterCallback
      : hideCustomRequestFooter;
  }

  /**
   * You only need to provide the slots you want to use. In this demo, we fill them all with big
   * green boxes.
   *
   * Workspace panel element is now using the workspace-writeable-element-example component. and we render it with custom example for demo purpose. but remember its a custom slot.
   */
  renderWriteableElementSlots() {
    const ALWAYS_RENDER_KEYS = ['workspacePanelElement', 'historyPanelElement'];
    const elements = this.instance?.writeableElements ?? {};

    const keys =
      this.settings.writeableElements === 'true'
        ? Object.keys(elements)
        : this.config.homescreen?.customContentOnly
          ? ['homeScreenHeaderBottomElement', 'homeScreenAfterStartersElement']
          : [];

    const finalKeys = [
      ...ALWAYS_RENDER_KEYS,
      ...keys.filter((k) => !ALWAYS_RENDER_KEYS.includes(k)),
    ];

    return finalKeys.map((key) => {
      switch (key) {
        case 'workspacePanelElement':
          return html`<div slot=${key}>
            <workspace-writeable-element-example
              location=${key}
              .instance=${this.instance}
              .valueFromParent=${this.valueFromParent}></workspace-writeable-element-example>
          </div>`;
        case 'historyPanelElement':
          return html`<div slot=${key}>
            <history-writeable-element-example
              location=${key}
              .instance=${this.instance}
              .valueFromParent=${this.valueFromParent}
              .isMobile=${
                this.instance?.getState().customPanels.history.isMobile ?? false
              }></history-writeable-element-example>
          </div>`;
        default:
          return html`<div slot=${key}>
            <writeable-element-example
              location=${key}
              valueFromParent=${this.valueFromParent}></writeable-element-example>
          </div>`;
      }
    });
  }

  handleTransitionEnd = (event: TransitionEvent) => {
    // Only handle width transitions on the chat element itself
    if (
      event.propertyName === 'width' &&
      event.target === event.currentTarget
    ) {
      this.workspaceAnimating = null;
    }
  };

  getSideBarClassName() {
    // Compose the shipped `cds-aichat-sidebar` base class with the demo's
    // workspace expand/contract modifiers.
    let className = 'cds-aichat-sidebar';
    if (this.workspaceExpanded) {
      className += ' cds-aichat-sidebar--expanded';
    }
    if (this.workspaceAnimating === 'expanding') {
      className += ' cds-aichat-sidebar--expanding';
    } else if (this.workspaceAnimating === 'contracting') {
      className += ' cds-aichat-sidebar--contracting';
    }
    if (this.sideBarClosing) {
      className += ' cds-aichat-sidebar--closing';
    } else if (!this.sideBarOpen) {
      className += ' cds-aichat-sidebar--closed';
    }
    return className;
  }

  // Depending on which layout is setting in settings, render the right version of AI chat.
  render() {
    return html`${keyed(this.mountKey, this.renderChat())}${this.renderLauncher()}`;
  }

  /**
   * The float and fullscreen layouts' launcher. It renders once the chat has,
   * and hides while the main window is open or animating. Hidden uses
   * `visibility: hidden`, which also takes it out of the accessibility tree.
   */
  private renderLauncher() {
    const { layout } = this.settings;
    if (!this.chatReady || (layout !== 'float' && layout !== 'fullscreen')) {
      return html``;
    }
    const hidden =
      layout === 'float'
        ? this.floatPhase !== 'idle' && this.floatPhase !== 'closed'
        : this.chatOpen;
    return html`<cds-aichat-launcher
      class=${
        hidden
          ? 'cds-aichat-launcher cds-aichat-launcher--hidden'
          : 'cds-aichat-launcher'
      }
      data-testid="demo_launcher"
      ?ai-enabled=${this.config.aiEnabled !== false}
      closed-label="Open chat"
      @cds-aichat-launcher-toggle=${this.openChat}></cds-aichat-launcher>`;
  }

  private renderChat() {
    return html`
      ${
        this.settings.layout === 'float'
          ? html`<cds-aichat
              class=${this.getFloatClassName()}
              @animationend=${this.onFloatAnimationEnd}
              .config=${this.config}
              .onError=${this.config.onError}
              .openChatByDefault=${this.config.openChatByDefault ?? undefined}
              .disclaimer=${this.config.disclaimer}
              .disableCustomElementMobileEnhancements=${
                this.config.disableCustomElementMobileEnhancements ?? undefined
              }
              .debug=${this.config.debug ?? undefined}
              .injectCarbonTheme=${this.config.injectCarbonTheme ?? undefined}
              .aiEnabled=${this.config.aiEnabled ?? undefined}
              .shouldTakeFocusIfOpensAutomatically=${
                this.config.shouldTakeFocusIfOpensAutomatically ?? undefined
              }
              .namespace=${this.config.namespace ?? undefined}
              .shouldSanitizeHTML=${this.config.shouldSanitizeHTML ?? undefined}
              .header=${this.config.header}
              .layout=${this.config.layout}
              .markdown=${this._markdownConfig}
              .messaging=${this.config.messaging}
              .isReadonly=${this.config.isReadonly ?? undefined}
              .persistFeedback=${this.config.persistFeedback ?? undefined}
              .hideAvatar=${this.config.hideAvatar ?? undefined}
              .assistantName=${this.config.assistantName}
              .assistantAvatarUrl=${this.config.assistantAvatarUrl}
              locale=${this.config.locale}
              .homescreen=${this.config.homescreen}
              .launcher=${BUILT_IN_LAUNCHER_OFF}
              .onBeforeRender=${this.onBeforeRender}
              .onAfterRender=${this.onAfterRender}
              .onViewPreChange=${this.onFloatViewPreChange}
              .onViewChange=${this.onFloatViewChange}
              .serviceDeskFactory=${serviceDeskFactory}
              .renderUserDefinedResponse=${this.renderUserDefinedCallback}
              .renderCustomRequestFooter=${this.requestFooterRenderer}
              >${this.renderWriteableElementSlots()}${this.renderCustomFooterSlots()}</cds-aichat
            >`
          : html``
      }
      ${
        this.settings.layout === 'sidebar'
          ? html`<cds-aichat
              class=${this.getSideBarClassName()}
              @transitionend=${this.handleTransitionEnd}
              .config=${this.config}
              .onError=${this.config.onError}
              .openChatByDefault=${this.config.openChatByDefault ?? undefined}
              .disclaimer=${this.config.disclaimer}
              .disableCustomElementMobileEnhancements=${
                this.config.disableCustomElementMobileEnhancements ?? undefined
              }
              .debug=${this.config.debug ?? undefined}
              .injectCarbonTheme=${this.config.injectCarbonTheme ?? undefined}
              .aiEnabled=${this.config.aiEnabled ?? undefined}
              .shouldTakeFocusIfOpensAutomatically=${
                this.config.shouldTakeFocusIfOpensAutomatically ?? undefined
              }
              .namespace=${this.config.namespace ?? undefined}
              .shouldSanitizeHTML=${this.config.shouldSanitizeHTML ?? undefined}
              .header=${this.config.header}
              .layout=${this.config.layout}
              .markdown=${this._markdownConfig}
              .messaging=${this.config.messaging}
              .isReadonly=${this.config.isReadonly ?? undefined}
              .persistFeedback=${this.config.persistFeedback ?? undefined}
              .hideAvatar=${this.config.hideAvatar ?? undefined}
              .assistantName=${this.config.assistantName}
              .assistantAvatarUrl=${this.config.assistantAvatarUrl}
              locale=${this.config.locale}
              .homescreen=${this.config.homescreen}
              .launcher=${BUILT_IN_LAUNCHER_OFF}
              .onBeforeRender=${this.onBeforeRender}
              .onAfterRender=${this.onAfterRender}
              .onViewPreChange=${this.onViewPreChange}
              .onViewChange=${this.onViewChange}
              .serviceDeskFactory=${serviceDeskFactory}
              .renderUserDefinedResponse=${this.renderUserDefinedCallback}
              .renderCustomRequestFooter=${this.requestFooterRenderer}
              >${this.renderWriteableElementSlots()}${this.renderCustomFooterSlots()}</cds-aichat
            >`
          : html``
      }
      ${
        this.settings.layout === 'fullscreen'
          ? html`<cds-aichat
              class="fullScreen"
              .config=${this.config}
              .onError=${this.config.onError}
              .openChatByDefault=${this.config.openChatByDefault ?? undefined}
              .disclaimer=${this.config.disclaimer}
              .disableCustomElementMobileEnhancements=${
                this.config.disableCustomElementMobileEnhancements ?? undefined
              }
              .debug=${this.config.debug ?? undefined}
              .injectCarbonTheme=${this.config.injectCarbonTheme ?? undefined}
              .aiEnabled=${this.config.aiEnabled ?? undefined}
              .shouldTakeFocusIfOpensAutomatically=${
                this.config.shouldTakeFocusIfOpensAutomatically ?? undefined
              }
              .namespace=${this.config.namespace ?? undefined}
              .shouldSanitizeHTML=${this.config.shouldSanitizeHTML ?? undefined}
              .header=${this.config.header}
              .layout=${this.config.layout}
              .markdown=${this._markdownConfig}
              .messaging=${this.config.messaging}
              .isReadonly=${this.config.isReadonly ?? undefined}
              .assistantName=${this.config.assistantName}
              .assistantAvatarUrl=${this.config.assistantAvatarUrl}
              locale=${this.config.locale}
              .homescreen=${this.config.homescreen}
              .launcher=${BUILT_IN_LAUNCHER_OFF}
              .onBeforeRender=${this.onBeforeRender}
              .onAfterRender=${this.onAfterRender}
              .serviceDeskFactory=${serviceDeskFactory}
              .renderUserDefinedResponse=${this.renderUserDefinedCallback}
              .renderCustomRequestFooter=${this.requestFooterRenderer}
              .hideAvatar=${this.config.hideAvatar ?? undefined}
              >${this.renderWriteableElementSlots()}${this.renderCustomFooterSlots()}</cds-aichat
            >`
          : html``
      }
    `;
  }
}

// Register the custom element if not already defined
declare global {
  interface HTMLElementTagNameMap {
    'demo-app': DemoApp;
  }
}
