/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { carbonElement } from '@carbon/ai-chat-components/es/globals/decorators/index.js';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';
import {
  CHAT_BUTTON_KIND,
  CHAT_BUTTON_SIZE,
} from '@carbon/ai-chat-components/es/components/chat-button/src/chat-button.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import Restart16 from '@carbon/icons/es/restart/16.js';
import { NativeChatView } from '../../shared/NativeChatView';
import { shallowEqual } from '../../../../sdk/store/appStore';
import { getCarbonTheme, selectCarbonTheme } from '../../../utils/carbonTheme';
import type { IntlShape } from '../../../../sdk/utils/i18n';
import type { AppState } from '../../../../types/state/AppState';
import { chatStore } from '../../../services/attachChatView';
import { waitForMarkdownElements } from '../../../services/ariaAnnouncer';
import {
  focusOnFirstFocusableElement,
  isFocusWithin,
  nodeToText,
} from '../../../utils/domUtils';
import { renderErrorIllustration } from './panelIllustrations';
import {
  isSamePanelContent,
  type PanelBodyContentDetail,
} from './panelBodyContent';

/** The parts of `cds-aichat-panel` the error body reads and sets. */
type ErrorPanelFrame = HTMLElement & {
  panelAriaLabelledbyElements?: Element[];
  updateComplete?: Promise<unknown>;
};

const nextFrame = () => new Promise(requestAnimationFrame);

/**
 * The text of a node as a screen reader hears it, once any markdown in it has
 * rendered.
 */
async function plainText(node: Node): Promise<string> {
  await waitForMarkdownElements(node);
  const parts: string[] = [];
  nodeToText(node, parts);
  return parts.join(' ').trim();
}

interface CatastrophicErrorPanelProps {
  title?: string;
  bodyText?: string;
  onRestart: () => void;
  hideRetryButton?: boolean;
}

@carbonElement('cds-aichat-error-body')
class ErrorBody extends NativeChatView {
  @property({ attribute: false })
  panelTitle?: string;

  @property({ attribute: false })
  bodyText?: string;

  @property({ attribute: false })
  onRestart: () => void;

  @property({ type: Boolean, attribute: false })
  hideRetryButton = false;

  private languagePack: Pick<
    AppState['languagePack'],
    'errors_somethingWrong' | 'buttons_retry'
  >;
  private intl: IntlShape;
  private assistantName: string;
  private isDark = false;
  private readonly gradientID = uuid();
  // Takes focus when the panel has no Retry, so it reads after the dialog's
  // name.
  private readonly contentTarget = Object.assign(
    document.createElement('div'),
    {
      className: 'cds-aichat--catastrophic-error__error-body',
      tabIndex: -1,
    }
  );
  // The body renders in the markdown element's shadow root, where a
  // description can't read it, so Retry is described by this plain copy.
  private descriptionText = '';
  private descriptionGeneration = 0;
  private isMainWindowOpen = false;
  private checkedInitialOpen = false;
  private isReachingUser = false;
  private frame?: ErrorPanelFrame;
  private markBodyRendered: () => void;
  private readonly bodyRendered = new Promise<void>((resolve) => {
    this.markBodyRendered = resolve;
  });
  private reportedContent?: PanelBodyContentDetail;
  private hasReportedContent = false;
  private releaseGeneration = 0;

  protected onViewConnected() {
    this.selectStore(
      (state) => ({
        errors_somethingWrong: state.languagePack.errors_somethingWrong,
        buttons_retry: state.languagePack.buttons_retry,
      }),
      (languagePack) => {
        this.languagePack = languagePack;
      },
      shallowEqual
    );
    this.selectStore(
      (state) => state.config.public.assistantName,
      (assistantName) => {
        this.assistantName = assistantName;
      }
    );
    this.selectStore(
      (state) => getCarbonTheme(selectCarbonTheme(state)).isDarkTheme,
      (isDark) => {
        this.isDark = isDark;
      }
    );
    this.selectView(
      (state) => state.intl,
      (intl) => {
        this.intl = intl;
      }
    );
    this.selectStore(
      (state) => state.view.persistedToBrowserStorage.viewState.mainWindow,
      (open) => {
        const opened = open && !this.isMainWindowOpen;
        this.isMainWindowOpen = open;
        // The first call is the state at connect, which checkInitialOpen
        // covers.
        if (opened && this.checkedInitialOpen && this.isFrameOpen()) {
          void this.reachUser();
        }
      }
    );
    const frame = this.findFrame();
    if (frame) {
      frame.addEventListener('openend', this.onFrameOpenEnd);
      this.own(() => frame.removeEventListener('openend', this.onFrameOpenEnd));
    }
  }

  /**
   * Focuses Retry, else the body. Returns whether focus is inside the panel
   * afterward.
   */
  requestFocus(): boolean {
    const retry = this.retry();
    if (retry && focusOnFirstFocusableElement(retry)) {
      return true;
    }
    if (this.contentTarget.isConnected) {
      this.contentTarget.focus();
      return isFocusWithin(this.contentTarget);
    }
    return false;
  }

  /**
   * Reads the rendered body again for Retry's description. The body renders
   * after this element updates, so its renderer calls this once it commits.
   */
  async refreshDescription(): Promise<void> {
    this.markBodyRendered();
    const generation = ++this.descriptionGeneration;
    const text = await plainText(this.contentTarget);
    if (generation !== this.descriptionGeneration) {
      return;
    }
    if (text !== this.descriptionText) {
      this.descriptionText = text;
      this.requestUpdate();
    }
  }

  private isFrameOpen(): boolean {
    return Boolean(this.frame?.classList.contains('panel--open'));
  }

  /**
   * Announces an open panel the chat's own open focus didn't land in. The
   * window can open after the panel does, so this waits for the window to
   * show and that focus to run. One run at a time: a panel opening during a
   * window open is announced once.
   */
  private async reachUser(): Promise<void> {
    if (this.isReachingUser) {
      return;
    }
    this.isReachingUser = true;
    try {
      await this.bodyRendered;
      // The shell takes up the window's new state a frame later.
      await nextFrame();
      await this.viewState?.appWindow?.whenReady();
      await nextFrame();
      if (!this.isConnected || !this.isMainWindowOpen || !this.isFrameOpen()) {
        return;
      }
      if (!this.viewState?.appWindow) {
        this.requestFocusWithoutShell();
      }
      await this.announceErrorUnlessFocused();
    } finally {
      this.isReachingUser = false;
    }
  }

  /**
   * A shell that failed to render gives up its handles, so its error panel
   * moves focus itself, under the same page-load rule.
   */
  private requestFocusWithoutShell(): void {
    const { config, view } = chatStore(
      this.viewState.serviceManager
    ).getState();
    const isPageLoad =
      !view.initialViewChangeComplete || view.isHydratingCounter > 0;
    if (
      !isPageLoad ||
      config.public.shouldTakeFocusIfOpensAutomatically !== false
    ) {
      this.requestFocus();
    }
  }

  /**
   * Announces the title and body, as rendered, through the assertive live
   * region. Skipped when focus is in the panel, because the dialog's name and
   * Retry's description already read them.
   */
  private async announceErrorUnlessFocused(): Promise<void> {
    const heading = this.heading();
    if (!heading) {
      return;
    }
    const [title, body] = await Promise.all([
      plainText(heading),
      plainText(this.contentTarget),
    ]);
    if (!this.viewState || isFocusWithin(this.frame ?? this)) {
      return;
    }
    this.viewState.announcer.announce({
      messageText: `${title} ${body}`,
      assertive: true,
    });
  }

  private readonly onFrameOpenEnd = (event: Event) => {
    const { detail } = event as CustomEvent<{ isReactivation?: boolean }>;
    // A panel shown again after a cover gets its focus back from the shell. A
    // closed chat takes no focus and announces nothing; opening the chat
    // moves focus to the panel.
    if (
      event.target !== this.frame ||
      detail?.isReactivation ||
      !this.isMainWindowOpen
    ) {
      return;
    }
    // The panel can show before this body gets the update's fields, such as
    // a hidden Retry, so focus once they're in.
    requestAnimationFrame(() => {
      if (this.isConnected && this.isFrameOpen()) {
        this.viewState?.appWindow?.requestAutomaticFocus();
        void this.reachUser();
      }
    });
  };

  private findFrame(): ErrorPanelFrame | undefined {
    this.frame = this.closest<ErrorPanelFrame>('cds-aichat-panel') ?? undefined;
    return this.frame;
  }

  private heading() {
    return this.querySelector<HTMLElement>(
      '.cds-aichat--catastrophic-error__error-heading'
    );
  }

  private retry() {
    return this.querySelector<
      HTMLElement & { updateComplete?: Promise<unknown> }
    >('.cds-aichat--catastrophic-error__restart-button');
  }

  private nameFrameAndDescribeRetry() {
    const heading = this.heading();
    if (
      this.frame &&
      heading &&
      this.frame.panelAriaLabelledbyElements?.[0] !== heading
    ) {
      // The dialog sits in the panel's shadow root, which an ID reference
      // can't reach, so name it by element.
      this.frame.panelAriaLabelledbyElements = [heading];
    }
    const retry = this.retry();
    const description = this.querySelector(
      '.cds-aichat--catastrophic-error__description'
    );
    if (retry && description) {
      // Retry's native button sits in its shadow root, so describe it by
      // element.
      void Promise.resolve(retry.updateComplete).then(() => {
        const button = retry.shadowRoot?.querySelector('button');
        if (button) {
          button.ariaDescribedByElements = [description];
        }
      });
    }
  }

  /** A panel already open when it first renders fires no openend. */
  private checkInitialOpen() {
    if (this.checkedInitialOpen || !this.frame) {
      return;
    }
    this.checkedInitialOpen = true;
    const { frame } = this;
    void Promise.resolve(frame.updateComplete).then(() => {
      if (this.isConnected && this.isMainWindowOpen && this.isFrameOpen()) {
        void this.reachUser();
      }
    });
  }

  disconnectedCallback() {
    const generation = ++this.releaseGeneration;
    super.disconnectedCallback();
    queueMicrotask(() => {
      if (!this.isConnected && generation === this.releaseGeneration) {
        this.reportContent(undefined);
      }
    });
  }

  protected updated() {
    if (!this.viewState) {
      return;
    }
    this.nameFrameAndDescribeRetry();
    this.checkInitialOpen();
    this.reportContent(
      this.contentTarget.isConnected
        ? {
            target: this.contentTarget,
            text:
              this.bodyText ??
              this.intl.formatMessage(
                { id: 'errors_communicating' },
                { assistantName: this.assistantName }
              ),
          }
        : undefined
    );
  }

  private reportContent(detail: PanelBodyContentDetail | undefined) {
    if (
      this.hasReportedContent &&
      isSamePanelContent(this.reportedContent, detail)
    ) {
      return;
    }
    this.hasReportedContent = true;
    this.reportedContent = detail;
    this.dispatchEvent(
      new CustomEvent('panel-content-ready', { detail: detail ?? null })
    );
  }

  protected renderView() {
    return html`
      <div class="cds-aichat--catastrophic-error cds-aichat--panel-content">
        <div class="cds-aichat--catastrophic-error__error-text-container">
          ${renderErrorIllustration(this.isDark ? 'dark' : 'light', this.gradientID)}
          <div
            class="cds-aichat--catastrophic-error__error-heading"
            role="heading"
            aria-level="2"
            .textContent=${this.panelTitle ?? this.languagePack.errors_somethingWrong}></div>
          ${this.contentTarget}
          <div
            class="cds-aichat--catastrophic-error__description cds-aichat--visually-hidden"
            aria-hidden="true"
            .textContent=${this.descriptionText}></div>
          ${
            !this.hideRetryButton && this.onRestart
              ? html`<cds-aichat-button
                  class="cds-aichat--catastrophic-error__restart-button"
                  kind=${CHAT_BUTTON_KIND.TERTIARY}
                  size=${CHAT_BUTTON_SIZE.SMALL}
                  @click=${this.onRestart}>
                  ${iconLoader(Restart16, { slot: 'icon' })}
                  ${this.languagePack.buttons_retry}
                </cds-aichat-button>`
              : nothing
          }
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-error-body': ErrorBody;
  }
}

export type { CatastrophicErrorPanelProps };
export { ErrorBody };
