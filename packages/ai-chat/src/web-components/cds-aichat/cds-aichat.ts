/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';

import { prefix } from '@carbon/ai-chat-components/es/globals/settings.js';
import { createMarkdownPluginHostController } from '@carbon/ai-chat-components/es/components/aichat-markdown/utils/plugin-host-container.js';
import { FlattenedConfigElement } from '../shared/FlattenedConfigElement.js';
import { placeHosts, type HostPlacement } from '../../chat/utils/placeHosts.js';
import { isChatContentOffer } from '../shared/pluginHostOffers.js';
import { ChatInstance } from '../../types/instance/ChatInstance.js';
import type { TypeAndHandler } from '../../types/instance/EventHandlers.js';
import {
  BusEventType,
  BusEventViewChange,
  BusEventViewPreChange,
} from '../../types/events/eventBusTypes.js';
import type {
  WCRenderCustomMessageFooter,
  WCRenderCustomRequestFooter,
  WCRenderUserDefinedResponse,
  WCRenderUserDefinedInputNode,
} from '../../types/component/ChatContainer.js';
import {
  type ChatRenderer,
  REACT_HOST_ATTRIBUTE,
} from '../shared/react-renderer.js';

/**
 * cds-aichat renders a cds-aichat-container in its shadow root and hands it this element to fill, so
 * no default "floating" element is created. Most of what the chat shows for the host sits in this element's light DOM,
 * where page CSS reaches it: content you slot by hand, what the render callbacks return, the instance's writeable
 * elements, markdown renderer output, and custom input content. Slots show it in the chat. Inline input nodes, and a
 * suggestion list that `renderCustomList` returns as an element, stay inside the chat.
 *
 * Without an onViewChange property, it hides and shows itself as the chat closes and opens.
 *
 * The element should be sized using external CSS. When hidden, the 'cds-aichat--hidden' class is added to set dimensions to 0x0.
 *
 * `cds-aichat-custom-element` is a deprecated alias tag. It registers under the 1.x subclass `ChatCustomElement`, which only changes `is`, so it behaves the same.
 */
class ChatElement extends FlattenedConfigElement {
  static is = `${prefix}-aichat`;

  /**
   * Shared stylesheet for hiding styles.
   */
  private static hideSheet =
    typeof CSSStyleSheet === 'undefined' ? undefined : new CSSStyleSheet();
  static {
    // Hide styles that override any external sizing. `CSSStyleSheet` is absent
    // on a server and `replaceSync` in jsdom, so skip styling there rather than
    // throwing at module-evaluation time.
    ChatElement.hideSheet?.replaceSync?.(`
      :host {
        display: block;
      }
      :host(.cds-aichat--hidden) {
        inline-size: 0 !important;
        block-size: 0 !important;
        min-inline-size: 0 !important;
        min-block-size: 0 !important;
        max-inline-size: 0 !important;
        max-block-size: 0 !important;
        overflow: hidden !important;
        display: block !important;
      }
      /* Last, so the hidden attribute wins over the closed class above. */
      :host([hidden]) {
        display: none !important;
      }
    `);
  }

  /**
   * Adopt our stylesheet into every shadowRoot.
   */
  protected createRenderRoot(): ShadowRoot {
    // Lits default createRenderRoot actually returns a ShadowRoot
    const root = super.createRenderRoot() as ShadowRoot;

    // now TS knows root.adoptedStyleSheets exists
    if (ChatElement.hideSheet) {
      root.adoptedStyleSheets = [
        ...root.adoptedStyleSheets,
        ChatElement.hideSheet,
      ];
    }
    return root;
  }

  /**
   * Called once per mount, after the {@link ChatInstance} is ready and before the chat renders.
   *
   * Use it to capture the instance so you can call instance methods later. Events the chat fires while this runs
   * still reach your render callbacks.
   *
   * If it returns a promise, the chat waits for that promise before it renders. If it throws or rejects, the chat
   * logs the error, stays unrendered, and skips `onAfterRender`. Changing properties does not retry it; mount the
   * chat again to retry.
   *
   * Don't return a promise that waits for `onAfterRender`. That callback runs only after this promise settles, so
   * the chat would never render.
   *
   * @example
   * ```ts
   * const onBeforeRender = (instance: ChatInstance) => {
   *   this.instance = instance;
   * };
   * // <cds-aichat .onBeforeRender=${onBeforeRender}></cds-aichat>
   * ```
   */
  @property({ attribute: false })
  onBeforeRender?: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called once per mount, after the chat first renders and applies its initial view.
   *
   * Like `onBeforeRender`, it receives the {@link ChatInstance}. Use it when you need the instance only after the
   * first render. It does not wait for history to load, and the chat does not wait for a promise it returns.
   */
  @property({ attribute: false })
  onAfterRender?: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called before a view change (chat opening/closing). The chat will hide the chat shell inside your custom element
   * to prevent invisible keyboard stops when the view change is complete.
   *
   * Use this callback to update your CSS class name values on this element before the view change happens if you want to add any open/close
   * animations to your custom element before the chat shell inner contents are hidden. It is async and so you can
   * tie it to native the AnimationEvent and only return when your animations have completed.
   *
   * A common pattern is to use this for when the chat is closing and to use onViewChange for when the chat opens.
   *
   * Note that this function can only be provided before Carbon AI Chat is loaded as it is registered before the
   * chat renders. After Carbon AI Chat is loaded, the callback will not be updated. It also runs at mount, for the
   * chat's move to its first view.
   */
  @property()
  onViewPreChange?: (event: BusEventViewPreChange) => Promise<void> | void;

  /**
   * Called when the chat view change is complete. If no callback is provided here, the default behavior will be to set
   * the chat shell to 0x0 size and set all inner contents aside from the launcher, if you are using it, to display: none.
   * The inner contents of the chat shell (aside from the launcher if you are using it) are always set to display: none
   * regardless of what is configured with this callback to prevent invisible tab stops and screen reader issues.
   *
   * Use this callback to update your className value when the chat has finished being opened or closed.
   *
   * You can provide a different callback here if you want custom animation behavior when the chat is opened or closed.
   * The animation behavior defined here will run in concert with the chat inside your custom container being hidden.
   *
   * If you want to run animations before the inner contents of the chat shell is shrunk and the inner contents are hidden,
   * make use of onViewPreChange.
   *
   * A common pattern is to use this for when the chat is opening and to use onViewPreChange for when the chat closes.
   *
   * Note that this function can only be provided before Carbon AI Chat is loaded as it is registered before the
   * chat renders. After Carbon AI Chat is loaded, the callback will not be updated. It also runs at mount, for the
   * chat's move to its first view.
   */
  @property()
  onViewChange?: (event: BusEventViewChange, instance: ChatInstance) => void;

  /**
   * Optional callback to render user defined responses. When provided, the inner cds-aichat-container
   * manages all event listening, slot tracking, and element lifecycle. The returned element goes in this
   * element's light DOM, as the instance's writeable elements do, so page CSS reaches it.
   */
  @property({ attribute: false })
  renderUserDefinedResponse?: WCRenderUserDefinedResponse;

  /**
   * Optional callback to render custom message footers. When provided, the inner cds-aichat-container
   * manages all event listening, slot tracking, and element lifecycle.
   */
  @property({ attribute: false })
  renderCustomMessageFooter?: WCRenderCustomMessageFooter;

  /**
   * Optional callback to render a footer below each user message. When provided, the inner cds-aichat-container
   * manages all event listening, slot tracking, and element lifecycle.
   *
   * Only a message sent while this is set gets a footer. Setting it later doesn't add one to messages already
   * sent.
   */
  @property({ attribute: false })
  renderCustomRequestFooter?: WCRenderCustomRequestFooter;

  /**
   * Renderer for `mention` chips, `command` chips, and custom TipTap nodes
   * inside sent user message bubbles (rich user message content). Forwarded to the inner cds-aichat-container.
   *
   * The chat may call it more than once for the same node, for example while the message is sending. Return
   * the same output for the same node.
   *
   * @experimental
   */
  @property({ attribute: false })
  renderUserDefinedInputNode?: WCRenderUserDefinedInputNode;

  /**
   * Renders the app inside the inner container. The React `Chat` supplies one;
   * plain web-component hosts use the default the public entry installs.
   *
   * @internal
   */
  @property({ attribute: false })
  renderer?: ChatRenderer;

  /**
   * True when the React `Chat` renders the custom prompt line. Passed to the
   * inner container, which explains why it needs to know.
   *
   * @internal
   */
  @property({ attribute: false })
  hostRendersCustomPromptLine: boolean = false;

  /**
   * True when the React `Chat` renders custom request footers. Reactive, so a
   * callback added after mount reaches the inner container.
   *
   * @internal
   */
  @property({ attribute: false })
  hostRendersCustomRequestFooter: boolean = false;

  // markdown is declared on the FlattenedConfigElement base; the attributes
  // interface narrows its type.

  /** Active slot names for markdown-plugin output hosted at this element. */
  private pluginSlotNames: string[] = [];

  /**
   * The `<slot name=X slot=X>` that forwards each slot name in use into the
   * inner container.
   */
  private forwarders = new Map<string, HTMLSlotElement>();

  /** Watches for children added or removed, by the chat or by hand. */
  private childObserver?: MutationObserver;

  /** Watches for a child's slot name changing. */
  private slotObserver?: MutationObserver;

  /**
   * Where the inner container puts what the chat renders for the host: this
   * element's light DOM. Each host's forwarder exists by the time `place`
   * returns, since the content can render in the same task.
   */
  private hostPlacement: HostPlacement = {
    element: this,
    place: (hosts) => {
      placeHosts(this, hosts);
      this.syncForwarders();
    },
    release: (host) => {
      if (host.parentNode === this) {
        host.remove();
        this.syncForwarders();
      }
    },
  };

  @state()
  private _instance!: ChatInstance;

  /** Handlers this element added to the current mount's instance. */
  private _mountHandlers: TypeAndHandler[] = [];

  private defaultViewChangeHandler = (event: BusEventViewChange) => {
    if (event.newViewState.mainWindow) {
      this.classList.remove('cds-aichat--hidden');
    } else {
      this.classList.add('cds-aichat--hidden');
    }
  };

  /**
   * The container half of the plugin-host protocol. Hosts land in this
   * element's own light DOM — page DOM, since a `cds-aichat` is
   * always the outermost chat element in its shadow chain — so a
   * consumer-loaded stylesheet reaches the plugin output. There is no outer
   * chat ancestor to defer to, so this surface takes every offer from the
   * chat's own content.
   *
   * The chat's own content lives in the inner container's shadow root.
   * Host-app content, such as markdown in a user-defined response, lives in
   * this element's light DOM, and its offers' composed path also runs
   * through the inner container by way of the slots that show it. So the
   * controller's default `event.target` check can't separate the two; this
   * asks about the inner container. Declined offers stay with the markdown
   * element, for the reason `cds-aichat-container` gives, which also explains
   * why the check is passed twice.
   */
  private pluginHostController = createMarkdownPluginHostController(this, {
    onSlotNamesChange: (slotNames) => {
      this.pluginSlotNames = slotNames;
      this.syncForwarders();
    },
    placeHost: (host) => this.hostPlacement.place([host]),
    ownsOffer: (event) =>
      isChatContentOffer(event, this, this.innerContainer()),
    shouldDefer: (event) =>
      !isChatContentOffer(event, this, this.innerContainer()),
  });

  /** The `cds-aichat-container` this element renders. */
  private innerContainer() {
    return this.renderRoot?.querySelector(`${prefix}-aichat-container`);
  }

  connectedCallback() {
    super.connectedCallback();
    this.pluginHostController.connect();
    this.observeChildren();
  }

  firstUpdated() {
    this.syncForwarders();
  }

  /**
   * Keeps forwarders in step with content the host adds or removes by hand.
   * The observers report in a microtask, after the change; content the chat
   * places gets its forwarder at once, through {@link hostPlacement}.
   */
  private observeChildren() {
    this.childObserver ??= new MutationObserver(() => this.syncForwarders());
    this.slotObserver ??= new MutationObserver((records) => {
      if (records.some((record) => record.target.parentNode === this)) {
        this.syncForwarders();
      }
    });
    this.childObserver.observe(this, { childList: true });
    this.slotObserver.observe(this, {
      subtree: true,
      attributeFilter: ['slot'],
    });
    // Catch what changed while unobserved, such as children set before connecting.
    this.syncForwarders();
  }

  /**
   * Keeps one `<slot name=X slot=X>` inside the inner container per slot name
   * in use: each child's slot name, and each hosted plugin name. Code, not the
   * template, owns these: a new host's content can mount in the task the host
   * arrives, so its forwarder has to exist by then, and a render per name
   * would cost the whole list each time. A slot name with no child gets no
   * forwarder, so nothing is assigned to its slot in the chat.
   */
  private syncForwarders() {
    const inner = this.innerContainer();
    if (!inner) {
      return;
    }
    const wanted = new Set(this.pluginSlotNames);
    for (const child of this.children) {
      if (child.slot) {
        wanted.add(child.slot);
      }
    }
    for (const [name, forwarder] of this.forwarders) {
      if (!wanted.has(name)) {
        forwarder.remove();
        this.forwarders.delete(name);
      }
    }
    for (const name of wanted) {
      if (!this.forwarders.has(name)) {
        const forwarder = document.createElement('slot');
        forwarder.name = name;
        forwarder.slot = name;
        inner.appendChild(forwarder);
        this.forwarders.set(name, forwarder);
      }
    }
  }

  disconnectedCallback() {
    // Matches the inner container: a move keeps the running chat.
    queueMicrotask(() => {
      if (!this.isConnected) {
        this.pluginHostController.disconnect();
        this.childObserver?.disconnect();
        this.slotObserver?.disconnect();
        this.releaseMount();
      }
    });
    super.disconnectedCallback();
  }

  /**
   * Clears what this element holds for the current mount: its instance
   * subscriptions. The inner container shuts the chat down and takes back the
   * content it placed here.
   */
  private releaseMount() {
    this._instance?.off(this._mountHandlers);
    this._mountHandlers = [];
    this._instance = undefined;
  }

  /** Records a subscription so {@link releaseMount} can remove it. */
  private subscribe(handler: TypeAndHandler) {
    this._mountHandlers.push(handler);
    this._instance.on(handler);
  }

  /**
   * Called by the inner element once per mount, which drops calls from a
   * retired mount. A new mount replaces whatever the previous one left here.
   */
  private onBeforeRenderOverride = async (instance: ChatInstance) => {
    if (this._instance) {
      this.releaseMount();
    }
    this._instance = instance;
    // The view-change props also take an HTML attribute; a string set through
    // it is not a handler, so it must not displace the default visibility one.
    if (typeof this.onViewPreChange === 'function') {
      this.subscribe({
        type: BusEventType.VIEW_PRE_CHANGE,
        handler: this.onViewPreChange,
      });
    }
    this.subscribe({
      type: BusEventType.VIEW_CHANGE,
      handler:
        typeof this.onViewChange === 'function'
          ? this.onViewChange
          : this.defaultViewChangeHandler,
    });

    await this.onBeforeRender?.(instance);
  };

  // Annotated so the published declaration imports lit, a dependency, not lit-html.
  render(): TemplateResult {
    return html`
      <cds-aichat-container
        .config=${this.resolvedConfig}
        .header=${this.resolvedConfig.header}
        .onAfterRender=${this.onAfterRender}
        .onBeforeRender=${this.onBeforeRenderOverride}
        .element=${this}
        .hostPlacement=${this.hostPlacement}
        .renderUserDefinedResponse=${this.renderUserDefinedResponse}
        .renderCustomMessageFooter=${this.renderCustomMessageFooter}
        .renderCustomRequestFooter=${this.renderCustomRequestFooter}
        .renderUserDefinedInputNode=${this.renderUserDefinedInputNode}
        .renderer=${this.renderer}
        .awaitsHostRenderer=${this.hasAttribute(REACT_HOST_ATTRIBUTE)}
        .hostRendersCustomPromptLine=${this.hostRendersCustomPromptLine}
        .hostRendersCustomRequestFooter=${this.hostRendersCustomRequestFooter}
        exportparts="prompt-container"></cds-aichat-container>
    `;
  }
}

export type {
  CdsAiChatAttributes,
  CdsAiChatCustomElementAttributes,
} from './types.js';

export { ChatElement };
export default ChatElement;
