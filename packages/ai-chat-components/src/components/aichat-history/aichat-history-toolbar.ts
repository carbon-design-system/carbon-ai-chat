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
import { prefix } from '../../globals/settings.js';
import { toSpreadAttributes } from '../../globals/utils/attribute-values.js';

import '@carbon/web-components/es/components/search/index.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import AddComment16 from '@carbon/icons/es/add-comment/16.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import { stylesForHost } from '../../globals/utils/host-styles.js';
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
 * Chat History Toolbar.
 *
 * @element cds-aichat-history-toolbar
 *
 * @fires {CustomEvent<null>} chat-history-new-chat-click - The new chat button is activated.
 * @fires {CustomEvent<HistorySearchInputEventDetail>} cds-search-input - The Carbon search field value changes.
 * @slot actions-start - Actions before the new chat button.
 * @slot actions-end - Actions after the new chat button.
 */
class CDSAIChatHistoryToolbar extends LitElement {
  static get is() {
    return `${prefix}-aichat-history-toolbar`;
  }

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
   * Accessible label for the search clear button.
   *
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
  private _handleNewChatButtonClick = () => {
    this.dispatchEvent(
      new CustomEvent<null>('chat-history-new-chat-click', {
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

    // Spread removes keys a later object drops, so it always gets an object
    // and leaves out the two labels the template binds with fallbacks.
    const {
      'close-button-label-text': searchCloseButtonLabel,
      'label-text': searchInputLabel,
      ...otherSearchAttributes
    } = searchAttributes ?? {};
    // Fall back to the deprecated property.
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

  static styles = stylesForHost(styles, this.is);
}

export { CDSAIChatHistoryToolbar };
export default CDSAIChatHistoryToolbar;

/** Contains the Carbon search field value. */
export interface HistorySearchInputEventDetail {
  /** Current search field value. */
  value: string;
}
