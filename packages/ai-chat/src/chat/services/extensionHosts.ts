/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import prefix from '@carbon/ai-chat-components/es/globals/settings.js';
import {
  mountHost,
  mountInlineHost,
  unmountHost,
} from '../components/portals/inputNodeHosts.js';
import {
  collectSlotEntries,
  type InputNodeSlotEntry,
} from '../utils/inputNodeSlots.js';
import { LightDomHosts, type LightDomEntry } from './lightDomHosts.js';
import { lightDomPlacement, type HostPlacement } from '../utils/placeHosts.js';
import type { AppState } from '../../types/state/AppState.js';
import {
  EMPTY_SLOT_RECORDS,
  type SlotSource,
} from '../../sdk/services/slotTracking.js';
import type { PanelName } from '../utils/panelComposition.js';
import { AutocompleteContent } from './autocompleteContent.js';
import type {
  RenderCustomMessageFooterState,
  RenderCustomRequestFooterState,
  RenderUserDefinedState,
} from '../../types/component/ChatContainer.js';

interface ExtensionHostsSnapshot {
  readonly userDefinedResponse: Readonly<
    Record<string, RenderUserDefinedState>
  >;
  readonly customFooter: Readonly<
    Record<string, RenderCustomMessageFooterState>
  >;
  readonly customRequestFooter: Readonly<
    Record<string, RenderCustomRequestFooterState>
  >;
  /** Derived from the store's messages; stable while they are. */
  readonly inputNode: readonly InputNodeSlotEntry[];
  /** Editor content placed in the container's light DOM. */
  readonly lightDom: readonly LightDomEntry[];
}

type SlotKind = Exclude<keyof ExtensionHostsSnapshot, 'inputNode' | 'lightDom'>;
type HostKind = SlotKind | 'inputNode';

/** The `cds-aichat-panel` slot a panel target is assigned to. */
type PanelTargetSlot = 'title' | 'body' | 'footer';

/**
 * Every panel target, with the slot it fills. The names are this map's keys,
 * so a new target needs only an entry here, and its name must be a panel
 * name plus a slot.
 */
const PANEL_TARGET_SLOT = {
  'error-body': 'body',
  'custom-title': 'title',
  'custom-body': 'body',
  'response-title': 'title',
  'response-body': 'body',
  'response-footer': 'footer',
  'iframe-title': 'title',
  'iframe-body': 'body',
  'citation-title': 'title',
  'citation-body': 'body',
  'history-body': 'body',
} as const satisfies Partial<
  Record<`${PanelName}-${PanelTargetSlot}`, PanelTargetSlot>
>;

type PanelTargetName = keyof typeof PANEL_TARGET_SLOT;

interface PanelContentRequest {
  readonly panel: PanelName;
  readonly revision: object;
  readonly generation: number;
  readonly names: readonly PanelTargetName[];
  readonly targets: Readonly<Partial<Record<PanelTargetName, HTMLElement>>>;
}

interface PanelContentEntry {
  request: PanelContentRequest;
  placed: boolean;
  committed: boolean;
}

interface MessagesStore {
  getState(): Pick<AppState, 'allMessagesByID'>;
  subscribe(listener: () => void): () => void;
}

const SLOT_KINDS: SlotKind[] = [
  'userDefinedResponse',
  'customFooter',
  'customRequestFooter',
];

interface SlotHost {
  element: HTMLElement;
  hasContent: boolean;
}

interface InputNodeHost extends SlotHost {
  isInline: boolean;
  isToken: boolean;
  release: (() => void) | null;
  /**
   * True once the host has been in its target. The target's paragraph may
   * still be detached then; it attaches later in the same commit, before the
   * re-render this flag triggers. It stays true, so a target that
   * re-registers later does not remount the host's content.
   */
  placed: boolean;
}

// The slot stores' own empty records, so connecting to empty stores notifies
// nobody.
const EMPTY_SNAPSHOT: ExtensionHostsSnapshot = {
  userDefinedResponse: EMPTY_SLOT_RECORDS,
  customFooter: EMPTY_SLOT_RECORDS,
  customRequestFooter: EMPTY_SLOT_RECORDS,
  inputNode: [],
  lightDom: [],
};

function isTokenNode(entry: InputNodeSlotEntry): boolean {
  const { type } = entry.state.node;
  return type === 'mention' || type === 'command';
}

/**
 * Serves one mount's extension content outside React: the render records for
 * user-defined responses, message footers, request footers, sent input
 * nodes, and editor light-DOM content, and the light-DOM host each record
 * renders into. The slot records are the chat's slot stores' own objects
 * (#1741), read while connected; this service keeps no copy, so responses
 * and message footers collected while no view was connected show on the next
 * connect. Request footers are collected only while a view is connected. Editor
 * light-DOM hosts live in `LightDomHosts`, which this service connects. Each
 * kind's records stay the same object until that kind changes, so a view that
 * renders one kind re-renders only for it.
 *
 * A host's identity is separate from its attachment. `hostFor` creates one
 * detached host per slot and keeps it, so a view can ask for it while it
 * renders. The service attaches it through the placement only while the chat
 * is connected, its kind has a render callback, the view reported content,
 * and the record still exists.
 *
 * Panel targets stay inside the chat's shadow root. The native panel region
 * places them, then the existing React tree commits their content. Revision
 * tokens keep a retired render from acknowledging a newer panel update.
 */
class ExtensionHosts {
  private snapshot = EMPTY_SNAPSHOT;
  private listeners = new Set<() => void>();
  /** Stops reading the slot stores and the footer gate; set while connected. */
  private disconnectSlots: (() => void) | null = null;
  private renderers = new Set<HostKind>();
  private hosts: Record<SlotKind, Map<string, SlotHost>> = {
    userDefinedResponse: new Map(),
    customFooter: new Map(),
    customRequestFooter: new Map(),
  };
  private inputHosts = new Map<string, InputNodeHost>();
  private inputKeys = new Set<string>();
  private messages: AppState['allMessagesByID'] | undefined;
  private unsubscribeStore: (() => void) | null = null;
  private readonly lightDom: LightDomHosts;
  readonly autocompleteContent: AutocompleteContent;
  private panelTargets = new Map<PanelTargetName, HTMLElement>();
  private panelContent = new Map<PanelName, PanelContentEntry>();
  private panelSnapshot: readonly PanelContentRequest[] = Object.freeze([]);
  private panelListeners = new Set<() => void>();
  private panelGeneration = 0;

  /**
   * The slot records come from the chat's slot stores (`slots`); this service
   * keeps none of its own. `isRequestFooterEnabled` is asked on each
   * request-footer event, so a callback set after boot still collects
   * footers. That event fires for every user message, so a chat without the
   * callback keeps none.
   *
   * `chatWrapper` is the chat element whose shadow root holds the app: panel
   * targets and inline input nodes stay with it. Hosts go where `placement`
   * puts them, by default `chatWrapper`'s own light DOM.
   */
  constructor(
    private readonly slots: SlotSource,
    private readonly chatWrapper: HTMLElement | undefined,
    private readonly store: MessagesStore,
    private readonly isRequestFooterEnabled: () => boolean,
    private readonly placement: HostPlacement | undefined = chatWrapper &&
      lightDomPlacement(chatWrapper)
  ) {
    this.lightDom = new LightDomHosts(
      chatWrapper,
      this.onLightDomChange,
      placement
    );
    this.autocompleteContent = new AutocompleteContent(chatWrapper, placement);
  }

  getSnapshot = (): ExtensionHostsSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /**
   * Starts collecting records and attaches every host that should be
   * attached, as after a StrictMode effect replay. Repeat-safe.
   */
  connect(): void {
    if (this.disconnectSlots) {
      return;
    }
    const { stores } = this.slots;
    const unsubscribe = SLOT_KINDS.map((kind) =>
      stores[kind].subscribe(() => this.onSlotsChange(kind))
    );
    const stopFooters = this.slots.collectRequestFooters(
      () =>
        this.renderers.has('customRequestFooter') ||
        this.isRequestFooterEnabled()
    );
    this.disconnectSlots = () => {
      unsubscribe.forEach((stop) => stop());
      stopFooters();
    };
    // Records collected while disconnected, or emptied by a restart then.
    SLOT_KINDS.forEach((kind) => this.onSlotsChange(kind));
    this.unsubscribeStore = this.store.subscribe(this.onMessagesChange);
    this.onMessagesChange();
    this.lightDom.connect();
    this.autocompleteContent.connect();
    this.syncAll();
  }

  /**
   * Stops collecting and detaches every host. Records and host identities
   * stay, so a later connect restores them. Repeat-safe.
   */
  disconnect(): void {
    this.disconnectSlots?.();
    this.disconnectSlots = null;
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
    this.lightDom.disconnect();
    this.autocompleteContent.disconnect();
    this.retireAllPanelContent();
    this.syncAll();
  }

  panelTargetFor(name: PanelTargetName): HTMLElement {
    let target = this.panelTargets.get(name);
    if (!target) {
      target = document.createElement('div');
      const slot: PanelTargetSlot = PANEL_TARGET_SLOT[name];
      target.slot = slot;
      if (slot === 'body') {
        target.className = 'cds-aichat--widget--expand-to-fit';
      }
      this.panelTargets.set(name, target);
    }
    return target;
  }

  getPanelContentSnapshot = (): readonly PanelContentRequest[] =>
    this.panelSnapshot;

  subscribePanelContent = (listener: () => void): (() => void) => {
    this.panelListeners.add(listener);
    return () => {
      this.panelListeners.delete(listener);
    };
  };

  /**
   * Returns the content request for `panel` at `revision`, creating it when
   * the revision or target names changed. Creating one notifies panel content
   * subscribers at once, so call this from an effect, `willUpdate` or an event
   * handler, never during a React render.
   */
  preparePanelContent(
    panel: PanelName,
    revision: object,
    names: readonly PanelTargetName[]
  ): PanelContentRequest {
    const previous = this.panelContent.get(panel);
    if (
      previous?.request.revision === revision &&
      previous.request.names.length === names.length &&
      previous.request.names.every((name, index) => name === names[index])
    ) {
      return previous.request;
    }
    const targets = Object.fromEntries(
      names.map((name) => [name, this.panelTargetFor(name)])
    );
    const request: PanelContentRequest = Object.freeze({
      panel,
      revision,
      generation: ++this.panelGeneration,
      names: Object.freeze([...names]),
      targets: Object.freeze(targets),
    });
    this.panelContent.set(panel, { request, placed: false, committed: false });
    this.notifyPanelContent();
    return request;
  }

  markPanelContentPlaced(request: PanelContentRequest): boolean {
    const entry = this.panelContent.get(request.panel);
    if (entry?.request !== request || !this.arePanelTargetsConnected(request)) {
      return false;
    }
    if (!entry.placed) {
      entry.placed = true;
      this.notifyPanelContent();
    }
    return true;
  }

  commitPanelContent(request: PanelContentRequest): boolean {
    const entry = this.panelContent.get(request.panel);
    if (!this.isPanelContentPlaced(request)) {
      return false;
    }
    if (!entry.committed) {
      entry.committed = true;
      this.notifyPanelContent();
    }
    return true;
  }

  /**
   * Asks about one request, by identity: the caller holds the request it
   * placed, and an older request for the same revision must not count.
   */
  isPanelContentPlaced(request: PanelContentRequest): boolean {
    const entry = this.panelContent.get(request.panel);
    return Boolean(
      entry?.request === request &&
      entry.placed &&
      this.arePanelTargetsConnected(request)
    );
  }

  /**
   * Asks about a panel's current request at `revision`. Panels that call this
   * hold only the revision they rendered, not the request.
   */
  isPanelContentCommitted(panel: PanelName, revision: object): boolean {
    const entry = this.panelContent.get(panel);
    return Boolean(
      entry?.request.revision === revision &&
      entry.committed &&
      this.arePanelTargetsConnected(entry.request)
    );
  }

  retirePanelContent(panel: PanelName): void {
    if (this.panelContent.delete(panel)) {
      this.notifyPanelContent();
    }
  }

  retireAllPanelContent(): void {
    if (this.panelContent.size) {
      this.panelContent.clear();
      this.notifyPanelContent();
    }
  }

  private arePanelTargetsConnected(request: PanelContentRequest): boolean {
    return request.names.every((name) => {
      const target = request.targets[name];
      return (
        target.isConnected &&
        (!this.chatWrapper?.shadowRoot ||
          target.getRootNode() === this.chatWrapper.shadowRoot)
      );
    });
  }

  private notifyPanelContent(): void {
    this.panelSnapshot = Object.freeze(
      Array.from(this.panelContent.values(), (entry) => entry.request)
    );
    this.panelListeners.forEach((listener) => listener());
  }

  /** The slot's host element, created detached on first use. No DOM effect. */
  hostFor(kind: SlotKind, slot: string): HTMLElement {
    let host = this.hosts[kind].get(slot);
    if (!host) {
      const element = document.createElement('div');
      element.setAttribute('slot', slot);
      host = { element, hasContent: false };
      this.hosts[kind].set(slot, host);
    }
    return host.element;
  }

  /**
   * The input node's host element, created detached on first use: a `span`
   * for inline and token nodes, so clipboard text keeps paragraph flow, and a
   * `div` otherwise. No DOM effect.
   */
  inputNodeHostFor(entry: InputNodeSlotEntry): HTMLElement {
    let host = this.inputHosts.get(entry.slotKey);
    if (!host) {
      const isInline = entry.isInline;
      const isToken = isTokenNode(entry);
      host = {
        element: document.createElement(isInline || isToken ? 'span' : 'div'),
        hasContent: false,
        isInline,
        isToken,
        release: null,
        placed: !isInline,
      };
      this.inputHosts.set(entry.slotKey, host);
    }
    return host.element;
  }

  /**
   * Whether an input node's host has been placed in its target. An inline host
   * waits for its target in the sent bubble, so its content renders only once
   * this is true and its first effects see a connected element.
   */
  isInputNodePlaced = (slotKey: string): boolean =>
    this.inputHosts.get(slotKey)?.placed ?? false;

  /** A view reports from a layout effect whether a kind has a callback. */
  setRendererPresent(kind: HostKind, present: boolean): void {
    if (present) {
      this.renderers.add(kind);
    } else {
      this.renderers.delete(kind);
    }
    if (kind === 'inputNode') {
      this.inputHosts.forEach((host, key) => this.syncInput(key, host));
    } else {
      this.hosts[kind].forEach((host, slot) => this.sync(kind, slot, host));
    }
  }

  /** A view reports from a layout effect whether a slot rendered content. */
  setHasContent(kind: HostKind, slot: string, hasContent: boolean): void {
    if (kind === 'inputNode') {
      const host = this.inputHosts.get(slot);
      if (host) {
        host.hasContent = hasContent;
        this.syncInput(slot, host);
      }
      return;
    }
    const host = this.hosts[kind].get(slot);
    if (host) {
      host.hasContent = hasContent;
      this.sync(kind, slot, host);
    }
  }

  /** Takes one kind's records from its slot store, and releases hosts whose record left. */
  private onSlotsChange(kind: SlotKind): void {
    const records = this.slots.stores[kind].get();
    if (records === this.snapshot[kind]) {
      return;
    }
    this.snapshot = { ...this.snapshot, [kind]: records };
    this.releaseExpired(kind);
    this.notify();
  }

  /**
   * Recomputes the input-node entries when the messages change. Entries are
   * cached per message, so an unrelated update keeps the same array.
   */
  private onMessagesChange = () => {
    const { allMessagesByID } = this.store.getState();
    if (allMessagesByID === this.messages) {
      return;
    }
    this.messages = allMessagesByID;
    const entries = collectSlotEntries(
      allMessagesByID,
      this.snapshot.inputNode
    );
    const previous = this.snapshot.inputNode;
    if (
      entries.length === previous.length &&
      entries.every((entry, index) => entry === previous[index])
    ) {
      return;
    }
    this.snapshot = { ...this.snapshot, inputNode: entries };
    this.inputKeys = new Set(entries.map((entry) => entry.slotKey));
    entries.forEach((entry) => {
      const host = this.inputHosts.get(entry.slotKey);
      if (
        host &&
        (host.isInline !== entry.isInline ||
          host.isToken !== isTokenNode(entry))
      ) {
        this.releaseInput(entry.slotKey, host);
      }
    });
    this.inputHosts.forEach((host, key) => {
      if (!this.inputKeys.has(key)) {
        this.releaseInput(key, host);
      }
    });
    this.notify();
  };

  /** Releases the hosts of slots whose record left. */
  private releaseExpired(kind: SlotKind): void {
    this.hosts[kind].forEach((host, slot) => {
      if (!(slot in this.snapshot[kind])) {
        this.hosts[kind].delete(slot);
        this.detach(host);
      }
    });
  }

  private syncAll(): void {
    SLOT_KINDS.forEach((kind) =>
      this.hosts[kind].forEach((host, slot) => this.sync(kind, slot, host))
    );
    this.inputHosts.forEach((host, key) => this.syncInput(key, host));
  }

  private onLightDomChange = () => {
    this.snapshot = { ...this.snapshot, lightDom: this.lightDom.entries };
    this.notify();
  };

  private releaseInput(key: string, host: InputNodeHost): void {
    this.inputHosts.delete(key);
    host.release?.();
    host.release = null;
  }

  /**
   * Input-node hosts attach through the markdown plugin-host protocol: an
   * inline node joins its target in the bubble, and any other node gets a
   * slot. A node without content gets no host, so its fallback label shows.
   */
  private syncInput(key: string, host: InputNodeHost): void {
    const shouldAttach =
      this.disconnectSlots !== null &&
      this.renderers.has('inputNode') &&
      host.hasContent &&
      this.inputKeys.has(key) &&
      Boolean(this.chatWrapper);
    if (shouldAttach && !host.release) {
      const { chatWrapper } = this;
      const { element } = host;
      if (host.isInline) {
        element.className = `${prefix}-aichat-markdown-inline-plugin`;
        host.release = mountInlineHost(chatWrapper, key, element, () => {
          if (!host.placed) {
            host.placed = true;
            this.notify();
          }
        });
      } else {
        element.setAttribute('slot', key);
        mountHost(chatWrapper, element, key, host.isToken, this.placement);
        host.release = () => unmountHost(chatWrapper, element, key);
      }
    } else if (!shouldAttach && host.release) {
      host.release();
      host.release = null;
    }
  }

  private sync(kind: SlotKind, slot: string, host: SlotHost): void {
    const shouldAttach =
      this.disconnectSlots !== null &&
      this.renderers.has(kind) &&
      host.hasContent &&
      slot in this.snapshot[kind];
    if (shouldAttach && this.placement) {
      if (host.element.parentNode !== this.placement.element) {
        this.placement.place([host.element]);
      }
    } else {
      this.detach(host);
    }
  }

  private detach(host: SlotHost): void {
    this.detachElement(host.element);
  }

  // A host element someone moved out of the chat element stays where it is.
  private detachElement(element: HTMLElement): void {
    this.placement?.release(element);
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }
}

export { ExtensionHosts };
export type {
  ExtensionHostsSnapshot,
  HostKind,
  SlotKind,
  PanelTargetName,
  PanelContentRequest,
};
