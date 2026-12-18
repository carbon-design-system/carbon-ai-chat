/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Tiptap-shaped configs for the chat-input subsystem. The Carbon factories
 * (`carbonMention`, `carbonCommand`, `carbonAutocomplete`,
 * `carbonStarterTrigger`) and the shell consume these types directly.
 */

import type { CarbonIcon } from '@carbon/web-components/es/globals/internal/icon-loader-utils.js';

/**
 * Single list-item shape used by both the autocomplete-list-manager and the
 * starter list.
 */
export interface SuggestionItem {
  /** Unique identifier for the item. */
  id: string;
  /** Display label shown in the suggestion list. */
  label: string;
  /**
   * String value inserted into the message on selection. Defaults to label.
   * A chosen mention or command reads as this value in the prompt line's
   * text, not as its trigger plus label. With no value, it reads as the bare
   * label.
   */
  value?: string;
  /** Optional description shown below the label. */
  description?: string;
  /**
   * Optional leading visual for the item.
   *
   * Can be:
   * - a string URL for an avatar image
   * - an icon from `@carbon/icons` (CarbonIcon descriptor)
   * - an icon component that renders at a pixel `size`, such as one from
   *   `@carbon/icons-react`
   *
   * The element renders only strings and CarbonIcon descriptors. The React
   * wrapper converts an icon component to a CarbonIcon before rendering.
   */
  avatar?: string | CarbonIcon | ((props: { size: number }) => unknown);
  /** Whether the item is disabled and cannot be selected. */
  disabled?: boolean;
  /**
   * Whether the trigger character prefixes this item's rendered chip (e.g.
   * `/summarize` instead of `summarize`). Only meaningful for items
   * selected through a mention/command picker — chip-less surfaces
   * (autocomplete, starters) ignore it. Overrides
   * {@link TriggerSuggestionConfig.showTriggerInChip} and the built-in
   * default (commands show their trigger, mentions don't) when set, so a
   * single `@` picker can mix items that read as a bare name (people) with
   * items that read as `@name` (files, agents, ...).
   */
  showTriggerInChip?: boolean;
  /**
   * Optional group identifier. Items sharing the same `groupId` are rendered
   * together under a single group heading in the suggestion list. Items
   * without a `groupId` are rendered as ungrouped before any groups.
   * Group order follows first-occurrence of each `groupId` in the array.
   */
  groupId?: string;
  /**
   * Human-readable title for the group header. Every item in the group should
   * supply this so the header renders correctly if filtering leaves only a
   * non-first item visible.
   */
  groupTitle?: string;
}

/**
 * Represents a group of related suggestion items with a title.
 */
export interface SuggestionItemGroup {
  /** Unique identifier for the group (matches the items' `groupId`). */
  id: string;
  /** Title displayed above the group. */
  title: string;
  /** Items that belong to this group. */
  items: SuggestionItem[];
}

/**
 * Props passed to the custom list renderer.
 */
export interface CustomListProps {
  /** Current filtered items to display. */
  items: SuggestionItem[];
  /** Current query string (text after trigger). */
  query: string;
  /** Callback to invoke when list should be dismissed. */
  onDismiss: () => void;
  /**
   * Callback to invoke when user sends an item directly to chat, bypassing
   * the editor.
   */
  onSend: (text: string) => void;
  /**
   * Callback to invoke when user selects an item to insert into the editor
   * without sending to chat.
   */
  onSelect: (item: SuggestionItem) => void;
}

/**
 * Fields shared by every suggestion config.
 */
export interface BaseSuggestionConfig {
  /**
   * Static item list, or an async function called with the current query
   * string. Resolved by the autocomplete controller once per query change —
   * the Tiptap extensions never call it.
   */
  items:
    | SuggestionItem[]
    | ((query: string) => Promise<SuggestionItem[]> | SuggestionItem[]);

  /**
   * Minimum query length before `items()` is called. Defaults to 0. Applied
   * by the autocomplete controller, which owns resolution for every trigger.
   */
  minQueryLength?: number;

  /**
   * Called for each item the user chooses: after the controller inserts it,
   * or, for an autocomplete item the built-in list sends directly, before it
   * sends.
   */
  onSelect?: (item: SuggestionItem) => void;

  /** Replace the built-in suggestion list UI. */
  renderCustomList?: (props: CustomListProps) => HTMLElement | unknown;

  /**
   * When `true`, clicking a suggestion item fires `cds-aichat-autocomplete-select`
   * and inserts the item into the editor rather than sending immediately.
   * Defaults to `false`. This property is omitted in TriggerSuggestionConfig
   * since mentions and commands should always insert into the editor.
   */
  disableDirectSend?: boolean;
}

/**
 * Trigger-character-driven suggestion config. Used by `carbonMention` and
 * `carbonCommand` (the carbon factories distinguish them only by their
 * default Tiptap node `name`).
 *
 * Mention and command items always insert a token chip into the editor.
 * `disableDirectSend` is always `true` for these triggers and is therefore
 * omitted so it cannot be set or overridden.
 */
export interface TriggerSuggestionConfig extends Omit<
  BaseSuggestionConfig,
  'disableDirectSend' | 'onSelect'
> {
  /** Character that activates the suggestion (e.g. "@", "/"). */
  trigger: string;

  /** Whether the trigger must appear at the start of the input/line, or
   *  anywhere. Defaults to "anywhere". */
  triggerPosition?: 'start' | 'anywhere';

  /**
   * Replace the visual element rendered inside the token chip. Return an
   * `HTMLElement`, or content the chat's framework renderer accepts, such as
   * a React node. Return `null` or `undefined` to keep the default chip.
   */
  renderCustomToken?: (item: SuggestionItem) => unknown;

  /**
   * Called whenever a token chip for this trigger **enters** the editor via
   * any user edit: selecting from the autocomplete, undo restoring a deleted chip,
   * or redo. Fires once per added node instance (duplicate chips with
   * the same id are tracked individually).
   *
   * The item is reconstructed from the node's stored attributes (`id`,
   * `label`, `value`, plus any custom fields preserved in `data`);
   * presentation-only fields (`avatar`, `description`, `disabled`,
   * `showTriggerInChip`) are not retained on the node and are absent.
   * `updateContent` tags host-origin transactions and suppresses `onSelect`.
   * Raw `getEditor()` commands require explicit `setHostOriginMeta` tagging.
   *
   * Use the symmetric {@link TriggerSuggestionConfig.onRemove} to keep
   * host-owned structured data in sync in both directions.
   */
  onSelect?: (item: SuggestionItem) => void;

  /**
   * Called when a token chip for this trigger **leaves** the editor via any
   * user edit: backspace, delete, cut, select-all+type, undo of an insert, ....
   * Fires once per removed node instance, so deleting one of two identical
   * chips fires exactly once. Use it to keep host-owned structured data in sync
   * with the editor.
   *
   * The item is reconstructed from the node's stored attributes (`id`,
   * `label`, `value`, plus any custom fields preserved in `data`);
   * presentation-only fields (`avatar`, `description`, `disabled`,
   * `showTriggerInChip`) are not retained on the node and are absent.
   * `updateContent` tags host-origin transactions and suppresses `onRemove`.
   * Raw `getEditor()` commands require explicit `setHostOriginMeta` tagging.
   */
  onRemove?: (item: SuggestionItem) => void;

  /**
   * Default for whether the trigger character prefixes the rendered chip,
   * applied to every item from this config unless the item sets its own
   * {@link SuggestionItem.showTriggerInChip}. Defaults to `true` for
   * `carbonCommand` and `false` for `carbonMention` when omitted.
   */
  showTriggerInChip?: boolean;
}

/**
 * Live autocomplete config. Selection inserts plain text (no token chip).
 *
 * Note: only one autocomplete config per editor is supported, because Tiptap
 * resolves extensions by name.
 */
/*
 * The empty extends is deliberate. `type AutocompleteConfig =
 * BaseSuggestionConfig` is transparent to the checker, so TypeDoc resolves
 * `InputConfig.autocomplete` past it and links the docs site to the
 * BaseSuggestionConfig page instead. An interface gives this type its own
 * symbol, which survives the lookup.
 */

export interface AutocompleteConfig extends BaseSuggestionConfig {}

/**
 * Configuration for starter prompts — shown when the editor is empty and
 * focused. Extends {@link BaseSuggestionConfig} so consumers can supply a
 * `renderCustomList` (e.g. to add a header above the list).
 *
 * `items` is required and must be a static array (starters are resolved once
 * from storage, not re-queried per keystroke).
 */
export interface StartersConfig extends Pick<
  BaseSuggestionConfig,
  'renderCustomList' | 'disableDirectSend'
> {
  /** The starter prompts to display. */
  items: SuggestionItem[];
  /**
   * Controls whether the starters list is active. Defaults to `true`.
   *
   * When true, the list appears automatically whenever the editor is focused
   * and empty. Set to false to suppress the list without removing the config
   * entirely. Keeping the config present with isOn: false leaves the editor
   * intact and lets you toggle the list on and off instantly.
   */
  isOn?: boolean;
}

/**
 * Detail payload for the trigger-change event emitted by the Carbon trigger
 * factories (mention, command, autocomplete, and starter). This is the only
 * definition; `../types.ts` re-exports it.
 */
export interface TriggerChangeEventDetail {
  /** The trigger type that fired (`"mention"`/`"command"`/`"autocomplete"`/`"starter"`). */
  type: string;
  /** The current query string typed after the trigger character. */
  query: string;
  /** The character offset of the trigger in the editor content. */
  triggerOffset: number;
}
