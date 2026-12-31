/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '@carbon/web-components/es/components/icon-button/index.js';
import type CDSIconButton from '@carbon/web-components/es/components/icon-button/icon-button.js';

import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import ThumbsDown16 from '@carbon/icons/es/thumbs-down/16.js';
import ThumbsDownFilled16 from '@carbon/icons/es/thumbs-down--filled/16.js';
import ThumbsUp16 from '@carbon/icons/es/thumbs-up/16.js';
import ThumbsUpFilled16 from '@carbon/icons/es/thumbs-up--filled/16.js';
import { html, LitElement, PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { carbonElement } from '../../../globals/decorators/index.js';
import prefix from '../../../globals/settings.js';
import commonStyles from '../../../globals/scss/common.scss?lit';
import styles from './feedback-buttons.scss?lit';
import { isDirectionRTL } from '../../../globals/utils/rtl-utils.js';

const DEFAULT_POSITIVE_LABEL = 'Good response';
const DEFAULT_NEGATIVE_LABEL = 'Bad response';
const DEFAULT_GROUP_LABEL = 'Response feedback';

/**
 * Feedback buttons component
 * @element cds-aichat-feedback-buttons
 */
@carbonElement(`${prefix}-feedback-buttons`)
class CDSAIChatFeedbackButtons extends LitElement {
  static styles = [commonStyles, styles];

  /**
   * Whether the component is in RTL mode.
   * @internal
   */
  @state() private isRTL = false;

  /**
   * Indicates if the details panel for the positive feedback is open.
   */
  @property({ type: Boolean, attribute: 'is-positive-open', reflect: true })
  isPositiveOpen = false;

  /**
   * Indicates if the details panel for the negative feedback is open.
   */
  @property({ type: Boolean, attribute: 'is-negative-open', reflect: true })
  isNegativeOpen = false;

  /**
   * Indicates if the positive feedback button should shown as selected.
   */
  @property({ type: Boolean, attribute: 'is-positive-selected', reflect: true })
  isPositiveSelected = false;

  /**
   * Indicates if the positive feedback button will be used to show or hide a details panel.
   */
  @property({ type: Boolean, attribute: 'has-positive-details', reflect: true })
  hasPositiveDetails = false;

  /**
   * Indicates if the negative feedback button will be used to show or hide a details panel.
   */
  @property({ type: Boolean, attribute: 'has-negative-details', reflect: true })
  hasNegativeDetails = false;

  /**
   * Indicates if the positive feedback button should shown as selected.
   */
  @property({ type: Boolean, attribute: 'is-negative-selected', reflect: true })
  isNegativeSelected = false;

  /**
   * Indicates if the positive feedback button should shown as disabled.
   */
  @property({ type: Boolean, attribute: 'is-positive-disabled', reflect: true })
  isPositiveDisabled = false;

  /**
   * Indicates if the negative feedback button should shown as disabled.
   */
  @property({ type: Boolean, attribute: 'is-negative-disabled', reflect: true })
  isNegativeDisabled = false;

  /**
   * The label for the positive button.
   */
  @property({ type: String, attribute: 'positive-label', reflect: true })
  positiveLabel?: string;

  /**
   * The label for the negative button.
   */
  @property({ type: String, attribute: 'negative-label', reflect: true })
  negativeLabel?: string;

  /**
   * The accessible name of the group that holds both buttons. Screen readers
   * read it when focus lands on the group, such as after feedback is submitted.
   * Defaults to "Response feedback".
   */
  @property({ type: String, attribute: 'group-label', reflect: true })
  groupLabel?: string;

  /**
   * The unique ID of the panel that is used for showing details.
   *
   * @deprecated This property has no effect. Removed in 2.0.0.
   */
  @property({ type: String, attribute: 'panel-id', reflect: true })
  panelID?: string;

  /**
   * Dispatches an event notifying listeners that a button has been clicked.
   */
  handleButtonClick(isPositive: boolean) {
    this.dispatchEvent(
      new CustomEvent<FeedbackButtonsClickEventDetail>(
        'feedback-buttons-click',
        {
          detail: { isPositive },
          bubbles: true,
          composed: true,
        }
      )
    );
  }

  /**
   * Moves focus to the positive or negative button. Call it when the details
   * panel that a button opened closes, so focus returns to that button rather
   * than falling back to the page. If that button is disabled, such as after
   * feedback is submitted, focus moves to the group that holds both buttons.
   */
  async focusButton(isPositive: boolean) {
    await this.updateComplete;
    const thumb = this._getThumb(isPositive);
    await thumb?.updateComplete;
    const button = thumb?.shadowRoot?.querySelector('button');
    if (button && !button.disabled) {
      button.focus();
      return;
    }
    this.shadowRoot
      ?.querySelector<HTMLElement>(`.${prefix}--feedback-buttons`)
      ?.focus();
  }

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    this._syncButtonStates();
  }

  /**
   * Puts the pressed and expanded states on the `<button>` that Carbon renders
   * inside each thumbs button, since that inner button is what takes focus.
   * Carbon doesn't forward `aria-expanded`, and its own `aria-pressed` only
   * appears while a button is selected, so a screen reader wouldn't hear that
   * an unselected thumb is a toggle.
   */
  private async _syncButtonStates() {
    const positive = this._getThumb(true);
    const negative = this._getThumb(false);
    // The inner buttons render in each icon button's own update.
    await Promise.all([positive?.updateComplete, negative?.updateComplete]);

    const states = [
      {
        host: positive,
        isPressed: this.isPositiveSelected,
        isExpanded:
          this.isPositiveDisabled || !this.hasPositiveDetails
            ? null
            : Boolean(this.isPositiveOpen),
      },
      {
        host: negative,
        isPressed: this.isNegativeSelected,
        isExpanded:
          this.isNegativeDisabled || !this.hasNegativeDetails
            ? null
            : Boolean(this.isNegativeOpen),
      },
    ];

    for (const { host, isPressed, isExpanded } of states) {
      const button = host?.shadowRoot?.querySelector('button');
      if (!button) {
        continue;
      }
      button.setAttribute('aria-pressed', String(Boolean(isPressed)));
      if (isExpanded === null) {
        button.removeAttribute('aria-expanded');
      } else {
        button.setAttribute('aria-expanded', String(isExpanded));
      }
    }
  }

  /**
   * Returns the positive or negative thumbs button.
   */
  private _getThumb(isPositive: boolean) {
    return this.shadowRoot?.querySelector<CDSIconButton>(
      `.${prefix}--feedback-buttons-${isPositive ? 'positive' : 'negative'}`
    );
  }

  render() {
    // Detect RTL mode from document direction
    this.isRTL = isDirectionRTL();

    const handleButtonClick = (isPositive: boolean) => {
      this.handleButtonClick(isPositive);
    };

    // Flip tooltip alignment in RTL mode
    const tooltipAlign = this.isRTL ? 'top-end' : 'top-start';

    // tabindex="-1" lets focusButton() land on the group when a thumb is disabled.
    return html`<div
      class="${prefix}--feedback-buttons"
      role="group"
      aria-label=${this.groupLabel || DEFAULT_GROUP_LABEL}
      tabindex="-1">
      <cds-icon-button
        class="${prefix}--feedback-buttons-positive"
        size="sm"
        align=${tooltipAlign}
        kind="ghost"
        ?disabled=${this.isPositiveDisabled}
        @click="${() => handleButtonClick(true)}">
        <span slot="icon"
          >${iconLoader(
            this.isPositiveSelected ? ThumbsUpFilled16 : ThumbsUp16
          )}</span
        >
        <span slot="tooltip-content"
          >${this.positiveLabel || DEFAULT_POSITIVE_LABEL}</span
        >
      </cds-icon-button>
      <cds-icon-button
        class="${prefix}--feedback-buttons-negative"
        size="sm"
        align=${tooltipAlign}
        kind="ghost"
        ?disabled=${this.isNegativeDisabled}
        @click="${() => handleButtonClick(false)}">
        <span slot="icon"
          >${iconLoader(
            this.isNegativeSelected ? ThumbsDownFilled16 : ThumbsDown16
          )}</span
        >
        <span slot="tooltip-content"
          >${this.negativeLabel || DEFAULT_NEGATIVE_LABEL}</span
        >
      </cds-icon-button>
    </div>`;
  }
}

interface FeedbackButtonsClickEventDetail {
  isPositive: boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-feedback-buttons': CDSAIChatFeedbackButtons;
  }
}

export { CDSAIChatFeedbackButtons, type FeedbackButtonsClickEventDetail };
export default CDSAIChatFeedbackButtons;
