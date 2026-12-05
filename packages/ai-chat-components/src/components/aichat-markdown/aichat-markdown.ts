/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type {
  MarkdownPluginHostMountDetail,
  MarkdownPluginHostUpdateDetail,
  MarkdownPluginHostUnmountDetail,
} from './utils/plugin-host-container.js';
import { html, LitElement, PropertyValues, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { prefix } from '../../globals/settings.js';
import commonStyles from '../../globals/scss/common.scss?lit';
import styles from './aichat-markdown.scss?lit';
import throttle from 'lodash-es/throttle.js';
import { IS_PHONE } from '../../globals/utils/browser-utils.js';

import MarkdownIt from 'markdown-it';

import {
  markdownToTokenTree,
  type MarkdownItPlugin,
  type TokenTree,
} from './markdown-token-tree.js';
import type {
  MarkdownCustomRendererMountDetail,
  MarkdownPluginFallbackMountDetail,
} from './utils/plugin-host-container.js';
import {
  getMarkdownPluginHostOwners,
  getMarkdownPluginHostTargets,
  releaseMarkdownPluginHostClaims,
} from './utils/plugin-host-container.js';
import {
  renderMarkdownTree,
  type MarkdownCustomRenderers,
  type MarkdownRendererSlotDescriptor,
} from './markdown-renderer.js';
import {
  hasLikelyPartialTableTail,
  hasNodeAfterTable,
  hasTrailingTableToken,
} from './utils/streaming-table.js';
import { nextMarkdownInstanceId } from './utils/slot-names.js';
import { errorOnce } from '../../globals/internal/console.js';

const CONSOLE_PREFIX = '[carbon-ai-chat-components]';

/**
 * True if `node` is inside (or is) a light-DOM element with a `slot` attribute
 * set, up to (but not including) `boundary`. Portal hosts mounted by consumers
 * carry a `slot` attribute, so this is used to skip both `textContent`
 * contributions and observed mutations that originated inside a portal subtree.
 */
function isInsidePortalHost(node: Node, boundary: Node): boolean {
  let cur: Node | null = node;
  while (cur && cur !== boundary) {
    if (cur instanceof Element && cur.hasAttribute('slot')) {
      return true;
    }
    cur = cur.parentNode;
  }
  return false;
}

/**
 * Concatenates the markdown source from `element`'s light-DOM children,
 * skipping any `<element slot="…">` portal hosts so consumer-rendered overrides
 * don't contaminate the parsed markdown source.
 */
function readLightDomMarkdownSource(element: Element): string {
  let out = '';
  for (const child of Array.from(element.childNodes)) {
    if (child instanceof Element && child.hasAttribute('slot')) {
      continue;
    }
    if (child.nodeType === Node.TEXT_NODE) {
      out += child.nodeValue ?? '';
    } else if (child instanceof Element) {
      out += child.textContent ?? '';
    }
  }
  return out.trim();
}

/**
 * Renders markdown as Carbon-styled DOM. Streaming-friendly: incremental updates reparse the markdown source into a `TokenTree`, diff it against the prior tree to reuse stable subtrees, then walk it into a Lit `TemplateResult` — Lit's `repeat` directive keys off the diffed nodes so unchanged DOM stays put.
 *
 * ### Lifecycle
 *
 * 1. A property setter (or a light-DOM mutation) lands. `willUpdate` decides whether the change requires a reparse (`markdown`, `removeHTML`, `markdownItPlugins`) or only a re-render (translated strings, `streaming`, `sanitizeHTML`, `customRenderers`).
 * 2. `scheduleRender` throttles bursts to 100ms (leading + trailing).
 * 3. `renderMarkdown` parses (if needed) via {@link markdownToTokenTree}, then calls {@link renderMarkdownTree} to produce both a `TemplateResult` and a batch of {@link MarkdownRendererSlotDescriptor} records.
 * 4. After Lit commits, `updated()` runs `reconcileCustomRendererHosts` — that is where consumer-supplied `customRenderers` callbacks fire and plugin-fallback HTML is adopted into light-DOM slot hosts.
 *
 * ### Extensibility
 *
 * - {@link markdownItPlugins} runs after the built-in markdown-it plugins (markdown-it-attrs, highlight, task-lists). A new array identity rebuilds the markdown-it instance and forces a full reparse. Tokens introduced by a plugin that the native dispatch can't handle — either an unknown tag, or a plugin-overridden rule on a curated allow-list of leaf tokens — route through `md.renderer.render()` via `./utils/plugin-fallback.ts` and surface as `pluginFallback` descriptors. Their rendered HTML is adopted into a light-DOM slot host so consumer-supplied CSS (e.g. a KaTeX stylesheet on the host page) reaches it.
 * - {@link customRenderers} overrides per-element rendering for `table` and `codeBlock`. The renderer emits a named `<slot>` placeholder; the reconciler invokes the consumer's callback with the parsed data and appends the returned `HTMLElement` as a `<div slot="…">` light-DOM child. Returning the same element reference across renders avoids DOM churn.
 *
 * ### Light-DOM source adoption
 *
 * When the `markdown` property has never been set explicitly, the element treats its light-DOM text content as the initial source and watches for further mutations via a `MutationObserver`. Setting the property explicitly stops the observer — the property is then the authoritative source.
 *
 * Reading markdown from light-DOM text is deprecated, and 2.0.0 removes it. Set the `markdown` property instead.
 *
 * ### Related files
 *
 * - `./markdown-token-tree.ts` — markdown-it parse + tree builder + streaming-aware diff (with `cachedHtml` carry-forward for plugin-delegated tokens).
 * - `./markdown-renderer.ts` — `TokenTree` → Lit `TemplateResult`, plus descriptor collection.
 * - `./markdown-renderer-types.ts` — public ({@link MarkdownCustomRenderers}) and internal ({@link MarkdownRendererSlotDescriptor}, `RenderTokenTreeOptions`) contracts.
 * - `./utils/plugin-fallback.ts` — delegation to `md.renderer.render()` for plugin-introduced tokens.
 * - `./utils/streaming-table.ts` — heuristics that hold a streaming table in a skeleton "loading" state until its tail stabilizes.
 *
 * @element cds-aichat-markdown
 * @fires {CustomEvent<MarkdownPluginHostMountDetail>} cds-aichat-markdown-plugin-host-mount - Offers a renderer host. Call preventDefault() to transfer hosting to the listener.
 * @fires {CustomEvent<MarkdownPluginHostUpdateDetail>} cds-aichat-markdown-plugin-host-update - Updates HTML in a host accepted by an ancestor.
 * @fires {CustomEvent<MarkdownPluginHostUnmountDetail>} cds-aichat-markdown-plugin-host-unmount - Releases a host accepted by an ancestor.
 */
class CDSAIChatMarkdown extends LitElement {
  static get is() {
    return `${prefix}-aichat-markdown`;
  }

  static styles = [commonStyles, styles];

  /**
   * Sanitize any HTML included in the markdown. e.g. remove script tags, onclick handlers, etc.
   */
  @property({ type: Boolean, attribute: 'sanitize-html' })
  sanitizeHTML = false;

  /**
   * Remove all HTML from included markdown.
   */
  @property({ type: Boolean, attribute: 'remove-html' })
  removeHTML = false;

  /**
   * Internal storage for markdown content.
   * @internal
   */
  private _markdown = '';

  /**
   * Flag to temporarily allow internal markdown updates without marking as explicitly set.
   * @internal
   */
  private isInternalMarkdownUpdate = false;

  /**
   * Direct markdown source input.
   *
   * Set the source here. Writing it as the element's text content works on 1.x but is deprecated,
   * and 2.0.0 reads only this property.
   */
  @property({ type: String })
  get markdown(): string {
    return this._markdown;
  }
  set markdown(value: string) {
    const oldValue = this._markdown;
    this._markdown = value;

    // Track that markdown was explicitly set (not from Light DOM adoption)
    // Only mark as explicitly set if this is NOT an internal update
    if (!this.isInternalMarkdownUpdate) {
      this.markdownPropertyExplicitlySet = true;
      this.stopObservingLightDom();
    }

    this.requestUpdate('markdown', oldValue);
  }

  /**
   * If you are actively streaming, setting this to true can help prevent needless UI thrashing when writing
   * complex components (like a sortable and filterable table).
   */
  @property({ type: Boolean, attribute: 'streaming' })
  streaming = false;

  // Code snippet properties
  /** Enable syntax highlighting for any code fence blocks. */
  @property({ type: Boolean, attribute: 'code-snippet-highlight' })
  codeSnippetHighlight = true;

  /** Label for collapsing long code blocks. */
  @property({ type: String, attribute: 'code-snippet-show-less-text' })
  codeSnippetShowLessText = 'Show less';

  /** Label for expanding long code blocks. */
  @property({ type: String, attribute: 'code-snippet-show-more-text' })
  codeSnippetShowMoreText = 'Show more';

  /** Tooltip content for the copy action on code blocks. */
  @property({
    type: String,
    attribute: 'code-snippet-copy-button-tooltip-content',
  })
  codeSnippetCopyButtonTooltipContent = 'Copy code';

  /** Feedback text shown after copying code in code blocks. */
  @property({ type: String, attribute: 'code-snippet-feedback' })
  codeSnippetFeedback = 'Copied!';

  /** The number in milliseconds to determine how long the code block feedback tooltip should remain. */
  @property({ type: Number, attribute: 'code-snippet-feedback-timeout' })
  codeSnippetFeedbackTimeout = 2000;

  /** Formatter for the code block line count. */
  @property({ type: Object, attribute: false })
  codeSnippetGetLineCountText?: ({ count }: { count: number }) => string;

  /** Aria-label for code snippets when in read-only mode. */
  @property({ type: String, attribute: 'code-snippet-aria-label-readonly' })
  codeSnippetAriaLabelReadOnly = 'Code snippet';

  /** Aria-label for code snippets when in editable mode. */
  @property({ type: String, attribute: 'code-snippet-aria-label-editable' })
  codeSnippetAriaLabelEditable = 'Code editor';

  // Table properties
  /** Placeholder text for table filters. */
  @property({ type: String, attribute: 'table-filter-placeholder-text' })
  tableFilterPlaceholderText = 'Filter table...';

  /** Label for the previous page control in tables. */
  @property({ type: String, attribute: 'table-previous-page-text' })
  tablePreviousPageText = 'Previous page';

  /** Label for the next page control in tables. */
  @property({ type: String, attribute: 'table-next-page-text' })
  tableNextPageText = 'Next page';

  /** Label for the items-per-page control in tables. */
  @property({ type: String, attribute: 'table-items-per-page-text' })
  tableItemsPerPageText = 'Items per page:';

  /** Label for download of CSV of table data. */
  @property({ type: String, attribute: 'table-download-label-text' })
  tableDownloadLabelText = 'Download table data';

  /** Locale used for table pagination and formatting. */
  @property({ type: String, attribute: 'table-locale' })
  tableLocale = 'en';

  /** Optional formatter for supplemental pagination text. */
  @property({ type: Object, attribute: false })
  tableGetPaginationSupplementalText?: ({ count }: { count: number }) => string;

  /** Optional formatter for pagination status text. */
  @property({ type: Object, attribute: false })
  tableGetPaginationStatusText?: ({
    start,
    end,
    count,
  }: {
    start: number;
    end: number;
    count: number;
  }) => string;

  /**
   * Markdown-it plugins applied after the built-in plugins
   * (markdown-it-attrs, markdown-it-highlight, markdown-it-task-lists).
   * Changes force a reparse. Memoize this array — a new reference each render
   * rebuilds the markdown-it instance.
   */
  @property({ type: Array, attribute: false })
  markdownItPlugins?: MarkdownItPlugin[];

  /**
   * Per-element render overrides. For each `kind` whose callback is provided,
   * the markdown element emits a named `<slot>` placeholder in its shadow
   * DOM, then — after each render — invokes the callback with the parsed
   * data and adopts the returned `HTMLElement` as a `<div slot="…">`
   * light-DOM child of this element. Return `null` to fall back to the
   * default Carbon rendering. Returning the same element reference across
   * renders avoids DOM churn.
   *
   * Inside a chat, a container relocates the returned element into its own
   * light DOM — page DOM at the top of the chain — and this element forwards
   * it back into the named slot, so consumer-loaded page CSS reaches it.
   * Standalone (no chat ancestor), it stays a light-DOM child of this element.
   */
  @property({ attribute: false })
  customRenderers?: MarkdownCustomRenderers;

  /**
   * Descriptors collected during the most recent render task; consumed by
   * the `updated()` reconcile to invoke {@link customRenderers} callbacks.
   * @internal
   */
  private latestRendererDescriptors: MarkdownRendererSlotDescriptor[] = [];

  /**
   * Light-DOM slot hosts adopted on behalf of {@link customRenderers}, keyed
   * by slot name. Reused across renders for stable identity.
   * @internal
   */
  private slotHosts: Map<string, HTMLElement> = new Map();

  private slotHostParents = new WeakMap<HTMLElement, Node | null>();

  /**
   * `<slot name=X slot=X>` forwarders minted for {@link customRenderers} hosts
   * an outer listener relocated into its own light DOM, keyed by slot name.
   *
   * Appended imperatively rather than rendered: Lit commits into the shadow
   * root, and this hop has to be a light-DOM child of this element to gather
   * the relocated host out of the chat element's light DOM and hand it to the
   * shadow `<slot>` the renderer emitted. Minted where the claim is read
   * rather than by a subscriber, because the mount event fires once per host
   * and is never replayed — a listener that subscribes later cannot mint it.
   * @internal
   */
  private rendererForwarders: Map<string, HTMLSlotElement> = new Map();

  /**
   * Namespace appended to every slot name this element mints, so two markdown
   * elements rendering identical markdown never collide in the shared
   * page-level host container a chat container hoists slot hosts into.
   *
   * Assigned in the field initializer (construction) rather than
   * `connectedCallback`, which runs again after a DOM move — the namespace, and
   * therefore every slot name and every adopted host, must survive a
   * disconnect/reconnect.
   * @internal
   */
  private readonly slotNamespace = nextMarkdownInstanceId();

  /**
   * Slot names whose host was created by an outer listener (a chat container
   * that called `preventDefault()` on the host-mount event). We track these so
   * we can fire matching unmount events without trying to remove a host we
   * never appended.
   * @internal
   */
  private delegatedPluginSlots: Set<string> = new Set();

  /**
   * The markdown-it instance produced by the most recent parse. Forwarded into
   * the renderer so unknown tokens can fall back to `md.renderer.render()`.
   * @internal
   */
  private markdownItInstance?: MarkdownIt;

  /**
   * @internal
   */
  private needsReparse = false;

  /**
   * Tracks the latest asynchronous rendering work so callers waiting on `updateComplete` know when throttled updates are done.
   *
   * @internal
   */
  private renderTask: Promise<void> | null = null;

  private hasRenderedStreamingTableLoadingFrame = false;
  /**
   * The most recent tree parsed while in streaming table loading mode, held back
   * from rendering. It seeds `previousTreeForDiff`, so the tick that leaves loading
   * mode without a reparse still renders the content staged during it.
   * @internal
   */
  private stagedStreamingTokenTree: TokenTree | null = null;

  /**
   * @internal
   */
  private isStreamingTableLoadingMode = false;

  /**
   * @internal
   */
  private hasConnected = false;

  private pendingDisconnect: object | null = null;

  private connectedAncestors: Node[] = [];

  private connectedControllerTargets: HTMLElement[] = [];

  private connectedOwners: HTMLElement[] = [];

  /**
   * Tracks whether the markdown property has been explicitly set by the user.
   * When false, the component will monitor Light DOM changes.
   * @internal
   */
  private markdownPropertyExplicitlySet = false;

  /**
   * MutationObserver to monitor Light DOM changes when markdown property isn't explicitly set.
   * @internal
   */
  private lightDomObserver: MutationObserver | null = null;

  /**
   * Generation counter for Light DOM mutation processing. Incremented when a
   * mutation is observed and decremented when the resulting microtask
   * completes. `updateComplete` waits while the counter is non-zero.
   * @internal
   */
  private pendingLightDomMutations = 0;

  connectedCallback() {
    const ancestors: Node[] = [this];
    let ancestor: Node | null = this.parentNode;
    while (ancestor) {
      ancestors.push(ancestor);
      ancestor =
        ancestor instanceof ShadowRoot ? ancestor.host : ancestor.parentNode;
    }
    const controllerTargets = getMarkdownPluginHostTargets(this);
    const sameControllers =
      controllerTargets.length === this.connectedControllerTargets.length &&
      controllerTargets.every(
        (target, index) => target === this.connectedControllerTargets[index]
      );
    // A surface still above this element may stop owning its offers, as when
    // it moves from the surface's shadow tree into its light DOM. Its hosts
    // then go back to being offered, so the surface's own rule decides again.
    const owners = getMarkdownPluginHostOwners(this);
    const sameOwners =
      owners.length === this.connectedOwners.length &&
      owners.every((owner, index) => owner === this.connectedOwners[index]);
    // External event listeners have no registered owner to compare.
    const unknownClaim =
      this.connectedControllerTargets.length === 0 &&
      this.delegatedPluginSlots.size > 0;
    const sameAncestors =
      ancestors.length === this.connectedAncestors.length &&
      ancestors.every(
        (ancestor, index) => ancestor === this.connectedAncestors[index]
      );
    const movedWithinTask =
      this.pendingDisconnect !== null &&
      sameControllers &&
      sameOwners &&
      (!unknownClaim || sameAncestors);
    const reofferLocalHosts =
      movedWithinTask && controllerTargets.length === 0 && !sameAncestors;
    if (this.pendingDisconnect !== null && !movedWithinTask) {
      this.releaseRendererHosts();
    }
    this.pendingDisconnect = null;
    this.connectedAncestors = ancestors;
    this.connectedControllerTargets = controllerTargets;
    this.connectedOwners = owners;
    super.connectedCallback();
    this.hasConnected = true;
    if (reofferLocalHosts) {
      this.reofferLocalHosts();
    }

    if (IS_PHONE) {
      this.setAttribute('phone', '');
    }

    this.adoptLightDomMarkdown();

    // Task-list checkbox toggles bubble (composed) out of the rendered
    // `cds-checkbox` elements; one delegated listener forwards them to a
    // consumer `checklist.onToggle`.
    this.addEventListener(
      'cds-checkbox-changed',
      this.handleChecklistToggle as EventListener
    );

    // A same-task move keeps the existing renderer results and their state.
    if (!movedWithinTask) {
      this.needsReparse = true;
      this.scheduleRender();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener(
      'cds-checkbox-changed',
      this.handleChecklistToggle as EventListener
    );
    this.stopObservingLightDom();
    const pending = {};
    this.pendingDisconnect = pending;
    queueMicrotask(() => {
      if (this.pendingDisconnect !== pending || this.isConnected) {
        return;
      }
      this.pendingDisconnect = null;
      this.releaseRendererHosts();
      this.connectedAncestors = [];
      this.connectedControllerTargets = [];
    });
  }

  private releaseSlotHost(slotName: string) {
    const host = this.slotHosts.get(slotName);
    if (host && host.parentNode === this.slotHostParents.get(host)) {
      host.remove();
    }
    if (host) {
      this.slotHostParents.delete(host);
    }
    this.slotHosts.delete(slotName);
  }

  private releaseRendererHosts() {
    for (const slotName of this.slotHosts.keys()) {
      this.releaseSlotHost(slotName);
    }
    for (const slotName of this.delegatedPluginSlots.keys()) {
      this.retireDelegatedSlot(slotName);
    }
    this.latestRendererDescriptors = [];
  }

  /**
   * Delegated handler for `cds-checkbox-changed` from rendered task-list
   * checkboxes. Resolves the toggled checkbox via the composed event path (a
   * host listener would otherwise see a retargeted `event.target`), reads the
   * identity stamped by the task-list plugin, and forwards the new state to a
   * consumer `checklist.onToggle`.
   */
  private handleChecklistToggle = (event: Event): void => {
    const onToggle = this.customRenderers?.checklist?.onToggle;
    if (!onToggle) {
      return;
    }
    const checkbox = event
      .composedPath()
      .find(
        (target): target is HTMLElement =>
          target instanceof HTMLElement &&
          target.tagName.toLowerCase() === 'cds-checkbox'
      );
    const id = checkbox?.getAttribute('data-cds-aichat-checklist-id');
    if (!checkbox || id == null) {
      // Not a stamped task-list checkbox — ignore unrelated cds-checkboxes.
      return;
    }
    const checked = !!(event as CustomEvent<{ checked?: boolean }>).detail
      ?.checked;
    const label =
      checkbox.closest('cds-list-item, li')?.textContent?.trim() ?? '';
    onToggle({ id, label, checked });
  };

  private adoptLightDomMarkdown() {
    // Backward compatibility: treat static light-DOM text as initial markdown
    // when the explicit `markdown` property was not provided.
    if (!this.markdownPropertyExplicitlySet) {
      const lightDomMarkdown = readLightDomMarkdownSource(this);
      if (lightDomMarkdown) {
        // Set markdown without triggering the "explicitly set" flag
        this.isInternalMarkdownUpdate = true;
        this.markdown = lightDomMarkdown;
        this.isInternalMarkdownUpdate = false;
      }

      // Start observing Light DOM changes only if markdown property wasn't explicitly set
      this.startObservingLightDom();
    }
  }

  private startObservingLightDom() {
    if (this.lightDomObserver || this.markdownPropertyExplicitlySet) {
      return;
    }

    this.lightDomObserver = new MutationObserver((records) => {
      // Only update from Light DOM if markdown property still hasn't been explicitly set
      if (!this.markdownPropertyExplicitlySet) {
        // Mutations that happened entirely inside a portal host (a light-DOM
        // child with a `slot` attribute) are noise from the consumer's
        // overrides re-rendering — they don't change the markdown source.
        const relevant = records.filter(
          (record) => !isInsidePortalHost(record.target, this)
        );
        if (relevant.length === 0) {
          return;
        }

        // Process the mutation in a microtask so the DOM has settled. Track
        // it via a counter so `updateComplete` can await any concurrent
        // mutations without the fragility of a single-slot promise field.
        this.pendingLightDomMutations += 1;
        Promise.resolve()
          .then(() => {
            const lightDomMarkdown = readLightDomMarkdownSource(this);
            if (this.markdown !== lightDomMarkdown) {
              this.isInternalMarkdownUpdate = true;
              this.markdown = lightDomMarkdown;
              this.isInternalMarkdownUpdate = false;
            }
          })
          .finally(() => {
            this.pendingLightDomMutations -= 1;
          });
      } else {
        // If markdown was explicitly set, stop observing
        this.stopObservingLightDom();
      }
    });

    this.lightDomObserver.observe(this, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  private stopObservingLightDom() {
    if (this.lightDomObserver) {
      this.lightDomObserver.disconnect();
      this.lightDomObserver = null;
    }
  }

  protected willUpdate(changed: PropertyValues<this>) {
    // Handle initial render case: if markdown was set before connectedCallback,
    // Lit won't report it as "changed" but we still need to parse it
    const isInitialRender = !this.hasConnected && this.markdown;

    if (
      changed.has('removeHTML') ||
      changed.has('markdown') ||
      changed.has('markdownItPlugins') ||
      isInitialRender
    ) {
      // Properties that affect token tree structure require full reparse
      // - removeHTML: toggles post-parse HTML-token stripping
      // - markdown: updates the source text to parse
      // - markdownItPlugins: swaps the markdown-it instance, new parser rules
      // - isInitialRender: ensures pre-set markdown gets parsed on first render
      this.needsReparse = true;
      this.scheduleRender();
    } else if (
      // Properties that only affect rendering can skip reparsing
      // - sanitizeHTML: applies DOMPurify during render, doesn't change tokens
      // - string properties: change translated strings in rendered output
      // - streaming: affects loading states in rendered output
      // - customRenderers: only changes which tokens emit a slot
      changed.has('sanitizeHTML') ||
      changed.has('streaming') ||
      changed.has('customRenderers') ||
      // Code snippet properties
      changed.has('codeSnippetHighlight') ||
      changed.has('codeSnippetShowLessText') ||
      changed.has('codeSnippetShowMoreText') ||
      changed.has('codeSnippetCopyButtonTooltipContent') ||
      changed.has('codeSnippetFeedback') ||
      changed.has('codeSnippetFeedbackTimeout') ||
      changed.has('codeSnippetGetLineCountText') ||
      changed.has('codeSnippetAriaLabelReadOnly') ||
      changed.has('codeSnippetAriaLabelEditable') ||
      // Table properties
      changed.has('tableFilterPlaceholderText') ||
      changed.has('tablePreviousPageText') ||
      changed.has('tableNextPageText') ||
      changed.has('tableItemsPerPageText') ||
      changed.has('tableDownloadLabelText') ||
      changed.has('tableLocale') ||
      changed.has('tableGetPaginationSupplementalText') ||
      changed.has('tableGetPaginationStatusText')
    ) {
      this.scheduleRender();
    }
  }

  /**
   * @internal
   */
  @state()
  tokenTree: TokenTree = {
    key: 'root',
    token: {
      type: 'root',
      tag: '',
      nesting: 0,
      level: 0,
      content: '',
      attrs: null,
      children: null,
      markup: '',
      block: true,
      hidden: false,
      map: null,
      info: '',
      meta: null,
    },
    children: [],
  };

  /**
   * @internal
   */
  @state()
  renderedContent: TemplateResult | null = null;

  /**
   * Throttled function that updates the rendered content.
   * If needsReparse is true, parses markdown into a token tree first.
   * Otherwise, just re-renders the existing token tree with current settings.
   *
   * @internal
   */
  private renderMarkdown = async () => {
    try {
      const markdownContent = this.markdown ?? '';
      const previousTreeForDiff =
        this.stagedStreamingTokenTree ?? this.tokenTree;
      let nextTokenTree = previousTreeForDiff;

      if (this.needsReparse) {
        // First, we take the markdown we were given and use the markdown-it parser to turn is into a tree we can
        // transform into Lit components and compare smartly to avoid re-renders of components that were already
        // rendered when the markdown is updated (likely by streaming, but possibly by an edit somewhere in the
        // middle). It takes the current tokenTree as an argument for quick diffing to avoid re-creating parts
        // of the tree.
        const parsed = markdownToTokenTree(
          markdownContent,
          previousTreeForDiff,
          {
            removeHtml: this.removeHTML,
            markdownItPlugins: this.markdownItPlugins,
          }
        );
        nextTokenTree = parsed.tree;
        this.markdownItInstance = parsed.md;
        this.needsReparse = false;
      }

      const hasStreamingTailTable =
        Boolean(this.streaming) && hasTrailingTableToken(nextTokenTree);
      const hasParsedNodeAfterTable = hasNodeAfterTable(nextTokenTree);

      if (!this.streaming) {
        this.isStreamingTableLoadingMode = false;
      } else if (this.isStreamingTableLoadingMode) {
        if (
          hasParsedNodeAfterTable &&
          !hasLikelyPartialTableTail(markdownContent)
        ) {
          this.isStreamingTableLoadingMode = false;
        }
      } else if (hasStreamingTailTable) {
        this.isStreamingTableLoadingMode = true;
      }

      // Render-and-stash helper. Each invocation produces a fresh batch of
      // renderer-slot descriptors; the `updated()` reconcile then invokes
      // the consumer's `customRenderers` callbacks for each descriptor and
      // adopts the returned `HTMLElement` as a light-DOM slot host.
      const renderAndDispatch = (tree: TokenTree): void => {
        const { template, batch } = renderMarkdownTree(tree, {
          sanitize: this.sanitizeHTML,
          streaming: this.streaming,
          // Code snippet properties
          codeSnippetHighlight: this.codeSnippetHighlight,
          codeSnippetShowLessText: this.codeSnippetShowLessText,
          codeSnippetShowMoreText: this.codeSnippetShowMoreText,
          codeSnippetCopyButtonTooltipContent:
            this.codeSnippetCopyButtonTooltipContent,
          codeSnippetFeedback: this.codeSnippetFeedback,
          codeSnippetFeedbackTimeout: this.codeSnippetFeedbackTimeout,
          codeSnippetGetLineCountText: this.codeSnippetGetLineCountText,
          codeSnippetAriaLabelReadOnly: this.codeSnippetAriaLabelReadOnly,
          codeSnippetAriaLabelEditable: this.codeSnippetAriaLabelEditable,
          // Table properties
          tableFilterPlaceholderText: this.tableFilterPlaceholderText,
          tablePreviousPageText: this.tablePreviousPageText,
          tableNextPageText: this.tableNextPageText,
          tableItemsPerPageText: this.tableItemsPerPageText,
          tableDownloadLabelText: this.tableDownloadLabelText,
          tableLocale: this.tableLocale,
          tableGetPaginationSupplementalText:
            this.tableGetPaginationSupplementalText,
          tableGetPaginationStatusText: this.tableGetPaginationStatusText,
          // Custom-renderer hooks
          customRenderers: this.customRenderers,
          slotNamespace: this.slotNamespace,
          projectionHost: this,
          md: this.markdownItInstance,
        });
        this.renderedContent = template;
        this.latestRendererDescriptors = batch;
      };

      if (this.streaming && this.isStreamingTableLoadingMode) {
        if (!this.hasRenderedStreamingTableLoadingFrame) {
          if (nextTokenTree !== this.tokenTree) {
            this.tokenTree = nextTokenTree;
          }
          renderAndDispatch(nextTokenTree);
          this.hasRenderedStreamingTableLoadingFrame = true;
          this.stagedStreamingTokenTree = null;
        } else {
          this.stagedStreamingTokenTree = nextTokenTree;
        }
        return;
      }

      // Never prefer the staged tree here: when nothing was reparsed `nextTokenTree`
      // *is* the staged tree (see `previousTreeForDiff` above), and when something
      // was, it came from newer source.
      this.stagedStreamingTokenTree = null;
      this.hasRenderedStreamingTableLoadingFrame = false;
      if (nextTokenTree !== this.tokenTree) {
        this.tokenTree = nextTokenTree;
      }

      // Next we take that tree and transform it into Lit content to be rendered into the template.
      // this.renderedContent is what is rendered in the template directly.
      renderAndDispatch(nextTokenTree);
    } catch (error) {
      errorOnce(
        this,
        'parse',
        `${CONSOLE_PREFIX} Failed to parse markdown`,
        error
      );
    }
  };

  /**
   * @internal
   */
  private scheduleRender = throttle(
    () => {
      // Lit's getter/setter pipeline can schedule multiple renders quickly.
      // We capture the active render promise so we can report completion later.
      const task = this.renderMarkdown();
      const trackedTask = task.finally(() => {
        if (this.renderTask === trackedTask) {
          this.renderTask = null;
        }
      });

      this.renderTask = trackedTask;
      return trackedTask;
    },
    100,
    { leading: true, trailing: true }
  );

  protected async getUpdateComplete(): Promise<boolean> {
    // `updateComplete` is Lit's public hook for consumers/tests to await
    // all pending work. Because we throttle renders, the base implementation
    // might resolve before the throttled callback runs. Overriding this
    // method lets us flush the throttle and await the render promise so
    // callers can reliably wait for `renderedContent` to update.
    const result = await super.getUpdateComplete();

    const flushResult = (
      this.scheduleRender as {
        flush?: () => Promise<void> | void;
      }
    ).flush?.();

    if (flushResult instanceof Promise) {
      await flushResult;
    }

    if (this.renderTask) {
      await this.renderTask;
    }

    // Drain any in-flight Light DOM mutation microtasks and their resulting
    // renders. Each iteration yields the event loop so newly enqueued
    // mutations can settle; the counter goes back to zero once everything
    // has flushed.
    while (this.pendingLightDomMutations > 0) {
      await Promise.resolve();

      const postMutationFlush = (
        this.scheduleRender as {
          flush?: () => Promise<void> | void;
        }
      ).flush?.();

      if (postMutationFlush instanceof Promise) {
        await postMutationFlush;
      }

      if (this.renderTask) {
        await this.renderTask;
      }
    }

    return result;
  }

  protected updated(changed: PropertyValues<this>) {
    super.updated(changed);
    this.reconcileCustomRendererHosts();
  }

  /**
   * Offers a host to a chat container and records the claim. The innermost
   * hop back to the host is minted before the offer: the claimant fills the
   * host while it handles the event, and content that connects then must
   * already be slotted. An unclaimed offer removes the hop again.
   * @internal
   */
  private offerHost(detail: MarkdownPluginHostMountDetail): boolean {
    const slotName = detail.slotName;
    const forwarder = document.createElement('slot');
    forwarder.setAttribute('name', slotName);
    forwarder.setAttribute('slot', slotName);
    this.appendChild(forwarder);
    const mountEvent = new CustomEvent<MarkdownPluginHostMountDetail>(
      'cds-aichat-markdown-plugin-host-mount',
      { bubbles: true, composed: true, cancelable: true, detail }
    );
    this.dispatchEvent(mountEvent);
    if (!mountEvent.defaultPrevented) {
      forwarder.remove();
      return false;
    }
    this.delegatedPluginSlots.add(slotName);
    this.rendererForwarders.set(slotName, forwarder);
    return true;
  }

  private reofferLocalHosts() {
    for (const descriptor of this.latestRendererDescriptors) {
      const slotName = descriptor.slotName;
      const host = this.slotHosts.get(slotName);
      if (!host || host.parentNode !== this) {
        continue;
      }
      if (descriptor.kind === 'pluginFallback') {
        if (
          this.offerHost({
            kind: 'pluginFallback',
            slotName: descriptor.slotName,
            html: descriptor.html,
            isInline: descriptor.isInline,
          })
        ) {
          this.releaseSlotHost(slotName);
        }
      } else {
        this.offerHost({
          kind: 'customRenderer',
          slotName: descriptor.slotName,
          element: host,
          isInline: false,
        });
        this.slotHostParents.set(host, host.parentNode);
      }
    }
  }

  /**
   * Drops a claim: retires the forwarder minted for it, if any, then tells the
   * container to let go.
   *
   * The forwarder goes first. An assigned node suppresses the shadow slot's
   * fallback content for as long as it exists, so a surviving forwarder turns
   * a removed host into a blank region instead of the default rendering.
   * @internal
   */
  private retireDelegatedSlot(slotName: string) {
    this.rendererForwarders.get(slotName)?.remove();
    this.rendererForwarders.delete(slotName);
    this.delegatedPluginSlots.delete(slotName);
    releaseMarkdownPluginHostClaims(this.connectedControllerTargets, slotName);
    this.dispatchEvent(
      new CustomEvent<MarkdownPluginHostUnmountDetail>(
        'cds-aichat-markdown-plugin-host-unmount',
        {
          bubbles: true,
          composed: true,
          detail: { slotName },
        }
      )
    );
  }

  /**
   * Invoke the consumer's `customRenderers` callbacks once per descriptor and
   * adopt their returned `HTMLElement` as a `<span slot="…">` (for inline
   * plugin tokens) or `<div slot="…">` (block tokens and consumer renderers)
   * light-DOM child. Hosts persist across renders so a consumer returning the
   * same element reference produces no DOM churn; hosts whose slot names
   * dropped out of the latest descriptor batch are removed.
   *
   * @internal
   */
  private reconcileCustomRendererHosts() {
    const renderers = this.customRenderers;
    const descriptors = this.latestRendererDescriptors;
    const wanted = new Set<string>();

    for (const descriptor of descriptors) {
      if (descriptor.kind === 'pluginFallback') {
        wanted.add(descriptor.slotName);

        // Offer the slot to a chat-container ancestor first. The chain
        // appends the host to its OWN light DOM (page DOM at the top of the
        // chain) so external CSS (e.g. a KaTeX stylesheet on the host page)
        // reaches the plugin output. If a listener calls preventDefault, it
        // has taken over hosting and we skip the local appendChild path.
        const alreadyDelegated = this.delegatedPluginSlots.has(
          descriptor.slotName
        );
        if (!alreadyDelegated && !this.slotHosts.has(descriptor.slotName)) {
          this.offerHost({
            kind: 'pluginFallback',
            slotName: descriptor.slotName,
            html: descriptor.html,
            isInline: descriptor.isInline,
          } satisfies MarkdownPluginFallbackMountDetail);
        } else if (alreadyDelegated) {
          // The chain owns this slot; push HTML updates through a second
          // event so streaming chunks reach the page-level host element.
          this.dispatchEvent(
            new CustomEvent<MarkdownPluginHostUpdateDetail>(
              'cds-aichat-markdown-plugin-host-update',
              {
                bubbles: true,
                composed: true,
                detail: {
                  slotName: descriptor.slotName,
                  html: descriptor.html,
                },
              }
            )
          );
        }

        if (this.delegatedPluginSlots.has(descriptor.slotName)) {
          continue;
        }

        // Fallback: no outer listener took over (standalone usage, e.g.
        // storybook). Adopt the host as our own light-DOM child, matching
        // the pre-event behavior so existing tests/stories keep working.
        let host = this.slotHosts.get(descriptor.slotName);
        if (!host) {
          const tag = descriptor.isInline ? 'span' : 'div';
          host = document.createElement(tag);
          host.setAttribute('slot', descriptor.slotName);
          this.slotHosts.set(descriptor.slotName, host);
          this.appendChild(host);
          this.slotHostParents.set(host, host.parentNode);
        }
        // Only rewrite innerHTML when the plugin output actually changed;
        // streaming re-renders frequently land here with the same HTML.
        if (host.innerHTML !== descriptor.html) {
          host.innerHTML = descriptor.html;
        }
        continue;
      }

      const callback = renderers?.[descriptor.kind];
      if (!callback) {
        continue;
      }
      let result: HTMLElement | null;
      try {
        result = (
          callback as (
            args: Parameters<NonNullable<typeof callback>>[0]
          ) => HTMLElement | null
        )({
          ...descriptor.data,
          token: descriptor.token,
          slotName: descriptor.slotName,
        });
      } catch (error) {
        errorOnce(
          this,
          `renderer:${descriptor.kind}`,
          `[carbon-ai-chat-components] customRenderers.${descriptor.kind} threw`,
          error
        );
        continue;
      }
      if (result == null) {
        this.releaseSlotHost(descriptor.slotName);
        continue;
      }
      wanted.add(descriptor.slotName);
      let host = this.slotHosts.get(descriptor.slotName);
      if (!host) {
        host = document.createElement('div');
        host.setAttribute('slot', descriptor.slotName);
        this.slotHosts.set(descriptor.slotName, host);

        // Offer the host to a chat-container ancestor so it lives in page
        // light DOM, where consumer-loaded global CSS (e.g. `@carbon/styles`
        // for a returned `@carbon/react` component) can reach it — the markdown
        // element's own light DOM sits inside the chat's shadow root, where it
        // cannot. Mirrors the plugin-fallback path above, but forwards the live
        // host element instead of an HTML string; the markdown element keeps
        // ownership of the host's content across renders, and mints the slot
        // hop back to it below. If no ancestor takes over (standalone usage,
        // e.g. storybook), host it locally.
        const claimed = this.offerHost({
          kind: 'customRenderer',
          slotName: descriptor.slotName,
          element: host,
          isInline: false,
        } satisfies MarkdownCustomRendererMountDetail);
        if (!claimed) {
          this.appendChild(host);
        }
        this.slotHostParents.set(host, host.parentNode);
      }
      if (host.firstChild !== result || host.childNodes.length !== 1) {
        host.replaceChildren(result);
      }
    }

    for (const slotName of this.slotHosts.keys()) {
      if (!wanted.has(slotName)) {
        this.releaseSlotHost(slotName);
      }
    }

    // Drop claims whose descriptor disappeared (a streaming chunk removed a
    // math node, a `customRenderers` callback returned null): the host was
    // already detached above, so this retires the hop and announces.
    for (const slotName of this.delegatedPluginSlots.keys()) {
      if (!wanted.has(slotName)) {
        this.retireDelegatedSlot(slotName);
      }
    }
  }

  protected render() {
    const { renderedContent } = this;
    return html`<div class="cds-aichat-markdown-stack">
      ${renderedContent}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-markdown': CDSAIChatMarkdown;
  }
}

export { CDSAIChatMarkdown };
export default CDSAIChatMarkdown;
