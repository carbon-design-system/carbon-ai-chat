/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { LitElement, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import spread from '@carbon/web-components/es/globals/directives/spread.js';
import prefix from '../../../globals/settings.js';
import { carbonElement } from '../../../globals/decorators/carbon-element.js';

import '@carbon/web-components/es/components/search/search.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import AddComment16 from '@carbon/icons/es/add-comment/16.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import styles from './chat-history.scss?lit';

/**
 * Attributes that can be passed to the cds-search component.
 */
export interface SearchAttributes {
  /**
   * Accessible label for the search input. Carbon hides it visually.
   * An empty value falls back to the toolbar's `searchLabelText`.
   */
  'label-text'?: string;
  /** Placeholder text for the search input */
  placeholder?: string;
  /** Whether the search input is disabled */
  disabled?: boolean;
  /** Value of the search input */
  value?: string;
  /** Label for the close button */
  'close-button-label-text'?: string;
}

/**
 * Maps attribute values to the strings Carbon's spread directive expects.
 * Spread writes `false` as the string "false", which turns a boolean
 * attribute on, and skips `undefined` without removing the old attribute.
 * Leaving out `false`, `null`, and `undefined` keys lets spread remove the
 * attribute. `true` becomes an empty string, the usual boolean form.
 */
function toSpreadAttributes(attributes: Record<string, unknown>) {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) {
      continue;
    }
    result[name] = value === true ? '' : String(value);
  }
  return result;
}

/**
 * Chat History Toolbar.
 *
 * @element cds-aichat-history-toolbar
 *
 */
@carbonElement(`${prefix}-history-toolbar`)
class CDSAIChatHistoryToolbar extends LitElement {
  /**
   * Sets default slot value to toolbar
   */
  @property({ type: String, reflect: true })
  slot = 'toolbar';

  /**
   * Label for new chat button.
   */
  @property({ type: String, attribute: 'new-chat-label' })
  newChatLabel = 'New chat';

  /**
   * `true` to remove search from toolbar.
   */
  @property({ type: Boolean, attribute: 'search-off', reflect: true })
  searchOff;

  /**
   * @deprecated Use `searchAttributes['close-button-label-text']` instead.
   * This property will be removed in a future major version.
   */
  @property({ type: String, attribute: 'close-button-label-text' })
  closeButtonLabelText = 'Clear search';

  /**
   * Accessible label for the search input. Carbon hides it visually.
   * A non-empty `searchAttributes['label-text']` overrides it while set.
   */
  @property({ type: String, attribute: 'search-label-text' })
  searchLabelText = 'Search chat history';

  /**
   * Toggles the native autofocus attribute on the text input
   */
  @property({ type: Boolean, reflect: true })
  autofocus;

  /**
   * Optional attributes to pass to the cds-search component.
   * Allows customization of search behavior and appearance.
   *
   * Note: This is a JavaScript property only (not an HTML attribute).
   * Use `.searchAttributes` to set it programmatically.
   *
   * Default values:
   * - `close-button-label-text`: "Clear search" (can be overridden via deprecated `closeButtonLabelText` property)
   * - `label-text`: "Search chat history" (can be overridden via the `searchLabelText` property; an empty value falls back to it)
   *
   * @example
   * ```javascript
   * // Via JavaScript property
   * const toolbar = document.querySelector('cds-aichat-history-toolbar');
   * toolbar.searchAttributes = {
   *   'label-text': 'Search conversations',
   *   placeholder: 'Type to search...',
   *   disabled: false,
   *   value: ''
   * };
   * ```
   *
   * @example
   * ```html
   * <!-- Via Lit template binding -->
   * <cds-aichat-history-toolbar
   *   .searchAttributes=${{
   *     'label-text': 'Search conversations',
   *     placeholder: 'Type to search...'
   *   }}
   * ></cds-aichat-history-toolbar>
   * ```
   */
  @property({ type: Object, attribute: false })
  searchAttributes?: SearchAttributes;

  /**
   * Handles new chat button click event
   */
  _handleNewChatButtonClick = () => {
    this.dispatchEvent(
      new CustomEvent('chat-history-new-chat-click', {
        bubbles: true,
        composed: true,
      })
    );
  };

  render() {
    const {
      closeButtonLabelText,
      searchLabelText,
      newChatLabel,
      searchOff,
      searchAttributes,
      _handleNewChatButtonClick: handleNewChatButtonClick,
    } = this;

    // Use searchAttributes['close-button-label-text'] if provided, otherwise fall back to deprecated property.
    // The same goes for 'label-text' and searchLabelText, which gives the
    // search input its accessible name.
    // The template binds both labels itself, so spread leaves them out: spread
    // removes an attribute when a later object drops its key. Spread always
    // gets an object, even an empty one, so clearing searchAttributes also
    // removes the attributes it set.
    const {
      'close-button-label-text': searchCloseButtonLabel,
      'label-text': searchInputLabel,
      ...otherSearchAttributes
    } = searchAttributes ?? {};
    const effectiveCloseButtonLabel =
      searchCloseButtonLabel ?? closeButtonLabelText;
    // An empty label would leave the input with no accessible name.
    const effectiveSearchLabel = searchInputLabel || searchLabelText;

    return html` <slot name="actions-start"></slot>
      ${
        !searchOff
          ? html`<cds-search
              close-button-label-text=${effectiveCloseButtonLabel}
              label-text=${effectiveSearchLabel}
              ${spread(toSpreadAttributes(otherSearchAttributes))}
              ?autofocus=${this.autofocus}></cds-search>`
          : nothing
      }
      <slot name="actions-end"></slot>
      <cds-icon-button
        align="top-right"
        size="md"
        @click=${handleNewChatButtonClick}>
        ${iconLoader(AddComment16, {
          slot: 'icon',
        })}
        <span slot="tooltip-content">${newChatLabel}</span>
      </cds-icon-button>`;
  }

  static styles = styles;
}

export { CDSAIChatHistoryToolbar };
export default CDSAIChatHistoryToolbar;
