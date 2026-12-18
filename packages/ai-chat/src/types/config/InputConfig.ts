/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// Raw `@tiptap/core` types come from `@tiptap/core` directly. The Carbon
// suggestion-config types are aliased below (rather than imported from the
// upstream symbols directly) so TypeDoc resolution stays pointed at our
// JSDoc + `@category` placement; `@interface` is what makes it render the
// checker-resolved members rather than the bare alias. See
// [../AGENTS.md](../AGENTS.md) for the cross-package re-export rule.
import type { Extension } from '@tiptap/core';
import type {
  BaseSuggestionConfig as _BaseSuggestionConfig,
  TriggerSuggestionConfig as _TriggerSuggestionConfig,
  AutocompleteConfig as _AutocompleteConfig,
  StartersConfig as _StartersConfig,
  SuggestionItem as _SuggestionItem,
  CustomListProps as _CustomListProps,
} from '@carbon/ai-chat-components/es/components/aichat-prompt-line/index.js';
import type { ToolbarAction } from './HeaderConfig';

/**
 * Fields shared by every Carbon suggestion config (mention, command,
 * autocomplete). Provides the item source, debounce, minimum query length,
 * selection callback, an optional custom list renderer, and a
 * `disableDirectSend` flag that inserts a clicked item into the editor
 * instead of sending it straight to the assistant.
 *
 * @category Config
 * @interface
 */
export type BaseSuggestionConfig = _BaseSuggestionConfig;

/**
 * Trigger-character-driven suggestion config consumed by
 * {@link InputConfig.mention} and {@link InputConfig.command}. Adds the
 * trigger character, an optional `triggerPosition`, a custom-token renderer,
 * an `onRemove` callback (the mirror of `onSelect`, fired when a token is
 * deleted), and a `showTriggerInChip` default (whether selected items render
 * as `/summarize` or a bare `summarize`, overridable per item) on top of
 * {@link BaseSuggestionConfig}.
 *
 * Each chat supports one mention trigger and one command trigger.
 *
 * @category Config
 * @interface
 */
export type TriggerSuggestionConfig = _TriggerSuggestionConfig;

/**
 * Live autocomplete config consumed by {@link InputConfig.autocomplete}.
 * Selection inserts plain text rather than a schema node; no chip is
 * rendered.
 *
 * @category Config
 * @interface
 */
export type AutocompleteConfig = _AutocompleteConfig;

/**
 * Configuration for starter prompts consumed by {@link InputConfig.starters}.
 * Extends {@link BaseSuggestionConfig} so a `renderCustomList` callback can
 * replace the built-in suggestion list (e.g. to add a header above the items).
 *
 * @category Config
 * @interface
 */
export type StartersConfig = _StartersConfig;

/**
 * Single list-item shape used by every Carbon suggestion surface
 * (mention, command, autocomplete, starters). Carries the id, label,
 * optional value override, optional description and avatar, and a
 * disabled flag. `showTriggerInChip` additionally controls, per item,
 * whether a mention/command selection renders with its trigger character —
 * chip-less surfaces (autocomplete, starters) ignore it.
 *
 * @category Config
 * @interface
 */
export type SuggestionItem = _SuggestionItem;

/**
 * Props passed to a custom suggestion-list renderer (the `renderCustomList`
 * field on {@link BaseSuggestionConfig}). Includes the filtered
 * {@link SuggestionItem} array, the current `query`, and the `onSelect` /
 * `onSend` / `onDismiss` callbacks.
 *
 * @category Config
 * @interface
 */
export type CustomListProps = _CustomListProps;

/**
 * Configuration for the input field in the main chat and homescreen.
 * Only {@link InputConfig.isVisible} applies while
 * {@link WriteableElementName.CUSTOM_PROMPT_LINE} has content.
 *
 * @category Config
 */
export interface InputConfig {
  /**
   * The maximum number of characters allowed in the input field. Defaults to 10000.
   */
  maxInputCharacters?: number;

  /**
   * Controls whether the main input surface is visible when the chat loads.
   * Defaults to true. Also controls a custom prompt line in assistant and human-agent
   * views. An override stored for the active input takes precedence. The deprecated
   * {@link ChatInstance.updateInputFieldVisibility} method overrides the assistant input.
   * Hiding the custom prompt line preserves its content.
   */
  isVisible?: boolean;

  /**
   * If true, the main input surface starts in a disabled (read-only) state.
   * Equivalent to {@link PublicConfig.isReadonly}, but scoped just to the assistant input.
   */
  isDisabled?: boolean;

  /**
   * If true, the send button renders disabled and Enter-driven send is
   * gated. Orthogonal to {@link InputConfig.isDisabled}: the editor stays
   * editable, only the send path is suppressed.
   *
   * Programmatic `instance.messaging.send(...)` is NOT gated by this flag.
   */
  isSendDisabled?: boolean;

  /**
   * If true, the assistant input shows the stop streaming button, even when
   * no request is pending and nothing is streaming. Use it to offer a stop
   * control for work that is not a message request, such as a job your
   * backend runs after a reply completes, or a run that is still going after
   * a page reload. Defaults to false.
   *
   * This flag only adds a reason to show the button. The chat still shows it
   * on its own for {@link PublicConfigMessaging.showStopButtonImmediately} or
   * a cancellable stream, so `false` does not hide it. Restarting or clearing
   * the conversation does not change the flag; set it back to false when your
   * work ends.
   *
   * While the button shows, it takes the place of the send button; Enter
   * still sends. A click fires {@link BusEventType.STOP_STREAMING}. Listen
   * for that event to stop your work. The button is disabled until your
   * handlers return, so await your stop call in the handler.
   *
   * Has no effect while the chat is connected to a human agent.
   */
  showStopStreamingButton?: boolean;

  /**
   * `@`-style mention trigger config. The chat layer wires this into a
   * `carbonMention` Tiptap extension; the editor inserts a `mention` node on
   * selection and surfaces token chip rendering via the light-DOM portal
   * handshake.
   */
  mention?: TriggerSuggestionConfig;

  /**
   * `/`-style command trigger config. Same shape as {@link InputConfig.mention};
   * inserts a `command` node on selection.
   */
  command?: TriggerSuggestionConfig;

  /**
   * Live-typeahead autocomplete config. Selection inserts plain text; no
   * token chip is rendered.
   */
  autocomplete?: AutocompleteConfig;

  /**
   * Starter prompts shown while the editor is empty + focused + editable.
   * Selection inserts the item's `value` (or `label`) AND auto-sends in
   * the same turn (gated by {@link InputConfig.isSendDisabled}).
   */
  starters?: StartersConfig;

  /**
   * Tiptap-shaped configuration. The `tiptap` namespace signals "you're
   * stepping into Tiptap's API directly" — use {@link InputConfig.mention} /
   * `command` / `autocomplete` / `starters` for Carbon-curated chat features.
   *
   * The types in this namespace come from Tiptap and follow its releases.
   * Supported range: `@tiptap/core` `^3.22.5`.
   */
  tiptap?: {
    /**
     * Host-supplied Tiptap extensions appended after the curated bundle.
     * Use to add custom marks, nodes, keymaps, paste rules, input rules,
     * or any other Tiptap extension. These are compared by reference, so
     * memoize them — a fresh array of new instances each render reads as a
     * genuinely different editor and replaces the live one, losing its undo
     * history. The Carbon-curated configs above are compared by value, so
     * rebuilding an equivalent one is free. Callbacks inside them still
     * compare by reference. On {@link InputConfig.mention} and
     * {@link InputConfig.command} keep `onSelect`, `onRemove`,
     * `renderCustomList`, `renderCustomToken`, and a function-valued `items`
     * stable across renders; on {@link InputConfig.autocomplete}, which carries
     * neither `onRemove` nor `renderCustomToken`, keep `onSelect`,
     * `renderCustomList`, and `items`.
     */
    extensions?: Extension[];
  };

  /**
   * Custom action buttons for the chat input, sharing the header's
   * {@link ToolbarAction} shape. How they render depends on the layout:
   * in the default (compact) layout an Add ("+") button opens a Carbon
   * popover containing these actions; in the expanded layout
   * ({@link InputConfig.expanded}) they render inline as icon buttons that
   * collapse into a "more" overflow menu when the row runs out of room
   * (set `fixed: true` to keep an action out of the overflow). If file
   * uploads are also enabled, an "Add files" action is automatically
   * prepended and the standalone upload button is not rendered. The button
   * size is controlled by the input, so a per-action `size` is ignored. An
   * action without an `icon` renders as text in both layouts, named by its
   * `text`.
   *
   * An `onClick` may be `async`. If it throws, or the promise it returns
   * rejects, the chat calls {@link PublicConfig.onError} once with
   * {@link OnErrorType.INTEGRATION_ERROR} and `otherData: { error, action }`,
   * where `error` is what was thrown or rejected and `action` is a copy of the
   * entry the user activated, so match it by its `id`. Only that action stops: the actions stay in place, the
   * other actions and the menu still work, and the user can still type and
   * send. After a failed menu item, focus returns to the menu's button unless
   * your callback moved it. The chat announces nothing, so tell the user what
   * failed from your `onError`.
   */
  actions?: ToolbarAction[];

  /**
   * Renders the input in an expanded layout: the editor fills its own
   * full-width row, with the message actions and send control on a second
   * row beneath it (actions to the start, send to the end). When set, any
   * {@link InputConfig.actions} render inline as icon buttons in that actions
   * row — overflowing into a "more" menu when space is tight — instead of
   * inside the Add ("+") popover, and the
   * {@link WriteableElementName.PROMPT_LINE_ACTIONS_END} slot becomes
   * available. Defaults to false.
   */
  expanded?: boolean;

  /**
   * Error configuration for displaying an error message in the input field.
   * When provided, an error message will be displayed in the prompt line.
   */
  error?: {
    /**
     * The error title to display.
     */
    title: string;
    /**
     * The error description to display.
     */
    description?: string;
    /**
     * Whether the error message container should be collapsible.
     */
    collapsible?: boolean;
  };
}
