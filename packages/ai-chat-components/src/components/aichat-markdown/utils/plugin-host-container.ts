/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The container half of the plugin-host protocol.
 *
 * `<cds-aichat-markdown>` offers a host for plugin output to whichever chat
 * element is outermost, over three composed events — `-mount`, `-update` and
 * `-unmount`. Accepting the offer means calling `preventDefault()` on the
 * mount event and putting the host somewhere consumer-loaded CSS can reach it,
 * which the markdown element's own light DOM is not: it sits inside the chat's
 * shadow root. A plugin-fallback offer hands over an HTML string this
 * controller renders into a host it creates; a `customRenderers` offer hands
 * over a live element this controller only re-parents.
 *
 * A container supplies only the element hosts are appended to, and whatever
 * policy the framework cannot infer.
 */

/**
 * Mount detail for plugin output the element hands over as an HTML string.
 */
export interface MarkdownPluginFallbackMountDetail {
  /** Marks the payload as an HTML string rather than a live element. */
  kind: 'pluginFallback';
  /**
   * Name to put on the host's `slot` attribute, and the key the matching
   * `-update` and `-unmount` events arrive under. Unique across every markdown
   * element on the page, and reused across renders while the token stays put,
   * so a streaming message rewrites one host instead of growing a new one per
   * chunk. Treat the value as opaque; its format is not part of the API.
   */
  slotName: string;
  /**
   * The plugin rule's rendered HTML, to assign to the host's `innerHTML`.
   *
   * DOMPurify runs over it only when the markdown element has `sanitize-html`
   * set, and that setting is off by default. `remove-html` does not stand in
   * for it either — that one escapes HTML written in the markdown source and
   * never filters what a plugin's renderer rule emits. Treat the string as
   * exactly as trustworthy as the markdown-it plugins the page registered.
   */
  html: string;
  /**
   * True when the plugin's token is inline, such as a `math_inline` span.
   * Picks the host tag: `span` when true, so the output stays in paragraph
   * flow, and `div` when false. The markdown element spaces a block host the
   * same as its own blocks.
   */
  isInline: boolean;
}

/**
 * Mount detail for a live custom-renderer host or projected inline run. Its
 * renderer creates the element, keeps writing to it across renders, and removes it.
 * Claiming it means re-parenting that element into your own light DOM,
 * synchronously, and nothing else: never rewrite its content, never style it,
 * never remove it. The markdown element renders the `<slot>` hop that projects
 * it back.
 */
export interface MarkdownCustomRendererMountDetail {
  /** Marks the payload as a live element rather than an HTML string. */
  kind: 'customRenderer';
  /**
   * Name already set on `element`'s `slot` attribute, and the key the matching
   * `-unmount` event arrives under. Page-unique, reused across renders and
   * opaque, like the plugin-fallback name. No `-update` event follows this
   * one: the markdown element writes the consumer's node into `element`
   * itself.
   */
  slotName: string;
  /**
   * The host to re-parent. The markdown element created it, replaces its
   * children on every render, and removes it when the renderer stops matching
   * — a claimant only moves it.
   */
  element: HTMLElement;
  /**
   * True for a projected inline run, false for a block custom-renderer host.
   * The renderer supplies the host tag, so the claimant only moves it.
   * Declared on both members so a listener can read it before narrowing on `kind`.
   */
  isInline: boolean;
}

/**
 * The `cds-aichat-markdown-plugin-host-mount` detail, discriminated on `kind`.
 *
 * Narrow on `kind`, never on which of `html` / `element` is present — the two
 * members deliberately declare only their own fields, so reading the wrong one
 * is a compile error rather than a silent `undefined`.
 *
 * @reactHostProtocol mount
 */
export type MarkdownPluginHostMountDetail =
  MarkdownPluginFallbackMountDetail | MarkdownCustomRendererMountDetail;

/**
 * A mount detail as it arrives on the wire, `kind` included or not.
 *
 * `kind` is newer than the events themselves, and `@carbon/ai-chat` depends on
 * this package through a caret range, so a listener can still receive the
 * original shape from an older build. Pass anything you receive through
 * `resolveMarkdownPluginHostMountDetail`, exported from
 * `@carbon/ai-chat-components/es/components/markdown/src/utils/plugin-host-container.js`,
 * and narrow on the result.
 */
export type MarkdownPluginHostMountDetailInput =
  | MarkdownPluginHostMountDetail
  | Omit<MarkdownPluginFallbackMountDetail, 'kind'>
  | Omit<MarkdownCustomRendererMountDetail, 'kind'>;

/**
 * Fills in `kind` for a detail emitted before the field existed.
 *
 * The one place the payload's shape is still consulted, and only when there is
 * nothing else to go on. Delete it once the floor on `@carbon/ai-chat-components`
 * rises past the release that added `kind`.
 */
export function resolveMarkdownPluginHostMountDetail(
  detail: MarkdownPluginHostMountDetailInput
): MarkdownPluginHostMountDetail {
  if ('kind' in detail) {
    return detail;
  }
  return 'element' in detail
    ? { ...detail, kind: 'customRenderer' }
    : { ...detail, kind: 'pluginFallback' };
}

export interface MarkdownPluginHostControllerOptions {
  /**
   * Called with a fresh array whenever the set of slot names this surface
   * should forward inward changes. Surfaces one shadow boundary from the
   * markdown element render no forwarder of their own and omit it — the React
   * `ChatContainer` is the one in this repo.
   *
   * Both kinds, and including names this surface declined to host: a container
   * nested inside an outer chat element still has to forward the slot the
   * outer one is hosting. The innermost hop — into the markdown element's own
   * shadow slot — is never one of these; the element mints that one, for
   * either kind, in the pass that read the claim.
   *
   * Runs before a new host is appended, so a forwarder added synchronously
   * here slots the host before its content connects.
   */
  onSlotNamesChange?: (slotNames: string[]) => void;

  /**
   * Return `true` to forward the slot without hosting it, because an outer
   * chat element will. Omitted by surfaces that are always outermost.
   */
  shouldDefer?: (event: Event) => boolean;

  /**
   * Puts a host into `target`. Defaults to `target.appendChild(host)`. A
   * surface whose light DOM a page template can render into passes one that
   * keeps hosts ahead of the page's own children. It must leave the host a
   * child of `target`: a relocated element is placed again only while its
   * parent is some other element.
   */
  placeHost?: (host: HTMLElement) => void;

  /**
   * Return `false` for an offer from content the chat doesn't own, such as
   * markdown a host app renders in a user-defined response. That content is
   * already in page DOM, so this surface neither hosts nor forwards it, and the
   * markdown element hosts it locally. If the surface claimed it, the host
   * would leave the markdown element, and the element's slot forwarder would
   * sit in a tree that can't project it.
   *
   * Checked before `shouldDefer`, and before the slot name is tracked. Defaults
   * to `event.target === target`: retargeting leaves `target` as the
   * `event.target` of an offer dispatched on `target` or from inside its shadow
   * tree, and leaves the light-DOM content as the `event.target` otherwise. A
   * surface whose host-app content also sits inside its shadow tree, such as
   * `cds-aichat-custom-element`, supplies its own check.
   */
  ownsOffer?: (event: Event) => boolean;
}

export interface MarkdownPluginHostController {
  /** Subscribes to the three events. Safe to call again without disconnecting. */
  connect(): void;
  /**
   * Unsubscribes and removes the hosts this controller created. Relocated
   * `customRenderers` elements are left parented — they belong to the markdown
   * element, and as children of `target` they ride along with a DOM move.
   * Forwarded slot names survive too.
   */
  disconnect(): void;
  /**
   * Plugin-fallback hosts this controller created, keyed by slot name.
   * Relocated `customRenderers` elements are deliberately absent.
   */
  readonly hosts: ReadonlyMap<string, HTMLElement>;
}

const MOUNT = 'cds-aichat-markdown-plugin-host-mount';
const UPDATE = 'cds-aichat-markdown-plugin-host-update';
const UNMOUNT = 'cds-aichat-markdown-plugin-host-unmount';
interface ConnectedController {
  /** Drops a slot name's claim. */
  release: (slotName: string) => void;
  /** True when this surface would host an offer `sender` dispatched now. */
  owns: (sender: Node) => boolean;
}

const connectedControllers = new WeakMap<HTMLElement, ConnectedController>();

export function getMarkdownPluginHostTargets(sender: Node): HTMLElement[] {
  const targets: HTMLElement[] = [];
  let node: Node | null = sender;
  while (node) {
    if (node instanceof HTMLElement && connectedControllers.has(node)) {
      targets.push(node);
    }
    node = node instanceof ShadowRoot ? node.host : node.parentNode;
  }
  return targets;
}

/**
 * Lists the connected surfaces that would host an offer from `sender` where it
 * sits now, in the order the offer reaches them. Each surface answers with its
 * own `ownsOffer`, so moving `sender` between a surface's shadow tree and its
 * light DOM changes the list even though the surface is still an ancestor.
 *
 * Walks the shadow-including ancestry, as `getMarkdownPluginHostTargets` does,
 * rather than dispatching a probe event: a composed event would reach the page
 * and add to the plugin-host protocol.
 */
export function getMarkdownPluginHostOwners(sender: Element): HTMLElement[] {
  return getMarkdownPluginHostTargets(sender).filter((target) =>
    connectedControllers.get(target)?.owns(sender)
  );
}

/** True when `root` is `node` or one of its shadow-including ancestors. */
function isShadowIncludingAncestor(root: Node, node: Node): boolean {
  let current: Node | null = node;
  while (current) {
    if (current === root) {
      return true;
    }
    current = current instanceof ShadowRoot ? current.host : current.parentNode;
  }
  return false;
}

/**
 * The `event.target` a listener on `listener` would see for an event `sender`
 * dispatched: `sender`, lifted out of each shadow tree `listener` is not in.
 */
function retarget(sender: Node, listener: Node): Node {
  let current = sender;
  for (;;) {
    const root = current.getRootNode();
    if (
      !(root instanceof ShadowRoot) ||
      isShadowIncludingAncestor(root, listener)
    ) {
      return current;
    }
    current = root.host;
  }
}

/**
 * A mount offer as `listener` would receive it from `sender`, for asking an
 * `ownsOffer` check without dispatching anything. It answers the two things
 * those checks read: `target`, retargeted, and `composedPath()[0]`.
 */
function offerSeenBy(listener: Node, sender: Node): Event {
  // A plain Event: this one is never dispatched, and the checks read no detail.
  const event = new Event(MOUNT);
  Object.defineProperties(event, {
    target: { value: retarget(sender, listener) },
    composedPath: { value: () => [sender] },
  });
  return event;
}

// A detached or reparented sender can no longer bubble through its old owners.
export function releaseMarkdownPluginHostClaims(
  targets: readonly HTMLElement[],
  slotName: string
) {
  for (const target of targets) {
    connectedControllers.get(target)?.release(slotName);
  }
}

/**
 * Answers the plugin-host offer on `target`'s behalf, hosting accepted offers
 * as slot-attributed children of `target`.
 *
 * `target` is both the listener and the host parent because in every chat
 * surface they are the same element — the offer is claimed by whichever chat
 * element is outermost, and that is the element whose light DOM is page DOM.
 * Offers from content the chat doesn't own are left to the markdown element;
 * see `ownsOffer`.
 *
 * Not part of this package's advertised surface: it is deliberately absent from
 * `components/markdown/index.ts`, where only the detail types above are
 * exported. It is not marked with the internal JSDoc tag either — this package
 * compiles with `stripInternal`, which would drop the declaration from the
 * emitted `.d.ts`, and every caller lives in the sibling package and resolves
 * its types through exactly that file. (Do not write that tag's name anywhere
 * in this comment: `stripInternal` matches the string, not just a real tag.)
 */
export function createMarkdownPluginHostController(
  target: HTMLElement,
  options: MarkdownPluginHostControllerOptions = {}
): MarkdownPluginHostController {
  const {
    onSlotNamesChange,
    shouldDefer,
    placeHost = (host: HTMLElement) => target.appendChild(host),
    ownsOffer = (event: Event) => event.target === target,
  } = options;
  // Keyed by slot name alone: the markdown element namespaces every name it
  // mints per element (see `./slot-names.js`), so two messages rendering the
  // same markdown can't collide here. Only hosts this controller created —
  // a relocated `customRenderers` element is parented to `target` but never
  // entered here, which is what keeps `handleUpdate` from clobbering a
  // consumer's node and `disconnect()` from destroying one.
  const hosts = new Map<string, HTMLElement>();
  let slotNames: string[] = [];
  // The node each name's offer came from. A markdown element announces its
  // unmounts from its own disconnect, once it is already detached, so those
  // events never reach `target`. A name whose sender has left the page is
  // dropped on the next offer instead. Held weakly, so a removed message is
  // not kept alive until then.
  const senders = new Map<string, WeakRef<Node>>();
  let pendingPrune: object | undefined;

  /** Drops names whose sender left the page. Returns true if any went. */
  const dropDetachedSenders = (): boolean => {
    const detached = new Set<string>();
    for (const [name, sender] of senders) {
      if (!sender.deref()?.isConnected) {
        detached.add(name);
      }
    }
    for (const name of detached) {
      senders.delete(name);
      const host = hosts.get(name);
      if (host?.parentNode === target) {
        host.remove();
      }
      hosts.delete(name);
    }
    if (detached.size > 0) {
      slotNames = slotNames.filter((name) => !detached.has(name));
    }
    return detached.size > 0;
  };

  const schedulePrune = () => {
    if (pendingPrune) {
      return;
    }
    const pending = {};
    pendingPrune = pending;
    // A same-task DOM move must settle before its slot is retired.
    queueMicrotask(() => {
      if (pendingPrune !== pending) {
        return;
      }
      pendingPrune = undefined;
      if (dropDetachedSenders()) {
        onSlotNamesChange?.(slotNames);
      }
    });
  };

  const trackOffer = (event: Event, slotName: string) => {
    const [sender] = event.composedPath();
    if (sender instanceof Node) {
      senders.set(slotName, new WeakRef(sender));
    }
    if (!slotNames.includes(slotName)) {
      slotNames = [...slotNames, slotName];
      onSlotNamesChange?.(slotNames);
    }
    schedulePrune();
  };

  // Built once, not per `connect()`: a Lit `connectedCallback` can fire again
  // without an intervening disconnect, and fresh closures would register a
  // second time and handle every mount twice.
  const handleMount = (event: Event) => {
    const raw = (
      event as CustomEvent<MarkdownPluginHostMountDetailInput | undefined>
    ).detail;
    if (!raw?.slotName) {
      return;
    }
    // Before tracking, so a slot this surface will never host isn't forwarded.
    if (!ownsOffer(event)) {
      return;
    }
    const detail = resolveMarkdownPluginHostMountDetail(raw);

    // Track before deferring: a container nested inside an outer chat element
    // hosts nothing but still has to forward the slot inward.
    trackOffer(event, detail.slotName);
    if (shouldDefer?.(event)) {
      return;
    }

    event.preventDefault();
    if (detail.kind === 'customRenderer') {
      // A live node the markdown element created, keeps writing to and
      // removes: re-parent it and nothing else. No inline spacing — the stack
      // gap lives on the `<slot>` placeholder in the element's own shadow CSS,
      // and a style attribute here would outrank the page stylesheet this
      // relocation exists to admit.
      detail.element.setAttribute('slot', detail.slotName);
      // Re-appending a node already parented here detaches and reattaches the
      // consumer's whole subtree, running its disconnect/connect teardown.
      if (detail.element.parentElement !== target) {
        placeHost(detail.element);
      }
      return;
    }
    let host = hosts.get(detail.slotName);
    if (!host) {
      host = document.createElement(detail.isInline ? 'span' : 'div');
      host.setAttribute('slot', detail.slotName);
      // No inline spacing, as for custom-renderer hosts: the `<slot>`
      // placeholder carries the stack gap. A margin here collapses with that
      // gap, and a style attribute would outrank page CSS.
      hosts.set(detail.slotName, host);
      placeHost(host);
    }
    // `?? ''` here and in `handleUpdate`: `html` is typed `string`, but the
    // emitter can be a third-party element this compiler never saw, and
    // `innerHTML = undefined` writes the literal string "undefined".
    if (host.innerHTML !== (detail.html ?? '')) {
      host.innerHTML = detail.html ?? '';
    }
  };

  const handleUpdate = (event: Event) => {
    const detail = (
      event as CustomEvent<{ slotName: string; html: string } | undefined>
    ).detail;
    if (!detail?.slotName) {
      return;
    }
    const host = hosts.get(detail.slotName);
    if (host && host.innerHTML !== (detail.html ?? '')) {
      host.innerHTML = detail.html ?? '';
    }
  };

  const releaseClaim = (slotName: string) => {
    senders.delete(slotName);
    if (slotNames.includes(slotName)) {
      slotNames = slotNames.filter((name) => name !== slotName);
      onSlotNamesChange?.(slotNames);
    }
    const host = hosts.get(slotName);
    if (host?.parentNode === target) {
      host.remove();
    }
    hosts.delete(slotName);
  };

  const connected: ConnectedController = {
    release: releaseClaim,
    owns: (sender) => ownsOffer(offerSeenBy(target, sender)),
  };

  const handleUnmount = (event: Event) => {
    const detail = (event as CustomEvent<{ slotName: string } | undefined>)
      .detail;
    if (detail?.slotName) {
      releaseClaim(detail.slotName);
    }
  };

  return {
    hosts,
    connect() {
      connectedControllers.set(target, connected);
      target.addEventListener(MOUNT, handleMount);
      target.addEventListener(UPDATE, handleUpdate);
      target.addEventListener(UNMOUNT, handleUnmount);
    },
    disconnect() {
      if (connectedControllers.get(target) === connected) {
        connectedControllers.delete(target);
      }
      pendingPrune = undefined;
      target.removeEventListener(MOUNT, handleMount);
      target.removeEventListener(UPDATE, handleUpdate);
      target.removeEventListener(UNMOUNT, handleUnmount);
      for (const host of hosts.values()) {
        if (host.parentNode === target) {
          host.remove();
        }
      }
      hosts.clear();
      // Slot names deliberately survive. `handleUpdate` drops an update whose
      // host is missing, so retention would strand a slot if only this element
      // cycled — it is safe because the markdown element is a shadow-including
      // descendant, so it cycles too, clears its own claims and re-offers a
      // mount rather than an update. Clearing here would also make that next
      // mount replace the consumer's list rather than extend it.
    },
  };
}

/**
 * Updates an ancestor-owned plugin fallback host.
 *
 * @reactHostProtocol update
 */
export interface MarkdownPluginHostUpdateDetail {
  /** Slot that identifies the accepted host. */
  slotName: string;
  /** Replacement HTML for the accepted host. */
  html: string;
}

/**
 * Releases an ancestor-owned renderer host.
 *
 * @reactHostProtocol unmount
 */
export interface MarkdownPluginHostUnmountDetail {
  /** Slot that identifies the host to release. */
  slotName: string;
}
