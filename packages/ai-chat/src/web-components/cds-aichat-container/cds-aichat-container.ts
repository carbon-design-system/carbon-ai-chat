/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ContextProvider } from '@lit/context';

import { css, nothing, type PropertyValues } from 'lit';

import { property, state } from 'lit/decorators.js';

import { prefix } from '@carbon/ai-chat-components/es/globals/settings.js';
import { createMarkdownPluginHostController } from '@carbon/ai-chat-components/es/components/aichat-markdown/utils/plugin-host-container.js';
import { preloadPromptLineRich } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/prompt-line-rich-loader.js';
import { PublicConfig } from '../../types/config/PublicConfig.js';

import { FlattenedConfigElement } from '../shared/FlattenedConfigElement.js';

import { isChatContentOffer } from '../shared/pluginHostOffers.js';

import {
  getDefaultRenderer,
  whenDefaultRenderer,
} from '../shared/react-renderer.js';

import type {
  ChatRenderer,
  ChatRenderMount,
} from '../shared/react-renderer.js';

import { chatMountStateContext } from '../shared/chat-mount-state-context.js';

import { ChatInstance } from '../../types/instance/ChatInstance.js';

import type { TypeAndHandler } from '../../types/instance/EventHandlers.js';

import type { ServiceManager } from '../../sdk/services/ServiceManager.js';

import type { MountView } from '../../chat/utils/attachMountView.js';
import type { ChatSDKHandle } from '../../sdk/handle.js';

import type { AppliedConfig } from '../../chat/utils/appConfigUpdates.js';

import type { ChatAppEntryProps } from '../../chat/ChatAppEntry.js';

import { resolvablePromise } from '../../sdk/utils/resolvablePromise.js';

import type { ResolvablePromise } from '../../sdk/utils/resolvablePromise.js';

import { resolvePromptLineMode } from '../../chat/components/input/promptLineMode.js';

import { preloadBuildCarbonExtensions } from '../../chat/components/input/buildExtensionsLoader.js';

import { consoleError } from '../../sdk/utils/miscUtils.js';

import { inputNodeIdentity } from '../../chat/utils/inputNodeSlots.js';
import {
  lightDomPlacement,
  type HostPlacement,
} from '../../chat/utils/placeHosts.js';

import {
  BusEventType,
  BusEventViewChange,
  BusEventViewPreChange,
} from '../../types/events/eventBusTypes.js';

import type {
  RenderCustomMessageFooter,
  RenderCustomRequestFooter,
  RenderUserDefinedResponse,
  WCMarkdown,
  WCRenderCustomMessageFooter,
  WCRenderCustomRequestFooter,
  WCRenderUserDefinedResponse,
  WCRenderUserDefinedInputNode,
  RenderUserDefinedInputNode,
} from '../../types/component/ChatContainer.js';

import type { ComponentType, ReactNode } from 'react';

import { viewActions } from '../../chat/state/index.js';

/** Everything one mount holds, from startup until it detaches. */
interface MountState {
  mount?: ChatRenderMount;
  App?: ComponentType<ChatAppEntryProps>;
  serviceManager?: ServiceManager;
  /** The chat's handle from `createChatSDK`; releasing the mount releases it. */
  handle?: ChatSDKHandle;
  /**
   * Aborted when the mount is released. With reuse on, that releases the
   * chat's claim even while it boots, so a remount can adopt the chat.
   */
  released: AbortController;
  /** Whether the chat outlives this mount for the next one to adopt. */
  reuse?: boolean;
  /** With reuse, whether removing this mount destroys the chat instead. */
  destroysOnUnmount?: () => boolean;
  /** The view attached to the chat: view state, extension hosts, listeners. */
  view?: MountView;
  instance?: ChatInstance;
  bootConfig?: PublicConfig;
  appliedConfig?: AppliedConfig;
  applyConfig?: (config: PublicConfig) => void;
  renderReady: boolean;
  initialViewReady: boolean;
  initialViewCommitted: ResolvablePromise;
  afterRenderTimer?: ReturnType<typeof setTimeout>;
}

/**
 * Loads the dynamic modules needed to boot a chat. The object seam lets tests
 * simulate a failed chunk load without changing the production imports.
 *
 * @internal
 */
export const bootModuleLoader = {
  loadBootModules: () =>
    Promise.all([
      import('../../chat/utils/chatBoot.js'),
      import('../../chat/utils/appConfigUpdates.js'),
      import('../../chat/ChatAppEntry.js'),
      import('../../chat/utils/customPromptLine.js'),
      import('../../chat/utils/attachMountView.js'),
    ]),
};

/**
 * The chat element. It starts the chat's services, runs the host's lifecycle
 * callbacks, and renders the app into its own shadow root through a renderer.
 *
 * Content the host slots in — user_defined responses, custom footers,
 * writeable elements, markdown plugin output — stays in this element's light
 * DOM, where page CSS reaches it, and the app's own `<slot>` elements pick it
 * up from the same shadow root. Inside an outer chat element, that content
 * goes in the outer element's light DOM instead.
 *
 * `cds-aichat` renders this element inside its shadow root, and keeps doing
 * so. Mounting it on a page as the float chat is deprecated.
 *
 * @deprecated As a host element, use `cds-aichat` and apply the float layout
 * classes yourself, as the Layout guide's "Floating layout" section shows.
 */
class ChatContainer extends FlattenedConfigElement {
  static is = `${prefix}-aichat-container`;

  // No box of its own by default: a float chat positions itself and must add
  // nothing to the page's layout. With a custom host element it fills that
  // host instead.
  static styles = css`
    :host {
      box-sizing: border-box;
      z-index: var(--cds-aichat-z-index, auto);
    }

    :host([custom-host]) {
      display: block;
      width: 100%;
      height: 100%;
    }

    :host([hidden]) {
      display: none;
    }
  `;
  /**
   * The element to render to instead of the default float element.
   *
   * @internal
   */
  @property({ attribute: false })
  element?: HTMLElement;

  /**
   * Renders the app inside this element. The React wrappers supply one; plain
   * web-component hosts use the default the public entry installs.
   *
   * @internal
   */
  @property({ attribute: false })
  renderer?: ChatRenderer;

  /**
   * True when the React wrapper renders the custom prompt line. That content
   * reaches its slot only after the first render, too late for the startup
   * check that skips the rich editor's chunks.
   *
   * @internal
   */
  hostRendersCustomPromptLine = false;

  /** @internal */
  hostRendersCustomRequestFooter = false;

  /**
   * True when the host supplies {@link renderer} itself, as the React `Chat`
   * does after it renders or hydrates. Until it arrives the chat waits, rather
   * than booting with the default renderer and the empty config of markup
   * React has not reached yet.
   *
   * @internal
   */
  awaitsHostRenderer = false;

  /**
   * Where the chat puts the content it renders for the host: render-callback
   * output, writeable elements, and editor content. An outer chat element
   * sets it so that content lands in the outer element's light DOM. Without
   * it, content goes in this element's own light DOM. Set it before the
   * element connects.
   *
   * @internal
   */
  hostPlacement?: HostPlacement;

  /** The placement the current mount uses. */
  private placement(): HostPlacement {
    return this.hostPlacement ?? lightDomPlacement(this);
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
   * // <cds-aichat-container .onBeforeRender=${onBeforeRender}></cds-aichat-container>
   * ```
   */
  @property({ attribute: false })
  onBeforeRender: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called once per mount, after the chat first renders and applies its initial view.
   *
   * Like `onBeforeRender`, it receives the {@link ChatInstance}. Use it when you need the instance only after the
   * first render. It does not wait for history to load, and the chat does not wait for a promise it returns.
   */
  @property({ attribute: false })
  onAfterRender: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called before a view change (the chat opening or closing). Async — return a
   * Promise to defer the view change until it resolves.
   *
   * This is an opt-in observation hook. Unlike `cds-aichat`, the
   * container has no wrapping element to size, so no default visibility
   * behavior runs when this property is omitted.
   *
   * The chat reads this property once, at its first render, so a later change
   * is ignored. It also runs at mount, for the chat's move to its first view.
   */
  @property()
  onViewPreChange?: (event: BusEventViewPreChange) => Promise<void> | void;

  /**
   * Called when a view change (the chat opening or closing) is complete.
   *
   * This is an opt-in observation hook. Unlike `cds-aichat`, the
   * container has no wrapping element to size, so no default visibility
   * behavior runs when this property is omitted.
   *
   * The chat reads this property once, at its first render, so a later change
   * is ignored. It also runs at mount, for the chat's move to its first view.
   */
  @property()
  onViewChange?: (event: BusEventViewChange, instance: ChatInstance) => void;

  /**
   * Optional callback to render user defined responses. When provided, the library manages all event listening,
   * slot tracking, streaming state, and element lifecycle. The callback receives the accumulated state and should
   * return an HTMLElement or null. The output and writeable elements go in this element's light DOM, where page
   * CSS reaches them.
   *
   * When this property is not set, the existing event + manual slot approach continues to work.
   */
  @property({ attribute: false })
  renderUserDefinedResponse?: WCRenderUserDefinedResponse;

  /**
   * Optional callback to render custom message footers. When provided, the library manages all event listening,
   * slot tracking, and element lifecycle. The callback receives the accumulated state and should
   * return an HTMLElement or null.
   *
   * When this property is not set, the existing event + manual slot approach continues to work.
   */
  @property({ attribute: false })
  renderCustomMessageFooter?: WCRenderCustomMessageFooter;

  /**
   * Optional callback to render a footer below each user message. When provided, the library manages all event
   * listening, slot tracking, and element lifecycle. The callback receives the accumulated state and should
   * return an HTMLElement or null.
   *
   * Passing this callback is how you opt in. Leave it off and user messages have no footer.
   *
   * Only a message sent while this is set gets a footer. Setting it later doesn't add one to messages already
   * sent.
   */
  @property({ attribute: false })
  renderCustomRequestFooter?: WCRenderCustomRequestFooter;

  // markdown is declared on the FlattenedConfigElement base; the attributes
  // interface narrows its type.

  /**
   * Renderer for `mention` chips, `command` chips, and custom TipTap nodes
   * inside sent user message bubbles (rich user message content). Called with
   * `{ node, message }` plus the chat instance and should return an
   * `HTMLElement` (or `null`). The library mounts the element inside the
   * bubble via a slot.
   *
   * The chat calls it once per node and keeps the returned element while that node stays the same. A message
   * update that leaves the node unchanged, such as a status change, doesn't call it again.
   *
   * @experimental
   */
  @property({ attribute: false })
  renderUserDefinedInputNode?: WCRenderUserDefinedInputNode;

  /**
   * The chat instance.
   */
  @state()
  _instance: ChatInstance;

  /** Handlers this element added to the current mount's instance. */
  private _mountHandlers: TypeAndHandler[] = [];

  /**
   * True when the outer chat element that set `hostPlacement` is further up
   * the composed path, so it catches the host-mount event and creates the
   * page-level host, with the slot that forwards it here. When false, this
   * element is outermost and must create the host itself. Asking for the
   * placement's element, not a tag name, covers every tag the outer element
   * is registered under, prefixed or not.
   */
  private hasOuterChatHandler(event: Event): boolean {
    const outer = this.hostPlacement?.element;
    if (!outer || outer === this) {
      return false;
    }
    const path = event.composedPath();
    const myIndex = path.indexOf(this);
    return myIndex >= 0 && path.indexOf(outer) > myIndex;
  }

  /**
   * The container half of the plugin-host protocol. Hosts land in this
   * element's own light DOM — page DOM when this element is outermost — so a
   * consumer-loaded stylesheet reaches the plugin output; the markdown
   * element's own light DOM sits inside the chat's shadow root, where it
   * cannot.
   *
   * Offers from host-app content, such as markdown in a user-defined
   * response, are declined: that content is in this element's light DOM,
   * already in page DOM, so the markdown element hosts it locally. The check
   * runs twice. `ownsOffer` keeps the slot from being tracked at all.
   * `shouldDefer` covers an older `@carbon/ai-chat-components` controller,
   * which ignores `ownsOffer`. Drop that half once the components floor
   * includes `ownsOffer`.
   */
  private pluginHostController = createMarkdownPluginHostController(this, {
    ownsOffer: (event) => isChatContentOffer(event, this),
    shouldDefer: (event) =>
      !isChatContentOffer(event, this) || this.hasOuterChatHandler(event),
    placeHost: (host) => this.placement().place([host]),
  });

  connectedCallback() {
    super.connectedCallback();
    this.pluginHostController.connect();
    if (this.hasUpdated) {
      this.requestUpdate();
    }
  }

  willUpdate(changed: PropertyValues<this>) {
    if (changed.has('element')) {
      this.toggleAttribute('custom-host', Boolean(this.element));
    }
  }

  updated() {
    const state = this.current;
    if (!state) {
      this.startMount();
      return;
    }
    // `resolvedConfig` is cached against the fields it was built from, so a
    // new identity is a real config change rather than render churn.
    if (
      state.renderReady &&
      this.resolvedConfig !== state.appliedConfig.source
    ) {
      state.applyConfig(this.resolvedConfig);
    }
    this.renderApp();
  }

  disconnectedCallback() {
    // A move is a detach and reattach in one task, as when React reorders
    // keyed siblings. Keep the running chat through it; release only when the
    // element is still detached once the task's microtasks run.
    queueMicrotask(() => {
      if (!this.isConnected) {
        this.pluginHostController.disconnect();
        this.releaseMount();
      }
    });
    super.disconnectedCallback();
  }

  /**
   * Retires the current mount: no more rendering or callbacks from it, and
   * nothing it collected survives. Then its chat shuts down: requests and
   * uploads are cancelled, an agent conversation is disconnected without
   * ending it, and saved session state stays for the next mount. With reuse
   * on, the chat waits for the next mount instead, keeping the listeners the
   * host added through its instance, or, with `lifecycle.onUnmount:
   * 'destroy'`, ends for good.
   */
  private releaseMount() {
    const state = this.current;
    if (state) {
      this.current = undefined;
      clearTimeout(state.afterRenderTimer);
      // Settle the private waits so a boot paused on one resumes, finds it is
      // retired, and stops.
      state.initialViewCommitted.doResolve();
      // The abort reads the same setting, so it destroys a chat that is
      // still booting too.
      const destroys = Boolean(state.reuse && state.destroysOnUnmount?.());
      try {
        state.released.abort();
        const unmountApp = () => {
          this.viewStateProvider.setValue(undefined);
          state.mount?.unmount();
        };
        if (state.view) {
          state.view.detach(unmountApp);
        } else {
          unmountApp();
        }
      } finally {
        if (destroys) {
          // The host's handlers stay, so they see the end-of-chat events. The
          // chat drops them as it shuts down.
          state.handle.destroy();
        } else {
          // A reused chat keeps running, with the host's handlers, for the
          // next mount. Without reuse it shuts down, which drops them.
          state.handle?.release();
        }
      }
    }

    this._instance?.off(this._mountHandlers);
    this._mountHandlers = [];

    const placement = this.placement();
    Object.values(this._instance?.writeableElements ?? {}).forEach(
      (element) => {
        if (element) {
          placement.release(element);
        }
      }
    );

    this._instance = undefined;
  }

  /** Records a subscription so {@link releaseMount} can remove it. */
  private subscribe(handler: TypeAndHandler) {
    this._mountHandlers.push(handler);
    this._instance.on(handler);
  }

  /** Subscribes this element to the mount's instance, then calls the host. */
  private async runBeforeRender(instance: ChatInstance) {
    this._instance = instance;

    // Opt-in view-change observation hooks. The float container manages its own
    // visibility, so there is no default handler — a prop is only subscribed
    // when the consumer provides it. The props also take an HTML attribute, so
    // ignore a string set through it rather than registering it as a handler.
    if (typeof this.onViewPreChange === 'function') {
      this.subscribe({
        type: BusEventType.VIEW_PRE_CHANGE,
        handler: this.onViewPreChange,
      });
    }
    if (typeof this.onViewChange === 'function') {
      this.subscribe({
        type: BusEventType.VIEW_CHANGE,
        handler: this.onViewChange,
      });
    }

    this.attachWriteableElements();
    await this.onBeforeRender?.(instance);
  }

  private attachWriteableElements() {
    const writeableElements = this._instance?.writeableElements;
    if (!writeableElements) {
      return;
    }

    const unattached: HTMLElement[] = [];
    Object.entries(writeableElements).forEach(([slot, element]) => {
      if (!element) {
        return;
      }

      element.setAttribute('slot', slot);

      if (!element.isConnected) {
        unattached.push(element);
      }
    });
    this.placement().place(unattached);
  }

  /**
   * The app renders its own slots into this shadow root, so this element
   * renders no template of its own.
   */
  render() {
    return nothing;
  }

  // -------------------------------------------------------------------------
  // Startup
  // -------------------------------------------------------------------------

  private renderTarget?: HTMLDivElement;

  private current?: MountState;

  private viewStateProvider = new ContextProvider(this, {
    context: chatMountStateContext,
  });

  private startMount() {
    if (!this.isConnected) {
      return;
    }
    if (!this.renderer && this.awaitsHostRenderer) {
      // Setting the renderer updates this element, which starts the mount.
      return;
    }
    const renderer = this.renderer ?? getDefaultRenderer();
    if (!renderer) {
      this.waitForDefaultRenderer();
      return;
    }
    const state: MountState = {
      released: new AbortController(),
      renderReady: false,
      initialViewReady: false,
      initialViewCommitted: resolvablePromise(),
    };
    // Recorded before mounting: a renderer can detach this element while it
    // mounts, and that mount still has to be released.
    this.current = state;
    state.mount = renderer.mount(this.ensureRenderTarget());
    if (this.current !== state) {
      state.mount.unmount();
      return;
    }
    this.boot(state);
  }

  /**
   * Starts services, runs the host's callbacks, and opens the render gate.
   * Each await can outlive the mount, so each is followed by a check that
   * this mount is still the current one.
   */
  private async boot(state: MountState) {
    const isCurrent = () => this.current === state;
    try {
      // Service and UI imports reach Carbon UI modules, which need browser
      // globals. Keep registration server-safe and load them only for a live
      // mount, so a failed load lands in the catch below for every host.
      const [
        chatBoot,
        { applyBootConfig, applyConfigUpdate, createAppliedConfig },
        { ChatAppEntry },
        { hasCustomPromptLine },
        { attachMountView },
      ] = await bootModuleLoader.loadBootModules();
      if (!isCurrent()) {
        return;
      }
      const { mergePublicConfig, performInitialViewChange } = chatBoot;
      const config = this.resolvedConfig;
      const publicConfig = mergePublicConfig(config);
      const booted = await bootMountChat(
        chatBoot,
        publicConfig,
        state,
        isCurrent,
        // The element's latest config, which reaches the chat only once it
        // renders.
        () => this.resolvedConfig.lifecycle?.onUnmount
      );
      if (!booted) {
        return;
      }
      const { handle, serviceManager, instance, claim, destroysOnUnmount } =
        booted;
      if (!isCurrent()) {
        // Released while its services started. Without reuse nothing else
        // holds them; with it, the abort already released or ended the claim.
        handle.release();
        return;
      }
      // Held first, so a release reaches it even if a step below throws.
      state.serviceManager = serviceManager;
      state.handle = handle;
      state.reuse = Boolean(claim);
      state.destroysOnUnmount = destroysOnUnmount;

      state.bootConfig = config;
      state.appliedConfig = createAppliedConfig(publicConfig, config);
      state.applyConfig = (nextConfig) =>
        applyConfigUpdate(
          state.appliedConfig,
          nextConfig,
          serviceManager,
          claim
        );
      // The view's half of the config, such as markdown, goes through the
      // same function at startup as on update (#1833 O5).
      applyBootConfig(state.appliedConfig, config, serviceManager);
      state.App = ChatAppEntry;
      state.instance = instance;
      // Before the host's callbacks and the initial view change, which both
      // may change the view before the shell renders.
      state.view = attachMountView({
        serviceManager,
        chatElement: this,
        placement: this.placement(),
        renderTarget: this.renderTarget,
        customHostElement: this.element,
        isRequestFooterEnabled: () =>
          this.hostRendersCustomRequestFooter ||
          Boolean(this.renderCustomRequestFooter),
      });
      this.viewStateProvider.setValue(state.view.viewState);

      this.renderApp();
      await this.runBeforeRender(instance);
      if (!isCurrent()) {
        return;
      }

      // Before-render can change the input config. All rich modes share these
      // chunks; config changes during the wait are applied before rendering.
      // A custom prompt line replaces the editor, so it never loads them.
      if (
        resolvePromptLineMode(this.resolvedConfig.input) === 'rich' &&
        !hasCustomPromptLine(serviceManager) &&
        !this.hostRendersCustomPromptLine
      ) {
        await Promise.all([
          preloadPromptLineRich(),
          preloadBuildCarbonExtensions(),
        ]);
        if (!isCurrent()) {
          return;
        }
      }

      state.renderReady = true;
      if (this.resolvedConfig !== state.bootConfig) {
        state.applyConfig(this.resolvedConfig);
      }
      state.view.connectAnnouncer(this.shadowRoot);
      this.renderApp();

      await performInitialViewChange(serviceManager);
      if (!isCurrent()) {
        return;
      }
      serviceManager.store.dispatch(
        viewActions.setInitialViewChangeComplete(true)
      );
      state.initialViewReady = true;
      this.renderApp();

      await state.initialViewCommitted;
      const { onAfterRender } = this;
      if (!isCurrent() || !onAfterRender) {
        return;
      }
      state.afterRenderTimer = setTimeout(() => onAfterRender(instance), 0);
    } catch (error) {
      console.error('Error initializing chat:', error);
    }
  }

  private renderApp() {
    const state = this.current;
    if (!state?.serviceManager || !state.App) {
      return;
    }

    state.mount?.render(state.App, {
      serviceManager: state.serviceManager,
      viewState: state.view?.viewState,
      instance: state.instance,
      hosts: state.view?.hosts,
      renderReady: state.renderReady,
      initialViewReady: state.initialViewReady,
      onInitialViewCommitted: () => state.initialViewCommitted.doResolve(),
      renderUserDefinedResponse: toReactUserDefinedResponse(
        this.renderUserDefinedResponse
      ),
      removeEmptyUserDefinedResponseHost: Boolean(
        this.renderUserDefinedResponse
      ),
      renderCustomMessageFooter: toReactCustomMessageFooter(
        this.renderCustomMessageFooter
      ),
      removeEmptyCustomMessageFooterHost: Boolean(
        this.renderCustomMessageFooter
      ),
      renderCustomRequestFooter: toReactCustomRequestFooter(
        this.renderCustomRequestFooter
      ),
      renderUserDefinedInputNode: toReactUserDefinedInputNode(
        this.renderUserDefinedInputNode
      ),
    });
  }

  /**
   * A host can connect after the React entry loaded but before the
   * web-component entry installs its renderer. Wake it once that happens;
   * `startMount` ignores the wake if the element has left the page.
   */
  private waitForDefaultRenderer() {
    whenDefaultRenderer().then(() => this.requestUpdate());
  }

  private ensureRenderTarget(): HTMLDivElement {
    if (!this.renderTarget) {
      this.renderTarget = document.createElement('div');
      this.renderTarget.classList.add('cds-aichat--react-app');
      // Appended after Lit's markers, and this element renders no template,
      // so a re-render never reaches it.
      this.shadowRoot.appendChild(this.renderTarget);
    }
    return this.renderTarget;
  }
}

/**
 * Boots a mount's chat. Resolves with nothing when it failed in a way reuse
 * expects, such as another mount holding the namespace, which `chatBoot`
 * has already reported if anyone is left to tell.
 */
async function bootMountChat(
  chatBoot: typeof import('../../chat/utils/chatBoot.js'),
  publicConfig: PublicConfig,
  state: MountState,
  isCurrent: () => boolean,
  onUnmount: () => PublicConfig['lifecycle']['onUnmount']
) {
  try {
    return await chatBoot.bootPrebuiltChat({
      publicConfig,
      signal: state.released.signal,
      onUnmount,
    });
  } catch (error) {
    const handled = chatBoot.handleBootFailure(error, {
      current: isCurrent(),
      signal: state.released.signal,
      config: publicConfig,
    });
    if (handled) {
      return undefined;
    }
    throw error;
  }
}

/**
 * Makes one React render prop per web-component callback. The same callback
 * always gets the same adapter, so an unchanged callback does not re-render
 * the app's portals.
 */
function cachedAdapter<TCallback extends object, TRenderProp>(
  adapt: (callback: TCallback) => TRenderProp
) {
  const adapters = new WeakMap<TCallback, TRenderProp>();
  return (callback: TCallback | undefined) => {
    if (!callback) {
      return undefined;
    }
    let adapter = adapters.get(callback);
    if (!adapter) {
      adapter = adapt(callback);
      adapters.set(callback, adapter);
    }
    return adapter;
  };
}

// The slot callbacks return a DOM element, which the app's slot portals place
// in the slot host directly; see `SlotHostPortal`.
const asSlotContent = (element: HTMLElement | null) =>
  element as unknown as ReactNode;

function renderWCSlotContent(
  callbackName: string,
  render: () => HTMLElement | null
): ReactNode {
  try {
    return asSlotContent(render());
  } catch (error) {
    consoleError(`Error in ${callbackName}:`, error);
    return null;
  }
}

const toReactUserDefinedResponse = cachedAdapter(
  (render: WCRenderUserDefinedResponse): RenderUserDefinedResponse =>
    (state, instance) =>
      renderWCSlotContent('renderUserDefinedResponse', () =>
        render(state, instance)
      )
);

const toReactCustomMessageFooter = cachedAdapter(
  (render: WCRenderCustomMessageFooter): RenderCustomMessageFooter =>
    (slotName, message, messageItem, instance, additionalData) =>
      renderWCSlotContent('renderCustomMessageFooter', () =>
        render({ slotName, message, messageItem, additionalData }, instance)
      )
);

const toReactCustomRequestFooter = cachedAdapter(
  (render: WCRenderCustomRequestFooter): RenderCustomRequestFooter =>
    (slotName, message, instance) =>
      renderWCSlotContent('renderCustomRequestFooter', () =>
        render({ slotName, message }, instance)
      )
);

const toReactUserDefinedInputNode = cachedAdapter(
  (render: WCRenderUserDefinedInputNode): RenderUserDefinedInputNode => {
    // A call per render would rebuild the host's element whenever the portal
    // re-renders, and a message update with the same node would replace it.
    // Each slot keeps its first result while it shows the same node.
    const rendered = new WeakMap<object, ReactNode>();
    return (state, instance) => {
      const identity = inputNodeIdentity(state);
      if (!rendered.has(identity)) {
        rendered.set(
          identity,
          renderWCSlotContent('renderUserDefinedInputNode', () =>
            render(state, instance)
          )
        );
      }
      return rendered.get(identity);
    };
  }
);

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-container': ChatContainer;
  }
}

/**
 * Attributes interface for the cds-aichat-container web component.
 * This interface extends {@link PublicConfig} with additional component-specific props,
 * flattening all config properties as top-level properties for better TypeScript IntelliSense.
 *
 * Object attributes, such as `header`, take JSON. If the JSON doesn't parse,
 * the chat logs a warning that names the attribute and leaves the field as it
 * was: a value set earlier through the property or a valid attribute stays,
 * and otherwise the field comes from `config`, or its default.
 *
 * A Boolean field also takes an HTML attribute, which turns it on whatever its
 * value, `"false"` included. Removing the attribute sets the field to `false`,
 * which overrides `config`. The exception is `ai-enabled`: `"false"`, `"0"`,
 * `"off"`, and `"no"` turn it off, and removing it leaves the field to
 * `config`, or its default.
 *
 * @deprecated Use {@link CdsAiChatAttributes} with `cds-aichat`, and apply the
 * float layout classes yourself, as
 * [Floating layout](../../../docs/Layout.md#floating-layout) shows.
 * @category Web component
 */
interface CdsAiChatContainerAttributes extends Omit<PublicConfig, 'markdown'> {
  /**
   * Markdown rendering customization. Extends the framework-neutral
   * `PublicConfig.markdown` with web-component `customRenderers`.
   */
  markdown?: WCMarkdown;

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
   */
  onBeforeRender?: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called once per mount, after the chat first renders and applies its initial view.
   *
   * Like `onBeforeRender`, it receives the {@link ChatInstance}. Use it when you need the instance only after the
   * first render. It does not wait for history to load, and the chat does not wait for a promise it returns.
   */
  onAfterRender?: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called before a view change (the chat opening or closing). Async — return a Promise to defer the view
   * change until it resolves. This is an opt-in observation hook with no default visibility behavior.
   *
   * The chat reads this property once, at its first render, so a later change is ignored. It also runs at mount,
   * for the chat's move to its first view.
   */
  onViewPreChange?: (event: BusEventViewPreChange) => Promise<void> | void;

  /**
   * Called when a view change (the chat opening or closing) is complete. This is an opt-in observation hook
   * with no default visibility behavior.
   *
   * The chat reads this property once, at its first render, so a later change is ignored. It also runs at mount,
   * for the chat's move to its first view.
   */
  onViewChange?: (event: BusEventViewChange, instance: ChatInstance) => void;

  /**
   * Optional callback to render user defined responses. When provided, the library manages all event listening,
   * slot tracking, streaming state, and element lifecycle.
   */
  renderUserDefinedResponse?: WCRenderUserDefinedResponse;

  /**
   * Optional callback to render custom message footers. When provided, the library manages all event listening,
   * slot tracking, and element lifecycle. When omitted, the legacy event + manual slot approach continues to work.
   */
  renderCustomMessageFooter?: WCRenderCustomMessageFooter;

  /**
   * Called when a footer below a user message should be rendered. Leave it off and user messages have no footer.
   *
   * Only a message sent while this is set gets a footer. Setting it later doesn't add one to messages already
   * sent.
   */
  renderCustomRequestFooter?: WCRenderCustomRequestFooter;

  /**
   * Renderer for `mention` chips, `command` chips, and custom TipTap nodes
   * inside sent user message bubbles (rich user message content).
   *
   * The chat calls it once per node and keeps the returned element while that node stays the same. A message
   * update that leaves the node unchanged, such as a status change, doesn't call it again.
   *
   * @experimental
   */
  renderUserDefinedInputNode?: WCRenderUserDefinedInputNode;
}

export { CdsAiChatContainerAttributes };
export { ChatContainer };
export default ChatContainer;
