/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Walks a `TokenTree` and emits a Lit `TemplateResult` plus a batch of {@link MarkdownRendererSlotDescriptor} records the markdown element consumes during its `updated()` reconcile. External callers should go through {@link renderMarkdownTree} so the batch isn't accidentally dropped.
 *
 * ### Dispatch precedence
 *
 * Per token, in order:
 *
 * 1. **Consumer override** — `options.customRenderers`. For `table`/`codeBlock` the renderer emits a named `<slot>` placeholder and records a descriptor; the markdown element's `updated()` invokes the consumer callback later. For `link`/`image` the callback runs synchronously here as an attribute transform (no slot, no descriptor); `checklist` adjusts the rendered `cds-checkbox` (its toggles are delivered by a listener on the markdown element).
 * 2. **Plugin-overridden rule** — `shouldDelegateToPluginRule(token, md)` is true when a user-supplied markdown-it plugin overrode the renderer rule for one of the curated leaf tokens in `PLUGIN_DELEGABLE_TOKEN_TYPES` (`fence`, `image`, `code_inline`, `html_block`). The token routes through `renderFallback` and surfaces as a `pluginFallback` descriptor.
 * 3. **Native Lit dispatch** — the hand-written `renderWithStaticTag` switch. Kept flat (rather than a tag-to-renderer map) so the per-tag exceptions — task-list passthrough, Carbon `cds-unordered-list` / `cds-ordered-list` wrappers, automatic `target="_blank"` on `<a>`, image plugin delegation — stay easy to grep.
 * 4. **Unknown plugin-introduced token** — anything not natively handled falls through to `renderFallback`, so plugins that register `md.renderer.rules[type]` (footnote, deflist, custom containers, emoji) just work.
 *
 * ### Slot contract
 *
 * {@link MarkdownRendererSlotDescriptor} (defined in `./markdown-renderer-types.ts`) is the bridge between this module and `./markdown.ts`. This module appends descriptors via `recordCustomRender`; the markdown element's `reconcileCustomRendererHosts` consumes them, invokes consumer callbacks (or adopts plugin-fallback HTML) and attaches the result as a light-DOM `<div slot="…">` host (or `<span>` for inline plugin output).
 */

import DOMPurify from 'dompurify';
import { InlineMarkdownError } from './utils/inline-validation.js';
import { html, TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { Token } from 'markdown-it';
import '@carbon/web-components/es/components/list/index.js';
import '@carbon/web-components/es/components/checkbox/index.js';
import '../../code-snippet/index.js';
import '../../card/index.js';
import '../../table/index.js';
import { defaultLineCountText } from '../../code-snippet/src/formatters.js';

import { renderTable } from './utils/table-helpers.js';
import {
  projectedInlinePlugin,
  projectInlineRun,
} from './utils/inline-run-projection.js';
import {
  combineConsecutiveHtmlInline,
  combineSplitHtmlBlocks,
} from './utils/html-helpers.js';
import {
  htmlContainer,
  sanitizeHtmlContent,
  spread,
} from './utils/lit-directives.js';
import {
  isNativelyHandled,
  renderFallback,
  shouldDelegateToPluginRule,
} from './utils/plugin-fallback.js';
import {
  MARKDOWN_SLOT_PREFIX,
  withInstanceNamespace,
} from './utils/slot-names.js';
import { type TokenTree } from './markdown-token-tree.js';
import type {
  MarkdownRendererLinkResult,
  MarkdownRendererSlotDescriptor,
  RenderTokenTreeOptions,
} from './markdown-renderer-types.js';

// Re-export types so existing imports of these from this module keep working.
export type {
  MarkdownCustomRenderers,
  MarkdownRendererChecklist,
  MarkdownRendererChecklistItemArgs,
  MarkdownRendererChecklistToggleArgs,
  MarkdownRendererCodeBlockArgs,
  MarkdownRendererCodeBlockData,
  MarkdownRendererImageArgs,
  MarkdownRendererImageResult,
  MarkdownRendererLinkArgs,
  MarkdownRendererLinkResult,
  MarkdownRendererSlotDescriptor,
  MarkdownRendererTableArgs,
  MarkdownRendererTableData,
  RenderTokenTreeOptions,
} from './markdown-renderer-types.js';

/**
 * Slot name for an overridable token — unique across the page, stable across
 * streaming ticks. Three parts:
 *
 * - `startLine` (not the full `token.map`) so the name doesn't change when the
 *   token's `endLine` advances during streaming;
 * - `currentIndex` from the parent context, disambiguating siblings that share
 *   a start line (rare but possible);
 * - the owning element's namespace, because slot hosts from every markdown
 *   element on the page are hoisted into one shared light-DOM container and
 *   projected back by name (see `./utils/slot-names.js`).
 */
function slotNameFor(
  kind: 'table' | 'codeBlock',
  token: Token,
  options: RenderTokenTreeOptions
): string {
  const startLine = token.map?.[0] ?? 0;
  const index = options.context?.currentIndex ?? 0;
  return withInstanceNamespace(
    `${MARKDOWN_SLOT_PREFIX}-${kind}-${startLine}-${index}`,
    options
  );
}

/**
 * Drops attributes DOMPurify considers unsafe (event handlers, `javascript:`
 * URLs, etc.) from a plain attr object. Used both for the parsed token attrs
 * and for attributes a consumer `link`/`image` renderer merges in — the latter
 * bypass the token-attr pass, so they must be re-checked here.
 */
function sanitizeAttrs(attrs: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(attrs).filter(([key, value]) => {
      // Use DOMPurify to check if attribute is safe
      const fragment = DOMPurify.sanitize(`<a ${key}="${value}">`, {
        RETURN_DOM: true,
      });
      // A null result means DOMPurify kept nothing, so drop the attribute.
      if (!fragment) {
        return false;
      }
      const element = fragment.firstChild as Element | null;
      return element?.getAttribute(key) !== null;
    })
  );
}

/**
 * Concatenates the plain-text content of a node's descendants. A lossy
 * convenience for consumer `link`/`checklist` callbacks that want the visible
 * text; the rich children still render through the normal dispatch.
 */
function extractText(node: TokenTree): string {
  const { token, children } = node;
  if (children && children.length > 0) {
    return children.map(extractText).join('');
  }
  return token.content ?? '';
}

function renderChildTokenTrees(
  children: TokenTree[],
  options: RenderTokenTreeOptions,
  childContext?: RenderTokenTreeOptions['context']
): TemplateResult {
  const normalizedChildren = combineConsecutiveHtmlInline(
    combineSplitHtmlBlocks(children)
  );

  if (options.inline) {
    return html`${normalizedChildren.map((child, index) =>
      renderInlineChild(child, {
        ...options,
        context: {
          ...childContext,
          parentChildren: normalizedChildren,
          currentIndex: index,
        },
      })
    )}`;
  }

  // Multiple or complex children: use repeat for stable keying
  return html`${repeat(
    normalizedChildren,
    (child, index) => {
      // Key by start line + type + tag rather than array index so blocks keep
      // a stable identity when earlier siblings transiently merge/split during
      // streaming re-parses (which would otherwise re-key and remount later
      // blocks — e.g. remounting a code snippet and reloading its editor). We
      // use `token.map?.[0]` (start line, like `slotNameFor`) rather than the
      // node's `key`/`generateKey`, whose embedded end line advances every tick.
      const startLine = child.token.map?.[0] ?? index;
      const stableKey = `${startLine}:${child.token.type}:${child.token.tag}`;

      if (child.token.type?.includes('table')) {
        return `table-${stableKey}`;
      }

      return `stable-${stableKey}`;
    },
    (child, index) => {
      const result = renderTokenTree(child, {
        ...options,
        context: {
          ...childContext,
          parentChildren: normalizedChildren,
          currentIndex: index,
        },
      });
      // Ensure we never return undefined, which Lit would render as the string "undefined"
      return result ?? html``;
    }
  )}`;
}

/**
 * An inline child that a plugin owns renders through the plugin's rule alone.
 * Rendering its subtree first would run host callbacks for output the plugin
 * then discards.
 */
function renderInlineChild(
  child: TokenTree,
  options: RenderTokenTreeOptions
): TemplateResult {
  if (options.md && !isNativelyHandled(child.token)) {
    return renderFallback(
      child.token as Token,
      child,
      options.md,
      options.sanitize,
      options
    );
  }
  return renderTokenTree(child, options);
}

function renderHTMLString(
  content: string,
  options: RenderTokenTreeOptions
): TemplateResult {
  return options.inline
    ? options.inline.renderHTML(content)
    : html`${unsafeHTML(content)}`;
}

function renderRawHTML(
  node: TokenTree,
  options: RenderTokenTreeOptions
): TemplateResult {
  const { token } = node;
  const { sanitize } = options;
  // Plugin-overridden html_block rules (rare but supported) — route through
  // the plugin's renderer before our default unsafeHTML pass-through.
  if (
    token.type === 'html_block' &&
    shouldDelegateToPluginRule(token, options.md) &&
    options.md
  ) {
    return renderFallback(token as Token, node, options.md, sanitize, options);
  }

  let content = token.content || '';

  // Apply HTML sanitization if requested
  if (sanitize && content) {
    content = sanitizeHtmlContent(content);
  }

  return renderHTMLString(content, options);
}

function containsInlinePlugin(
  node: TokenTree,
  options: RenderTokenTreeOptions
): boolean {
  if (!options.md || (node.token.block && node.token.type !== 'inline')) {
    return false;
  }
  if (!isNativelyHandled(node.token)) {
    return true;
  }
  if (
    shouldDelegateToPluginRule(node.token, options.md) &&
    !(node.token.tag === 'img' && options.customRenderers?.image)
  ) {
    return true;
  }
  return node.children.some((child) => containsInlinePlugin(child, options));
}

function canProjectInlineRun({ token, children }: TokenTree): boolean {
  if (
    (token.block && token.type !== 'inline') ||
    token.tag?.includes('-') ||
    ['input', 'button', 'select', 'textarea'].includes(token.tag ?? '') ||
    ['html_inline', 'html_block', 'html_container'].includes(token.type ?? '')
  ) {
    return false;
  }
  return children.every(canProjectInlineRun);
}

function shouldProjectInlineRun(
  node: TokenTree,
  options: RenderTokenTreeOptions
): boolean {
  return (
    node.token.type === 'inline' &&
    !options.inline &&
    canProjectInlineRun(node) &&
    containsInlinePlugin(node, options)
  );
}

function renderProjectedInlineRun(
  node: TokenTree,
  options: RenderTokenTreeOptions
): TemplateResult {
  const cached = options.preparedInlineRuns?.get(node);
  if (cached) {
    return cached;
  }
  let hasPlugin = false;
  const content = renderChildTokenTrees(
    node.children,
    {
      ...options,
      inline: {
        validateAttributes: () => {},
        renderHTML: (markup, pluginToken) => {
          if (!pluginToken) {
            return html`${unsafeHTML(markup)}`;
          }
          hasPlugin = true;
          return html`${projectedInlinePlugin(
            markup,
            pluginToken.content || markup.replace(/<[^>]*>/g, '')
          )}`;
        },
      },
    },
    options.context
  );
  const index = options.pluginSlotCounter?.next(node) ?? 0;
  const slotName = withInstanceNamespace(
    `${MARKDOWN_SLOT_PREFIX}-pluginFallback-${index}`,
    options
  );
  const result = hasPlugin
    ? projectInlineRun(content, {
        slotName,
        fallbackHost: options.projectionHost,
        resetInlineStyles: true,
      })
    : content;
  options.preparedInlineRuns?.set(node, result);
  return result;
}

/** The token's attributes as an object, sanitized and checked as requested. */
function resolveAttrs(
  token: TokenTree['token'],
  options: RenderTokenTreeOptions
): Record<string, string> {
  const rawAttrs = Object.fromEntries(token.attrs || []);
  const isCustomElement = !!token.tag && token.tag.includes('-');
  const attrs =
    options.sanitize && !isCustomElement ? sanitizeAttrs(rawAttrs) : rawAttrs;
  validateInlineAttributes(attrs, options);
  return attrs;
}

function validateInlineAttributes(
  attrs: Record<string, string>,
  options: RenderTokenTreeOptions
) {
  options.inline?.validateAttributes(attrs);
}

function rejectInlineBlock(tag: string, options: RenderTokenTreeOptions) {
  if (options.inline) {
    throw new InlineMarkdownError(
      'non-inline-output',
      `renderInlineMarkdown cannot render the native token tag "${tag}" inline.`
    );
  }
}

/**
 * Top-level entry: renders a markdown token tree to a Lit `TemplateResult`
 * and returns the batch of custom-renderer slot descriptors collected along
 * the way. Callers receive both pieces in one call so the batch can't be
 * accidentally dropped.
 */
export function renderMarkdownTree(
  node: TokenTree,
  options: RenderTokenTreeOptions
): {
  template: TemplateResult;
  batch: MarkdownRendererSlotDescriptor[];
} {
  const batch: MarkdownRendererSlotDescriptor[] = [];
  let pluginSlotIndex = 0;
  // Memoized per node, not just counted. `renderFallback` runs inside a
  // lit-html `repeat()` callback, so it evaluates when lit-html commits the
  // template — and one render result gets committed again on any later Lit
  // update that leaves `renderedContent` alone. A bare counter would hand the
  // same token a fresh index on each commit, minting a second slot the very
  // next reconcile retires. First evaluation still assigns 0, 1, 2 in walk
  // order, so a single-commit render is unchanged.
  const pluginSlotIndexes = new WeakMap<TokenTree, number>();
  const template = renderTokenTree(node, {
    ...options,
    preparedInlineRuns: new WeakMap(),
    recordCustomRender: (descriptor) => batch.push(descriptor),
    pluginSlotCounter: {
      next: (forNode: TokenTree) => {
        const existing = pluginSlotIndexes.get(forNode);
        if (existing !== undefined) {
          return existing;
        }
        const index = pluginSlotIndex++;
        pluginSlotIndexes.set(forNode, index);
        return index;
      },
    },
  });
  return { template, batch };
}

/** The code snippet card that shows a code block. */
function renderCodeSnippet(
  code: string,
  language: string,
  options: RenderTokenTreeOptions
): TemplateResult {
  const {
    codeSnippetHighlight = true,
    codeSnippetShowLessText,
    codeSnippetShowMoreText,
    codeSnippetCopyButtonTooltipContent,
    codeSnippetFeedback,
    codeSnippetFeedbackTimeout,
    codeSnippetGetLineCountText = defaultLineCountText,
    codeSnippetAriaLabelReadOnly,
    codeSnippetAriaLabelEditable,
  } = options;

  return html`<cds-aichat-card is-flush>
    <div slot="body">
      <cds-aichat-code-snippet
        data-rounded
        .language=${language}
        .highlight=${codeSnippetHighlight}
        .detectLanguage=${true}
        .showLessText=${codeSnippetShowLessText}
        .showMoreText=${codeSnippetShowMoreText}
        .copyButtonTooltipContent=${codeSnippetCopyButtonTooltipContent}
        .feedback=${codeSnippetFeedback}
        .feedbackTimeout=${codeSnippetFeedbackTimeout}
        .getLineCountText=${codeSnippetGetLineCountText}
        .ariaLabelReadOnly=${codeSnippetAriaLabelReadOnly}
        .ariaLabelEditable=${codeSnippetAriaLabelEditable}
        .code=${code}></cds-aichat-code-snippet>
    </div>
  </cds-aichat-card>`;
}

/**
 * Converts TokenTree to Lit TemplateResult.
 *
 * Recursive renderer; external callers should use {@link renderMarkdownTree}
 * which collects the slot-descriptor batch.
 */
export function renderTokenTree(
  node: TokenTree,
  options: RenderTokenTreeOptions
): TemplateResult {
  const { token, children } = node;
  const { context, sanitize } = options;

  // Keep adjacent native text and plugin output in one DOM selection tree.
  if (shouldProjectInlineRun(node, options)) {
    return renderProjectedInlineRun(node, options);
  }

  // Handle raw HTML blocks and inline HTML
  if (token.type === 'html_block' || token.type === 'html_inline') {
    return renderRawHTML(node, options);
  }

  // Handle split HTML blocks that wrap markdown siblings (e.g. <details>…</details>).
  if (token.type === 'html_container') {
    const openingHtml = token.content ?? '';
    const innerContent = renderChildTokenTrees(children, options, context);

    return html`<div
      class="cds-aichat-markdown-html-container"
      ${htmlContainer(openingHtml, innerContent, sanitize)}></div>`;
  }

  // Handle plain text content
  if (token.type === 'text') {
    return html`${token.content}`;
  }

  // Hard and soft line breaks. Handled before the tag-based dispatch because
  // hardbreak has tag="br", which `renderWithStaticTag` does not know and would
  // route through the plugin-fallback slot machinery.
  if (token.type === 'hardbreak' || token.type === 'softbreak') {
    return token.type === 'softbreak' && options.md?.options.breaks === false
      ? html`${'\n'}`
      : html`<br />`;
  }

  // Handle inline code spans
  if (token.type === 'code_inline') {
    if (shouldDelegateToPluginRule(token, options.md) && options.md) {
      return renderFallback(
        token as Token,
        node,
        options.md,
        sanitize,
        options
      );
    }
    return html`<code>${token.content}</code>`;
  }

  // Handle indented code blocks. The code is in `content`, not in children.
  if (token.type === 'code_block') {
    return renderCodeSnippet(token.content ?? '', '', options);
  }

  // Handle fenced code blocks
  if (token.type === 'fence') {
    const language = token.info?.trim() ?? '';
    const defaultTemplate = renderCodeSnippet(
      token.content ?? '',
      language,
      options
    );

    if (options.customRenderers?.codeBlock) {
      const slotName = slotNameFor('codeBlock', token as Token, options);
      options.recordCustomRender?.({
        slotName,
        kind: 'codeBlock',
        token: token as Token,
        data: {
          language,
          code: token.content ?? '',
          isStreaming: !!options.streaming,
        },
      });
      return html`<slot name=${slotName}>${defaultTemplate}</slot>`;
    }

    // Honor user-plugin `fence` overrides (markdown-it-mermaid, syntax
    // highlighters, etc.). customRenderer slot above wins when set.
    if (shouldDelegateToPluginRule(token, options.md) && options.md) {
      return renderFallback(
        token as Token,
        node,
        options.md,
        sanitize,
        options
      );
    }

    return defaultTemplate;
  }

  // Handle structural elements (paragraphs, headings, lists, etc.)
  const tag = token.tag;

  const attrs = resolveAttrs(token, options);

  // Set up context for child rendering
  let childContext = context;
  if (tag === 'thead') {
    childContext = { ...context, isInThead: true };
  }

  // Render child content
  let content: TemplateResult;

  if (children.length === 1 && children[0].token.type === 'text') {
    // Optimization: single text child doesn't need repeat wrapper
    content = html`${children[0].token.content}`;
  } else {
    content = renderChildTokenTrees(children, options, childContext);
  }

  // Unknown plugin-introduced tokens (no tag we recognize) — defer to
  // markdown-it's renderer so plugins that register md.renderer.rules[type]
  // (footnote, emoji, deflist, container, etc.) just work.
  if (!tag && options.md && !isNativelyHandled(token)) {
    return renderFallback(token as Token, node, options.md, sanitize, options);
  }

  // Handle tokens without HTML tags (just return content)
  if (!tag) {
    return content;
  }

  // Render the final HTML element with appropriate tag
  return renderWithStaticTag(
    tag,
    token as Token,
    content,
    attrs,
    options,
    childContext,
    node
  );
}

/**
 * Renders HTML elements with static tag names.
 */
function renderWithStaticTag(
  tag: string,
  token: Token,
  content: TemplateResult,
  attrs: Record<string, string>,
  options: RenderTokenTreeOptions,
  _context?: { isInThead?: boolean },
  node?: TokenTree
): TemplateResult {
  // Handle root token specially
  if (token.type === 'root') {
    return content;
  }

  const hasTaskListItems = (listNode?: TokenTree) =>
    !!listNode?.children?.some((child) => {
      if (child.token.type !== 'list_item_open') {
        return false;
      }

      const classAttr = child.token.attrs?.find(([key]) => key === 'class');
      return classAttr?.[1]?.split(/\s+/).includes('task-list-item');
    });

  switch (tag) {
    // Basic block elements
    case 'p':
      return html`<p ${spread(attrs)}>${content}</p>`;

    case 'blockquote':
      return html`<blockquote ${spread(attrs)}>${content}</blockquote>`;

    case 'pre':
      return html`<pre ${spread(attrs)}>${content}</pre>`;

    case 'hr':
      return html`<hr ${spread(attrs)} />`;

    // Headings
    case 'h1':
      return html`<h1 ${spread(attrs)}>${content}</h1>`;
    case 'h2':
      return html`<h2 ${spread(attrs)}>${content}</h2>`;
    case 'h3':
      return html`<h3 ${spread(attrs)}>${content}</h3>`;
    case 'h4':
      return html`<h4 ${spread(attrs)}>${content}</h4>`;
    case 'h5':
      return html`<h5 ${spread(attrs)}>${content}</h5>`;
    case 'h6':
      return html`<h6 ${spread(attrs)}>${content}</h6>`;

    // Lists with Carbon components
    case 'ul': {
      const nested = token.level > 1;
      if (hasTaskListItems(node)) {
        return html`<ul ${spread(attrs)}>
          ${content}
        </ul>`;
      }
      return html`<p>
        <cds-unordered-list ?nested=${nested} ${spread(attrs)}>
          ${content}
        </cds-unordered-list>
      </p>`;
    }

    case 'ol': {
      const nested = token.level > 1;
      if (hasTaskListItems(node)) {
        return html`<ol ${spread(attrs)}>
          ${content}
        </ol>`;
      }
      return html`<p>
        <cds-ordered-list native ?nested=${nested} ${spread(attrs)}>
          ${content}
        </cds-ordered-list>
      </p>`;
    }

    case 'li': {
      const classList = attrs.class?.split(/\s+/) ?? [];
      if (classList.includes('task-list-item')) {
        return html`<li ${spread(attrs)}>${content}</li>`;
      }
      return html`<cds-list-item ${spread(attrs)}>${content}</cds-list-item>`;
    }

    case 'cds-checkbox': {
      const { checked, disabled, ...otherAttrs } = attrs;
      let isChecked = checked === 'true';

      // A configured `checklist` renderer can supply the checked state
      // (so a persisted toggle survives streaming re-renders) and makes the
      // boxes interactive.
      const checklist = options.customRenderers?.checklist;
      if (checklist?.getChecked && node) {
        const override = checklist.getChecked({
          id: otherAttrs['data-cds-aichat-checklist-id'] ?? '',
          label: extractText(node),
          checked: isChecked,
          token,
        });
        if (typeof override === 'boolean') {
          isChecked = override;
        }
      }

      const isDisabled = checklist
        ? false
        : disabled === undefined
          ? false
          : disabled === '' || disabled === 'true';

      return html`<cds-checkbox
        ?checked=${isChecked}
        ?disabled=${isDisabled}
        ${spread(otherAttrs)}
        >${content}</cds-checkbox
      >`;
    }

    // Inline formatting
    case 'strong':
      return html`<strong ${spread(attrs)}>${content}</strong>`;
    case 'em':
      return html`<em ${spread(attrs)}>${content}</em>`;
    case 'code':
      return html`<code ${spread(attrs)}>${content}</code>`;
    case 'del':
      return html`<del ${spread(attrs)}>${content}</del>`;
    case 'sub':
      return html`<sub ${spread(attrs)}>${content}</sub>`;
    case 'sup':
      return html`<sup ${spread(attrs)}>${content}</sup>`;
    case 'span':
      return html`<span ${spread(attrs)}>${content}</span>`;
    case 'i':
      return html`<i ${spread(attrs)}>${content}</i>`;
    case 'b':
      return html`<b ${spread(attrs)}>${content}</b>`;
    case 'small':
      return html`<small ${spread(attrs)}>${content}</small>`;
    case 'mark':
      return html`<mark ${spread(attrs)}>${content}</mark>`;
    case 'ins':
      return html`<ins ${spread(attrs)}>${content}</ins>`;
    case 's':
      return html`<s ${spread(attrs)}>${content}</s>`;
    case 'kbd':
      return html`<kbd ${spread(attrs)}>${content}</kbd>`;
    case 'var':
      return html`<var ${spread(attrs)}>${content}</var>`;
    case 'samp':
      return html`<samp ${spread(attrs)}>${content}</samp>`;
    case 'cite':
      return html`<cite ${spread(attrs)}>${content}</cite>`;
    case 'abbr':
      return html`<abbr ${spread(attrs)}>${content}</abbr>`;
    case 'dfn':
      return html`<dfn ${spread(attrs)}>${content}</dfn>`;
    case 'time':
      return html`<time ${spread(attrs)}>${content}</time>`;
    case 'q':
      return html`<q ${spread(attrs)}>${content}</q>`;

    // Links: optional consumer attribute transform, then automatic
    // target="_blank" safety default.
    case 'a': {
      let linkAttrs: Record<string, string> = {
        ...attrs,
        target: attrs.target ?? '_blank',
      };

      let onClickHandler: MarkdownRendererLinkResult['onClick'];

      const linkRenderer = options.customRenderers?.link;

      if (linkRenderer && node) {
        const result = linkRenderer({
          href: attrs.href ?? '',
          title: attrs.title,
          text: extractText(node),
          attributes: { ...attrs },
          token,
        });

        if (result) {
          linkAttrs = {
            ...linkAttrs,
            ...(result.attributes ?? {}),
          };

          if (result.href !== undefined) {
            linkAttrs.href = result.href;
          }
          if (result.target !== undefined) {
            linkAttrs.target = result.target;
          }
          if (result.rel !== undefined) {
            linkAttrs.rel = result.rel;
          }

          // Consumer-supplied attributes are merged after the initial token
          // sanitization pass, so sanitize the final attribute set again.
          if (options.sanitize) {
            linkAttrs = sanitizeAttrs(linkAttrs);
          }

          onClickHandler = result.onClick;
        }
      }

      validateInlineAttributes(linkAttrs, options);
      return html`<a ${spread(linkAttrs)} @click=${onClickHandler}
        >${content}</a
      >`;
    }

    // Self-closing image. A consumer `image` transform wins first (mirroring
    // how `codeBlock` wins over plugin `fence` rules); otherwise
    // plugin-introduced wrappers (e.g. image-figures) route through
    // `shouldDelegateToPluginRule` before falling back to a plain `<img>`.
    case 'img': {
      const imageRenderer = options.customRenderers?.image;
      if (imageRenderer && node) {
        let imgAttrs: Record<string, string> = attrs;
        const result = imageRenderer({
          src: attrs.src ?? '',
          alt: attrs.alt,
          title: attrs.title,
          attributes: { ...attrs },
          token,
        });
        if (result) {
          imgAttrs = { ...attrs, ...(result.attributes ?? {}) };
          if (result.src !== undefined) {
            imgAttrs.src = result.src;
          }
          if (options.sanitize) {
            imgAttrs = sanitizeAttrs(imgAttrs);
          }
        }
        validateInlineAttributes(imgAttrs, options);
        return html`<img ${spread(imgAttrs)} />`;
      }
      if (node && options.md && shouldDelegateToPluginRule(token, options.md)) {
        return renderFallback(
          token,
          node,
          options.md,
          options.sanitize,
          options
        );
      }
      return html`<img ${spread(attrs)} />`;
    }

    // Tables with Carbon component and streaming support
    case 'table': {
      if (!node) {
        return html`<div>Error: Missing table data</div>`;
      }
      const slotName = options.customRenderers?.table
        ? slotNameFor('table', token, options)
        : undefined;
      return renderTable(
        token,
        node,
        attrs,
        options,
        renderTokenTree,
        slotName
      );
    }

    // Fallback for unknown tags. If we have the markdown-it instance available,
    // defer to its renderer for plugin-introduced container tags (footnote_block,
    // dl/dt/dd from deflist, custom containers, etc.). Otherwise fall back to
    // a generic <div>.
    default:
      if (options.md && node && !isNativelyHandled(token)) {
        return renderFallback(
          token,
          node,
          options.md,
          options.sanitize,
          options
        );
      }
      rejectInlineBlock(tag, options);
      return html`<div ${spread(attrs)}>${content}</div>`;
  }
}
