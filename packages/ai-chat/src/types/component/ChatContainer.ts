/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { type ReactNode } from 'react';
import type {
  MarkdownCustomRendererMountDetail as _MarkdownCustomRendererMountDetail,
  MarkdownCustomRenderers as _MarkdownCustomRenderers,
  MarkdownPluginFallbackMountDetail as _MarkdownPluginFallbackMountDetail,
  MarkdownPluginHostMountDetail as _MarkdownPluginHostMountDetail,
  MarkdownPluginHostMountDetailInput as _MarkdownPluginHostMountDetailInput,
  MarkdownRendererChecklist as _MarkdownRendererChecklist,
  MarkdownRendererChecklistItemArgs as _MarkdownRendererChecklistItemArgs,
  MarkdownRendererChecklistToggleArgs as _MarkdownRendererChecklistToggleArgs,
  MarkdownRendererCodeBlockArgs as _MarkdownRendererCodeBlockArgs,
  MarkdownRendererCodeBlockData as _MarkdownRendererCodeBlockData,
  MarkdownRendererImageArgs as _MarkdownRendererImageArgs,
  MarkdownRendererImageResult as _MarkdownRendererImageResult,
  MarkdownRendererLinkArgs as _MarkdownRendererLinkArgs,
  MarkdownRendererLinkResult as _MarkdownRendererLinkResult,
  MarkdownRendererTableArgs as _MarkdownRendererTableArgs,
  MarkdownRendererTableData as _MarkdownRendererTableData,
  TokenTree as _TokenTree,
} from '@carbon/ai-chat-components/es/components/aichat-markdown/index.js';
import type { TableCellData as _TableCellData } from '@carbon/ai-chat-components/es/components/aichat-markdown/utils/table-helpers.js';
import { type ChatInstance } from '../instance/ChatInstance.js';
import { WriteableElements } from '../instance/WriteableElements.js';
import {
  GenericItem,
  Message,
  MessageRequest,
  MessageResponse,
} from '../messaging/Messages.js';
import { PublicConfig, PublicConfigMarkdown } from '../config/PublicConfig.js';
import { DeepPartial } from '../utilities/DeepPartial.js';
import {
  BusEventViewChange,
  BusEventViewPreChange,
} from '../events/eventBusTypes.js';
import type { JSONContent } from '@tiptap/core';
import { MessageState } from '../config/MessagingConfig.js';

/**
 * The user_defined message object passed into the renderUserDefinedResponse property on the main chat components.
 *
 * @category React
 */
interface RenderUserDefinedState {
  /**
   * The entire message object received when the entire message (not just the individual messageItem) has finished processing.
   */
  fullMessage?: Message;

  /**
   * The messageItem after all partial chunks are received. This will first be set to the value of the `complete_item`
   * chunk.
   * Once the fullMessage is resolved, this value will update to the value of the item in the fullMessage, which will
   * be the same value unless you have done any post-processing mutations.
   */
  messageItem?: GenericItem;

  /**
   * An array of each user defined item partial chunk. Each chunk contains the new chunk information, they are not
   * concatenated for you. When messageItem has been set an no more chunks are expected, this property is removed
   * to avoid memory leaks.
   */
  partialItems?: DeepPartial<GenericItem>[];

  /**
   * The current {@link MessageState} of the containing message at the moment the renderer
   * was invoked. Use this to drive in-widget streaming indicators or error treatments
   * without inspecting the message items directly.
   */
  state?: MessageState;
}

/**
 * The type of the render function that is used to render a custom footer. This function should return a
 * component that renders the custom message footer.
 *
 * @param slotName The unique identifier for this footer slot.
 * @param message The assistant response object that contains the messageItem.
 * @param messageItem The message item that is being rendered.
 * @param instance The current instance of the Carbon AI Chat.
 * @param additionalData Any additional data that was passed to the render function.
 *
 * @category React
 */
type RenderCustomMessageFooter = (
  slotName: string,
  message: MessageResponse,
  messageItem: GenericItem,
  instance: ChatInstance,
  additionalData?: Record<string, unknown>
) => ReactNode | null;

/**
 * The type of the render function that is used to render a custom footer below a user message. This function should
 * return a component that renders the footer, or null to render nothing.
 *
 * Passing this function is how you opt in. Leave it off and user messages have no footer, which is why it is separate
 * from {@link RenderCustomMessageFooter} rather than part of it.
 *
 * @param slotName The unique identifier for this footer slot. Treat it as opaque: it is a key for your render
 * function, not a reference you can parse. It is also regenerated when the chat restores a message from history, so
 * don't key durable state off it.
 * @param message The message as the user submitted it, which is what the bubble on screen shows. A
 * {@link BusEventType.PRE_SEND} handler runs later and may rewrite the text the assistant receives, so this can
 * differ from what was sent.
 * @param instance The current instance of the Carbon AI Chat.
 *
 * @category React
 */
type RenderCustomRequestFooter = (
  slotName: string,
  message: MessageRequest,
  instance: ChatInstance
) => ReactNode | null;

/**
 * The type of the render function that is used to render user defined responses. This function should return a
 * component that renders the display for the message contained in the given event.
 *
 * @param state The BusEventUserDefinedResponse that was originally fired by Carbon AI Chat when the user defined response
 * was first fired.
 * @param instance The current instance of the Carbon AI Chat.
 *
 * @category React
 */
type RenderUserDefinedResponse = (
  state: RenderUserDefinedState,
  instance: ChatInstance
) => ReactNode;

/**
 * The type of the render function used to render user defined responses in web components.
 * This function should return an HTMLElement to display for the given user defined state,
 * or null to render nothing.
 *
 * The callback is invoked on every state update (new chunk, complete item, full message).
 * If you return the same element reference, the DOM is not disturbed. If you return a
 * new element, the previous content is replaced.
 *
 * @param state The accumulated state for this user defined response slot.
 * @param instance The current instance of Carbon AI Chat.
 *
 * @category Web component
 */
type WCRenderUserDefinedResponse = (
  state: RenderUserDefinedState,
  instance: ChatInstance
) => HTMLElement | null;

/**
 * The accumulated state for one custom message footer slot, passed to the
 * web component {@link WCRenderCustomMessageFooter} callback.
 *
 * @category Web component
 */
interface RenderCustomMessageFooterState {
  /** The unique identifier for this footer slot. */
  slotName: string;

  /** The assistant response object that contains the messageItem. */
  message: MessageResponse;

  /** The message item that the footer is attached to. */
  messageItem: GenericItem;

  /** Optional application data supplied with the footer slot. */
  additionalData?: Record<string, unknown>;
}

/**
 * The render function used to render a custom message footer in web
 * components. When provided, the library manages all event listening, slot
 * tracking, and element lifecycle. The callback receives the accumulated state
 * and should return an HTMLElement to display, or null to render nothing.
 *
 * This is the web component analogue of {@link RenderCustomMessageFooter} and
 * mirrors the contract of {@link WCRenderUserDefinedResponse}.
 *
 * @param state The accumulated state for this custom footer slot.
 * @param instance The current instance of Carbon AI Chat.
 *
 * @category Web component
 */
type WCRenderCustomMessageFooter = (
  state: RenderCustomMessageFooterState,
  instance: ChatInstance
) => HTMLElement | null;

/**
 * The accumulated state for one custom footer slot below a user message, passed to the web component
 * {@link WCRenderCustomRequestFooter} callback.
 *
 * @category Web component
 */
interface RenderCustomRequestFooterState {
  /**
   * The unique identifier for this footer slot. Treat it as opaque: it is a key for your render function, not a
   * reference you can parse. It is also regenerated when the chat restores a message from history, so don't key
   * durable state off it.
   */
  slotName: string;

  /**
   * The message as the user submitted it, which is what the bubble on screen shows. A
   * {@link BusEventType.PRE_SEND} handler runs later and may rewrite the text the assistant receives, so this can
   * differ from what was sent.
   */
  message: MessageRequest;
}

/**
 * The render function used to render a custom footer below a user message in web components. When provided, the
 * library manages all event listening, slot tracking, and element lifecycle. The callback receives the accumulated
 * state and should return an HTMLElement to display, or null to render nothing.
 *
 * Passing this function is how you opt in. Leave it off and user messages have no footer.
 *
 * This runs on every render, so return the same element for a given `slotName` each time. A fresh element replaces
 * the node in the DOM, which re-mounts your footer and fires `disconnectedCallback` on a custom element. Cache the
 * element per slot and update its properties instead.
 *
 * This is the web component analogue of {@link RenderCustomRequestFooter}.
 *
 * @param state The accumulated state for this footer slot.
 * @param instance The current instance of Carbon AI Chat.
 *
 * @category Web component
 */
type WCRenderCustomRequestFooter = (
  state: RenderCustomRequestFooterState,
  instance: ChatInstance
) => HTMLElement | null;

/**
 * The state passed to a `renderUserDefinedInputNode` call. The chat surfaces
 * one call per non-text TipTap node inside a sent user message's
 * `display_content` — typically a consumer-registered custom node such as a
 * task card, file pill, or mention with rich rendering.
 *
 * @category React
 */
interface RenderUserDefinedInputNodeState {
  /** The TipTap JSONContent node being rendered (carries `type`, `attrs`, etc.). */
  node: JSONContent;
  /** The full user message this node belongs to. */
  message: MessageRequest;
}

/**
 * React-side renderer for `mention` chips, `command` chips, and custom TipTap
 * nodes in user message bubbles. Returned content mounts into LIGHT DOM so
 * consumer stylesheets apply. The library manages the slot lifecycle —
 * register a renderer that returns the React node for nodes you care about
 * and `null` for everything else.
 *
 * @category React
 */
type RenderUserDefinedInputNode = (
  state: RenderUserDefinedInputNodeState,
  instance: ChatInstance
) => ReactNode;

/**
 * Web-component renderer for `mention` chips, `command` chips, and custom
 * TipTap nodes in user message bubbles. Mirrors
 * {@link RenderUserDefinedInputNode} but returns an `HTMLElement` (or `null`).
 * The library moves / removes the element as messages mount and unmount.
 *
 * The chat calls it once per node and keeps the returned element while that
 * node stays the same. A message update that leaves the node unchanged, such
 * as a status change, does not call it again, so the element keeps its state
 * but does not see that update. A change to the node calls it again.
 *
 * @category Web component
 */
type WCRenderUserDefinedInputNode = (
  state: RenderUserDefinedInputNodeState,
  instance: ChatInstance
) => HTMLElement | null;

/**
 * A map of writeable element keys to a ReactNode to render to them.
 *
 * @category React
 */
type RenderWriteableElementResponse = {
  [K in keyof WriteableElements]?: ReactNode;
};

/**
 * Markdown-it parser node tree, surfaced on the `node` field of
 * {@link MarkdownRendererTableArgs} and {@link MarkdownRendererCodeBlockArgs},
 * and reached through {@link TableCellData.tokens}. Each node pairs a
 * markdown-it token with its children, so a custom renderer can inspect the
 * parsed token structure — or walk a table cell's inline content — when the
 * high-level data payload isn't enough.
 *
 * @category Messaging
 * @interface
 */
export type TokenTree = _TokenTree;

/**
 * Parsed table payload extended by {@link MarkdownRendererTableArgs} — the
 * argument shape the table renderer callback actually receives. Carries the
 * headers, rows, and streaming/loading flags.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererTableData = _MarkdownRendererTableData;

/**
 * Parsed code-block payload extended by {@link MarkdownRendererCodeBlockArgs} —
 * the argument shape the code-block renderer callback actually receives.
 * Carries the language, code text, and streaming flag.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererCodeBlockData = _MarkdownRendererCodeBlockData;

/**
 * Argument passed to the markdown table renderer callbacks on
 * {@link CustomMarkdownRenderers.table} and
 * {@link WCCustomMarkdownRenderers.table}. Extends
 * {@link MarkdownRendererTableData} with the source token, full
 * {@link TokenTree} node, and a `slotName` that is stable across renders and
 * unique across every rendered markdown block on the page, so it is safe to
 * use as a key. Treat the value as opaque; its format is not part of the API.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererTableArgs = _MarkdownRendererTableArgs;

/**
 * One cell of a parsed markdown table, as it arrives on
 * {@link MarkdownRendererTableData.headers} and
 * {@link MarkdownRendererTableData.rows}. Read `text` for the cell's plain
 * string, or walk `tokens` to render its inline markup yourself.
 *
 * @category Messaging
 * @interface
 */
export type TableCellData = _TableCellData;

/**
 * Argument passed to the fenced code-block renderer callbacks on
 * {@link CustomMarkdownRenderers.codeBlock} and
 * {@link WCCustomMarkdownRenderers.codeBlock}. Extends
 * {@link MarkdownRendererCodeBlockData} with the source token, full
 * {@link TokenTree} node, and a `slotName` that is stable across renders and
 * unique across every rendered markdown block on the page, so it is safe to
 * use as a key. Treat the value as opaque; its format is not part of the API.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererCodeBlockArgs = _MarkdownRendererCodeBlockArgs;

/**
 * Argument passed to a {@link CustomMarkdownRenderers.link} /
 * {@link WCCustomMarkdownRenderers.link} callback — the parsed link data
 * (href, title, text, attributes) plus the source token and node.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererLinkArgs = _MarkdownRendererLinkArgs;

/**
 * Attribute overrides returned by a {@link CustomMarkdownRenderers.link} /
 * {@link WCCustomMarkdownRenderers.link} callback. Fields left `undefined` keep
 * the framework default; returning `null` from the callback skips the override
 * entirely. Supply `onClick` to intercept link clicks.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererLinkResult = _MarkdownRendererLinkResult;

/**
 * Argument passed to an {@link CustomMarkdownRenderers.image} /
 * {@link WCCustomMarkdownRenderers.image} callback — the parsed image data
 * (src, alt, title, attributes) plus the source token and node.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererImageArgs = _MarkdownRendererImageArgs;

/**
 * Attribute overrides returned by an image renderer callback (`src`, extra
 * `attributes`). Return `null` to keep the defaults.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererImageResult = _MarkdownRendererImageResult;

/**
 * Behavior hook that makes task-list checkboxes actionable — `onToggle` plus
 * an optional `getChecked` source-of-truth. See {@link MarkdownRendererChecklist}.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererChecklist = _MarkdownRendererChecklist;

/**
 * Render-time identity + state for a checklist item, passed to
 * `checklist.getChecked`.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererChecklistItemArgs =
  _MarkdownRendererChecklistItemArgs;

/**
 * Payload passed to `checklist.onToggle` when a task-list checkbox is toggled
 * (item identity + new checked state).
 *
 * @category Messaging
 * @interface
 */
export type MarkdownRendererChecklistToggleArgs =
  _MarkdownRendererChecklistToggleArgs;

/**
 * Framework-neutral per-element renderer overrides accepted by the
 * underlying `cds-aichat-markdown` element. The React variant
 * {@link CustomMarkdownRenderers} and the web-component variant
 * {@link WCCustomMarkdownRenderers} extend this contract with their layer's
 * return type. Application code typically uses one of those variants rather
 * than this baseline directly.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownCustomRenderers = _MarkdownCustomRenderers;

/**
 * Payload of the `cds-aichat-markdown-plugin-host-mount` event when the
 * markdown element hands over plugin output as an HTML string.
 *
 * Claiming the offer means calling `preventDefault()` on the event and
 * appending a host carrying {@link MarkdownPluginFallbackMountDetail.html} to
 * a tree the page's own stylesheet can reach. Only a container hosting
 * markdown output on the element's behalf needs this; application code does
 * not.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownPluginFallbackMountDetail =
  _MarkdownPluginFallbackMountDetail;

/**
 * Payload of the `cds-aichat-markdown-plugin-host-mount` event when the
 * markdown element hands over a live `customRenderers` host.
 *
 * Claiming it means re-parenting
 * {@link MarkdownCustomRendererMountDetail.element} into your own light DOM,
 * synchronously, and nothing else: never rewrite its content, never style it,
 * never remove it. The markdown element owns that node across renders and
 * renders the `<slot>` hop that projects it back.
 *
 * @category Messaging
 * @interface
 */
export type MarkdownCustomRendererMountDetail =
  _MarkdownCustomRendererMountDetail;

/**
 * The `cds-aichat-markdown-plugin-host-mount` detail, discriminated on `kind`.
 *
 * Narrow on `kind`, never on which of `html` / `element` is present — the two
 * members deliberately declare only their own fields, so reading the wrong one
 * is a compile error rather than a silent `undefined`.
 *
 * @category Messaging
 */
export type MarkdownPluginHostMountDetail = _MarkdownPluginHostMountDetail;

/**
 * A mount detail as it arrives on the wire, `kind` included or not.
 *
 * `kind` is newer than the events themselves, and `@carbon/ai-chat` depends on
 * `@carbon/ai-chat-components` through a caret range, so a listener can still
 * receive the original shape from an older build. Pass anything you receive
 * through `resolveMarkdownPluginHostMountDetail` and narrow on the result.
 *
 * @category Messaging
 */
export type MarkdownPluginHostMountDetailInput =
  _MarkdownPluginHostMountDetailInput;

/**
 * Per-element renderer overrides for the React `ChatContainer`. Each callback
 * receives the parsed token data and returns a `ReactNode` that renders in
 * place of the default Carbon rendering. Return `null` to opt out of the
 * override for that particular descriptor — the default Carbon rendering
 * runs unchanged.
 *
 * Callbacks fire once per matching element per render pass, including every
 * streaming chunk that adds or changes the element's contents. When the
 * underlying element stays in the document but its data changes (a new table
 * row, more code lines), the same `slotName` is reused and the callback is
 * invoked again with the updated payload.
 *
 * @category React
 */
interface CustomMarkdownRenderers {
  /**
   * Override the default rendering for markdown tables. Receives parsed table
   * data; return `null` to fall back to the default Carbon table renderer.
   */
  table?: (args: MarkdownRendererTableArgs) => ReactNode;
  /**
   * Override the default rendering for fenced code blocks. Receives parsed
   * code-block data; return `null` to fall back to the default Carbon code
   * snippet renderer.
   */
  codeBlock?: (args: MarkdownRendererCodeBlockArgs) => ReactNode;
  /**
   * Transform how links render — return attribute overrides (`href`, `target`,
   * `rel`, extra `attributes`) or `null` to keep the defaults. Unlike
   * `table`/`codeBlock` this is an attribute transform, not an element
   * replacement, so its signature matches the web-component layer.
   */
  link?: (args: MarkdownRendererLinkArgs) => MarkdownRendererLinkResult | null;
  /**
   * Transform how images render — return attribute overrides (`src`, extra
   * `attributes`) or `null` to keep the defaults.
   */
  image?: (
    args: MarkdownRendererImageArgs
  ) => MarkdownRendererImageResult | null;
  /**
   * Make task-list checkboxes actionable so the host can persist and react to
   * checklist state. See {@link MarkdownRendererChecklist}.
   */
  checklist?: MarkdownRendererChecklist;
}

/**
 * The web-component analogue of {@link CustomMarkdownRenderers} — same shape,
 * but each callback returns an `HTMLElement` (or `null`) instead of a React
 * node. Return `null` to opt out for a specific descriptor and use the
 * default Carbon rendering instead.
 *
 * Callbacks fire once per matching element per render pass; return the same
 * element reference across renders to avoid unnecessary DOM churn.
 *
 * @category Web component
 */
interface WCCustomMarkdownRenderers {
  /**
   * Override the default rendering for markdown tables. Receives parsed table
   * data; return `null` to fall back to the default Carbon table renderer.
   */
  table?: (args: MarkdownRendererTableArgs) => HTMLElement | null;
  /**
   * Override the default rendering for fenced code blocks. Receives parsed
   * code-block data; return `null` to fall back to the default Carbon code
   * snippet renderer.
   */
  codeBlock?: (args: MarkdownRendererCodeBlockArgs) => HTMLElement | null;
  /**
   * Transform how links render — return attribute overrides (`href`, `target`,
   * `rel`, extra `attributes`) or `null` to keep the defaults. Same signature
   * as the React layer (attribute transform, not an element replacement).
   */
  link?: (args: MarkdownRendererLinkArgs) => MarkdownRendererLinkResult | null;
  /**
   * Transform how images render — return attribute overrides (`src`, extra
   * `attributes`) or `null` to keep the defaults.
   */
  image?: (
    args: MarkdownRendererImageArgs
  ) => MarkdownRendererImageResult | null;
  /**
   * Make task-list checkboxes actionable so the host can persist and react to
   * checklist state. See {@link MarkdownRendererChecklist}.
   */
  checklist?: MarkdownRendererChecklist;
}

/**
 * React-layer `markdown` config — extends {@link PublicConfigMarkdown} with
 * React renderers.
 *
 * @category React
 */
interface ChatContainerPropsMarkdown extends PublicConfigMarkdown {
  /**
   * Per-element renderer overrides — see {@link CustomMarkdownRenderers}.
   * Pass a stable reference (`useMemo`) — an inline object literal will be a
   * fresh reference each render.
   */
  customRenderers?: CustomMarkdownRenderers;
}

/**
 * Web-component-layer `markdown` config — extends {@link PublicConfigMarkdown}
 * with renderers returning `HTMLElement` (or `null`).
 *
 * @category Web component
 */
interface WCMarkdown extends PublicConfigMarkdown {
  /**
   * Per-element renderer overrides — see {@link WCCustomMarkdownRenderers}.
   * Return the same element reference across renders to avoid unnecessary DOM
   * churn.
   */
  customRenderers?: WCCustomMarkdownRenderers;
}

/**
 * Properties for the {@link Chat} React component. This interface extends
 * {@link PublicConfig} with component-specific props, flattening all config
 * properties as top-level props for TypeScript IntelliSense.
 *
 * `className` and `id` land on the `cds-aichat` element `Chat` renders. Any
 * other DOM attributes passed to the component (for example `style` or
 * `aria-*`) go on that element too.
 *
 * @category React
 */
interface ChatProps extends Omit<PublicConfig, 'markdown'> {
  /**
   * A CSS class name for the `cds-aichat` element. Its rules must size the
   * element, with `width` and `height` or the logical `inline-size` and
   * `block-size`.
   *
   * Change it from `onViewPreChange` or `onViewChange` to animate the chat
   * opening and closing.
   *
   * Without an `onViewChange` prop, the element also gets the
   * `cds-aichat--hidden` class while the chat is closed, which sizes it to
   * 0x0. The chat hides everything inside it except the built-in launcher,
   * if you use it, which stays visible in its fixed position.
   */
  className: string;

  /**
   * An optional id for the `cds-aichat` element.
   */
  id?: string;

  /**
   * Markdown rendering customization. Extends the framework-neutral
   * {@link PublicConfigMarkdown} with React-layer custom renderers.
   */
  markdown?: ChatContainerPropsMarkdown;

  /**
   * Called once per mount, after the {@link ChatInstance} is ready and before the chat renders.
   *
   * Use it to capture the instance so you can call instance methods later. Events the chat fires while this runs
   * still reach your render props.
   *
   * If it returns a promise, the chat waits for that promise before it renders. If it throws or rejects, the chat
   * logs the error, stays unrendered, and skips {@link ChatProps.onAfterRender | onAfterRender}. Changing
   * props does not retry it; mount the chat again to retry.
   *
   * Don't return a promise that waits for `onAfterRender`. That callback runs only after this promise settles, so
   * the chat would never render.
   *
   * @example
   * ```tsx
   * function App() {
   *   const [instance, setInstance] = useState<ChatInstance | null>(null);
   *   return (
   *     <Chat
   *       className="my-chat"
   *       onBeforeRender={(chat) => setInstance(chat)}
   *       messaging={messaging}
   *     />
   *   );
   * }
   * ```
   */
  onBeforeRender?: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called once per mount, after the chat first renders and applies its initial view.
   *
   * Like {@link ChatProps.onBeforeRender}, it receives the {@link ChatInstance}. Use it when you need the
   * instance only after the first render. It does not wait for history to load, and the chat does not wait for a
   * promise it returns.
   */
  onAfterRender?: (instance: ChatInstance) => Promise<void> | void;

  /**
   * Called before a view change (the chat opening or closing). The chat waits for a promise it returns before the
   * change goes ahead, so you can update your `className` and let a closing animation finish first.
   *
   * A common pattern is to use this when the chat closes and `onViewChange` when it opens.
   *
   * The chat reads this prop once, at mount, so a later change to it is ignored. It also runs at mount, for the
   * chat's move to its first view.
   */
  onViewPreChange?: (
    event: BusEventViewPreChange,
    instance: ChatInstance
  ) => Promise<void> | void;

  /**
   * Called when a view change (the chat opening or closing) is complete. Use it to update your `className`.
   *
   * Without this prop, the element gets the `cds-aichat--hidden` class while the chat is closed, which sizes it to
   * 0x0. Pass it to size and hide the element yourself. Either way, the chat hides its own contents while closed,
   * except the built-in launcher if you use it, so they leave no invisible keyboard stops.
   *
   * The chat reads this prop once, at mount, so a later change to it is ignored. It also runs at mount, for the
   * chat's move to its first view.
   */
  onViewChange?: (event: BusEventViewChange, instance: ChatInstance) => void;

  /**
   * This is the function that this component will call when a custom footer should be rendered.
   */
  renderCustomMessageFooter?: RenderCustomMessageFooter;

  /**
   * This is the function that this component will call when a footer below a user message should be rendered.
   * Leave it off and user messages have no footer.
   *
   * Only a message sent while this prop is set gets a footer. Setting it later doesn't add one to messages already
   * sent.
   */
  renderCustomRequestFooter?: RenderCustomRequestFooter;

  /**
   * Renders a user-defined response in page DOM, where page CSS reaches it. Every host uses this placement.
   */
  renderUserDefinedResponse?: RenderUserDefinedResponse;

  /**
   * Renderer for nodes inside sent user message bubbles (rich user message
   * content). Invoked for each `mention` chip, `command` chip, and custom
   * TipTap node in a user message's `display_content`; returned React content
   * mounts into light DOM. Return `null` for a node you don't render: a chip
   * keeps its default look, and a custom node shows its `label` or `value`.
   *
   * The chat may call it more than once for the same node, for example while
   * the message is sending. Return the same output for the same node.
   */
  renderUserDefinedInputNode?: RenderUserDefinedInputNode;

  /**
   * Renders a writeable element in page DOM. Every host uses this placement.
   */
  renderWriteableElements?: RenderWriteableElementResponse;
}

/**
 * Properties for the ChatContainer React component. This interface extends
 * {@link PublicConfig} with additional component-specific props, flattening all
 * config properties as top-level props for better TypeScript IntelliSense.
 *
 * Any additional DOM attributes passed to the component (for example
 * `className`, `id`, `style`, or `aria-*`) are forwarded to the underlying
 * host element.
 *
 * @deprecated Use {@link ChatProps} with {@link Chat}, and apply the float
 * layout classes yourself, as
 * [Floating layout](../../../docs/Layout.md#floating-layout) shows.
 * @category React
 */
interface ChatContainerProps extends Omit<
  ChatProps,
  'className' | 'id' | 'onViewPreChange' | 'onViewChange'
> {
  /**
   * Called before a view change (the chat opening or closing). Async — return a
   * Promise to defer the view change until it resolves.
   *
   * This is an opt-in observation hook. Unlike {@link Chat}, which sizes its
   * own `cds-aichat` element, the container has no element to size, so no
   * default visibility behavior runs when this prop is omitted.
   *
   * The chat reads this prop once, at mount, so a later change to it is
   * ignored. It also runs at mount, for the chat's move to its first view.
   */
  onViewPreChange?: (
    event: BusEventViewPreChange,
    instance: ChatInstance
  ) => Promise<void> | void;

  /**
   * Called when a view change (the chat opening or closing) is complete.
   *
   * This is an opt-in observation hook. Unlike {@link Chat}, which sizes its
   * own `cds-aichat` element, the container has no element to size, so no
   * default visibility behavior runs when this prop is omitted.
   *
   * The chat reads this prop once, at mount, so a later change to it is
   * ignored. It also runs at mount, for the chat's move to its first view.
   */
  onViewChange?: (event: BusEventViewChange, instance: ChatInstance) => void;

  /**
   * @internal
   * The optional HTML element to write the chat into.
   */
  element?: HTMLElement;
}

export {
  ChatProps,
  ChatContainerProps,
  ChatContainerPropsMarkdown,
  CustomMarkdownRenderers,
  RenderCustomMessageFooter,
  RenderCustomMessageFooterState,
  RenderCustomRequestFooter,
  RenderCustomRequestFooterState,
  RenderUserDefinedResponse,
  RenderWriteableElementResponse,
  RenderUserDefinedState,
  WCCustomMarkdownRenderers,
  WCMarkdown,
  WCRenderCustomMessageFooter,
  WCRenderCustomRequestFooter,
  WCRenderUserDefinedResponse,
  RenderUserDefinedInputNode,
  RenderUserDefinedInputNodeState,
  WCRenderUserDefinedInputNode,
};
