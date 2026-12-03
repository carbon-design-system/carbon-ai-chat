/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import Restart16 from '@carbon/icons/es/restart/16.js';
import cx from 'classnames';

import ChatButton, {
  CHAT_BUTTON_KIND,
  CHAT_BUTTON_SIZE,
} from '@carbon/ai-chat-components/es/react/chat-button.js';
import { ErrorMessage } from './ErrorMessage';
import { MarkdownWithDefaults } from '../helpers/MarkdownWithDefaults/MarkdownWithDefaults';
import { useCarbonTheme } from '../../hooks/useCarbonTheme';
import { carbonIconToReact } from '../../utils/carbonIcon';
import { LanguagePack } from '../../../types/config/LanguagePack';
import { AppState } from '../../../types/state/AppState';
import type { HasRequestFocus } from '../../../types/utilities/HasRequestFocus';
import { useAriaAnnouncer } from '../../hooks/useAriaAnnouncer';
import { useIntl } from '../../hooks/useIntl';
import { useSelector } from '../../hooks/useSelector';
import { waitForMarkdownElements } from '../../services/ariaAnnouncer';
import { shallowEqual } from '../../store/appStore';
import {
  doFocus,
  focusOnFirstFocusableElement,
  isFocusWithin,
  nodeToText,
} from '../../utils/domUtils';
import type CDSAIChatPanel from '@carbon/ai-chat-components/es/components/chat-shell/src/panel.js';

interface CatastrophicErrorPanelProps {
  title?: string;
  bodyText?: string;
  onRestart: () => void;
  hideRetryButton?: boolean;
}

interface CatastrophicErrorPanelHandle extends HasRequestFocus {
  /**
   * Announces the error title and body, as rendered, through the assertive live region. Skipped when focus is in
   * the panel, because the dialog's name and description already read them.
   */
  announceErrorUnlessFocused: () => Promise<void>;
}

/**
 * The text of a node as a screen reader would hear it, once any markdown in it has rendered.
 */
async function getPlainText(node: Node): Promise<string> {
  await waitForMarkdownElements(node);
  const parts: string[] = [];
  nodeToText(node, parts);
  return parts.join(' ');
}

const CatastrophicErrorPanel = forwardRef<
  CatastrophicErrorPanelHandle,
  CatastrophicErrorPanelProps
>(function CatastrophicErrorPanel(
  { title, bodyText, onRestart, hideRetryButton },
  ref
) {
  const intl = useIntl();
  const announce = useAriaAnnouncer();
  const containerRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const descriptionRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<CDSAIChatPanel | null>(null);
  const [bodyPlainText, setBodyPlainText] = useState('');
  const retryRef = useRef<HTMLElement>(null);
  const { isDarkTheme } = useCarbonTheme();
  const languagePack = useSelector(
    (state: AppState) => ({
      errors_somethingWrong: state.languagePack.errors_somethingWrong,
      buttons_retry: state.languagePack.buttons_retry,
    }),
    shallowEqual
  );
  const assistantName = useSelector(
    (state: AppState) => state.config.public.assistantName
  );

  const errorTitle = useMemo(
    () => title ?? languagePack.errors_somethingWrong,
    [title, languagePack]
  );

  const errorBodyText = useMemo(
    () =>
      bodyText ??
      intl.formatMessage(
        { id: 'errors_communicating' as keyof LanguagePack },
        { assistantName }
      ),
    [bodyText, intl, assistantName]
  );

  const Restart = carbonIconToReact(Restart16);
  const showRetryButton = !hideRetryButton && Boolean(onRestart);

  // The panel's dialog sits in its shadow root, which an ID reference can't reach, so name it by element. Retry or
  // the focused body reads the body, so a description here would read it twice.
  useEffect(() => {
    let panel = containerRef.current?.parentElement;
    while (panel && !('panelAriaDescribedbyElements' in panel)) {
      panel = panel.parentElement;
    }
    if (panel) {
      panelRef.current = panel as CDSAIChatPanel;
      Object.assign(panelRef.current, {
        panelAriaLabelledbyElements: [headingRef.current],
      });
    }
  }, []);

  // Retry's native button sits in its shadow root, so describe it by element.
  useEffect(() => {
    const retry = retryRef.current as
      (HTMLElement & { updateComplete?: Promise<unknown> }) | null;
    if (!retry) {
      return;
    }
    void Promise.resolve(retry.updateComplete).then(() => {
      const button = retry.shadowRoot?.querySelector('button');
      if (button) {
        button.ariaDescribedByElements = [descriptionRef.current];
      }
    });
  }, [showRetryButton]);

  // The body renders in the markdown element's shadow root, where a description can't read it, so keep a plain copy.
  useEffect(() => {
    let isCurrent = true;
    void getPlainText(bodyRef.current).then((text) => {
      if (isCurrent) {
        setBodyPlainText(text);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [errorBodyText]);

  useImperativeHandle(ref, () => ({
    requestFocus: () => {
      // Without a focusable retry button the panel has no control, so the body takes focus and reads after the dialog's
      // name.
      if (retryRef.current && focusOnFirstFocusableElement(retryRef.current)) {
        return true;
      }
      if (bodyRef.current) {
        doFocus(bodyRef.current);
        return true;
      }
      return false;
    },
    announceErrorUnlessFocused: async () => {
      if (!headingRef.current || !bodyRef.current) {
        return;
      }
      const [heading, body] = await Promise.all([
        getPlainText(headingRef.current),
        getPlainText(bodyRef.current),
      ]);
      if (isFocusWithin(panelRef.current ?? containerRef.current)) {
        return;
      }
      announce?.({ messageText: `${heading} ${body}`, assertive: true });
    },
  }));

  return (
    <div
      ref={containerRef}
      className={cx(
        'cds-aichat--catastrophic-error',
        'cds-aichat--panel-content'
      )}>
      <div className="cds-aichat--catastrophic-error__error-text-container">
        <ErrorMessage theme={isDarkTheme ? 'dark' : 'light'} />
        <div
          ref={headingRef}
          className="cds-aichat--catastrophic-error__error-heading"
          role="heading"
          aria-level={2}>
          {errorTitle}
        </div>
        <div
          ref={bodyRef}
          className="cds-aichat--catastrophic-error__error-body"
          tabIndex={-1}>
          <MarkdownWithDefaults text={errorBodyText} highlight={true} />
        </div>
        {/* Hidden from browsing, where the rendered body already reads; Retry's description points here. */}
        <div
          ref={descriptionRef}
          className="cds-aichat--visually-hidden"
          aria-hidden="true">
          {bodyPlainText}
        </div>
        {showRetryButton && (
          <ChatButton
            ref={retryRef}
            className="cds-aichat--catastrophic-error__restart-button"
            kind={CHAT_BUTTON_KIND.TERTIARY}
            size={CHAT_BUTTON_SIZE.SMALL}
            onClick={onRestart}>
            <Restart slot="icon" />
            {languagePack.buttons_retry}
          </ChatButton>
        )}
      </div>
    </div>
  );
});

export default CatastrophicErrorPanel;
export type { CatastrophicErrorPanelHandle };
