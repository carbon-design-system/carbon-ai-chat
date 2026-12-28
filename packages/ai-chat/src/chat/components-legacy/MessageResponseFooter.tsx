/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import FeedbackButtons from '@carbon/ai-chat-components/es/react/feedback-buttons.js';
import type { CDSAIChatFeedbackButtons } from '@carbon/ai-chat-components/es/components/feedback/src/feedback-buttons.js';
import Feedback, {
  type FeedbackInitialValues,
  type FeedbackSubmitDetails,
} from '@carbon/ai-chat-components/es/react/feedback.js';
import prefix from '@carbon/ai-chat-components/es/globals/settings.js';
import { useIntl } from '../hooks/useIntl';
import { useSharedSelector } from '../hooks/useSharedSelector';
import { shallowEqual } from '../../sdk/store/appStore';
import { AppState } from '../../types/state/AppState';
import { useUUID } from '../hooks/useUUID';
import { mergeMessageHistoryFromView } from '../../sdk/utils/messageMetadataCommands';
import { ServiceManager } from '../../sdk/services/ServiceManager';
import { LocalMessageItem } from '../../types/messaging/LocalMessageItem';
import {
  MessageHistoryFeedback,
  MessageResponse,
  MessageResponseHistory,
} from '../../types/messaging/Messages';
import {
  BusEventFeedback,
  BusEventType,
  FeedbackInteractionType,
} from '../../types/events/eventBusTypes';
import { fireUserEvent } from '../services/fireUserEvent';
import { isResponse } from '../../sdk/utils/messageUtils';
import MessageCustomFooterSlot from './MessageCustomFooterSlot';

const selectFeedbackStrings = (state: AppState) => ({
  feedback_categoriesLabel: state.languagePack.feedback_categoriesLabel,
  feedback_defaultPlaceholder: state.languagePack.feedback_defaultPlaceholder,
  feedback_defaultPrompt: state.languagePack.feedback_defaultPrompt,
  feedback_defaultTitle: state.languagePack.feedback_defaultTitle,
  feedback_groupLabel: state.languagePack.feedback_groupLabel,
  feedback_negativeLabel: state.languagePack.feedback_negativeLabel,
  feedback_positiveLabel: state.languagePack.feedback_positiveLabel,
  feedback_submitLabel: state.languagePack.feedback_submitLabel,
});

interface MessageResponseFooterProps {
  serviceManager: ServiceManager;
  message: LocalMessageItem;
  originalMessage: MessageResponse;
  hideFeedback?: boolean;
  allowNewFeedback?: boolean;
  scrollElementIntoView?: (
    element: HTMLElement,
    offsetTop?: number,
    offsetBottom?: number
  ) => void;
  isNestedMessageItem?: boolean;
}

function MessageResponseFooter(props: MessageResponseFooterProps) {
  const {
    serviceManager,
    message: localMessageItem,
    originalMessage: message,
    hideFeedback,
    allowNewFeedback,
    scrollElementIntoView,
    isNestedMessageItem,
  } = props;

  useIntl();
  const languagePack = useSharedSelector(selectFeedbackStrings, shallowEqual);

  const feedbackHistory = useMemo(() => {
    const feedbackID = localMessageItem.item.message_item_options?.feedback?.id;
    if (!feedbackID) {
      return null;
    }
    const historyFeedback = isResponse(message)
      ? message.history?.feedback?.[feedbackID]
      : null;
    return historyFeedback || null;
  }, [localMessageItem, message]);

  const [isPositiveFeedbackSelected, setIsPositiveFeedbackSelected] =
    useState<boolean>(Boolean(feedbackHistory?.is_positive));
  const [isNegativeFeedbackSelected, setIsNegativeFeedbackSelected] =
    useState<boolean>(Boolean(feedbackHistory && !feedbackHistory.is_positive));
  const [isFeedbackSubmitted, setIsFeedbackSubmitted] = useState<boolean>(
    Boolean(feedbackHistory)
  );
  const [isFeedbackOpen, setIsFeedbackOpen] = useState<boolean>(false);
  const feedbackPanelID = useUUID();
  const feedbackDetailsRef = useRef<HTMLDivElement>(null);
  const feedbackButtonsRef = useRef<CDSAIChatFeedbackButtons>(null);
  // Which thumb gets focus back once its details panel closes from inside the
  // panel; null when the panel didn't close that way.
  const focusThumbOnCloseRef = useRef<boolean | null>(null);

  // The panel hides as it closes, which would drop focus to the page. Return
  // focus to the thumb that opened it once the buttons show their new state.
  useEffect(() => {
    const isPositive = focusThumbOnCloseRef.current;
    if (isFeedbackOpen || isPositive === null) {
      return;
    }
    focusThumbOnCloseRef.current = null;
    feedbackButtonsRef.current?.focusButton(isPositive);
  }, [isFeedbackOpen]);

  const feedbackInitialValues: FeedbackInitialValues = useMemo(
    () => ({
      text: feedbackHistory?.text,
      selectedCategories: feedbackHistory?.categories,
    }),
    [feedbackHistory]
  );

  const feedbackOptions =
    localMessageItem.item.message_item_options?.feedback || {};

  const {
    id: feedbackID,
    is_on,
    max_length = 1000,
    show_positive_details = true,
    show_negative_details = true,
    show_text_area = true,
    show_prompt = true,
    title,
    prompt,
    categories,
    placeholder,
    disclaimer,
  } = feedbackOptions;

  const shouldRenderFeedback = !(
    isNestedMessageItem ||
    hideFeedback ||
    (!allowNewFeedback && !feedbackHistory) ||
    !is_on
  );

  const footerOptions =
    localMessageItem.item.message_item_options?.custom_footer_slot;

  const shouldRenderCustomFooter = !(
    isNestedMessageItem ||
    !footerOptions ||
    footerOptions.is_on === false
  );

  if (!shouldRenderFeedback && !shouldRenderCustomFooter) {
    return null;
  }

  function updateFeedbackHistory(data: MessageHistoryFeedback) {
    if (feedbackID) {
      const history: MessageResponseHistory = {
        feedback: {
          [feedbackID]: data,
        },
      };
      mergeMessageHistoryFromView(
        serviceManager,
        localMessageItem.fullMessageID,
        history
      );
    }
  }

  function onFeedbackClicked(isPositive: boolean) {
    const toggleToSelected = isPositive
      ? !isPositiveFeedbackSelected
      : !isNegativeFeedbackSelected;
    const openDetails =
      (isPositive ? show_positive_details : show_negative_details) &&
      toggleToSelected;

    if (toggleToSelected && !openDetails) {
      updateFeedbackHistory({ is_positive: isPositive });
      setIsFeedbackSubmitted(true);

      fireUserEvent(serviceManager, {
        type: BusEventType.FEEDBACK,
        messageItem: localMessageItem.item,
        message,
        interactionType: FeedbackInteractionType.SUBMITTED,
        isPositive,
      } satisfies BusEventFeedback);
    } else {
      setIsFeedbackOpen(openDetails);
      if (openDetails && scrollElementIntoView && feedbackDetailsRef.current) {
        setTimeout(() => {
          scrollElementIntoView(feedbackDetailsRef.current!, 48, 56);
        });
      }

      fireUserEvent(serviceManager, {
        type: BusEventType.FEEDBACK,
        messageItem: localMessageItem.item,
        message,
        interactionType: openDetails
          ? FeedbackInteractionType.DETAILS_OPENED
          : FeedbackInteractionType.DETAILS_CLOSED,
        isPositive,
      } satisfies BusEventFeedback);
    }

    setIsPositiveFeedbackSelected(isPositive ? toggleToSelected : false);
    setIsNegativeFeedbackSelected(isPositive ? false : toggleToSelected);
  }

  function onSubmit(isPositive: boolean, details: FeedbackSubmitDetails) {
    focusThumbOnCloseRef.current = isPositive;
    setIsFeedbackSubmitted(true);
    setIsFeedbackOpen(false);

    const event: BusEventFeedback = {
      type: BusEventType.FEEDBACK,
      messageItem: localMessageItem.item,
      message,
      interactionType: FeedbackInteractionType.SUBMITTED,
      isPositive,
      text: details.text,
      categories: details.selectedCategories,
    };
    fireUserEvent(serviceManager, event);

    updateFeedbackHistory({
      is_positive: event.isPositive,
      text: event.text,
      categories: event.categories,
    });
  }

  const renderFeedbackPopup = (isPositive: boolean) => {
    const isOpen =
      isFeedbackOpen &&
      (isPositive ? isPositiveFeedbackSelected : isNegativeFeedbackSelected);

    let popupCategories;
    if (Array.isArray(categories)) {
      popupCategories = categories;
    } else if (isPositive) {
      popupCategories = categories?.positive;
    } else {
      popupCategories = categories?.negative;
    }

    return (
      <Feedback
        class={`${prefix}--feedback-details-${
          isPositive ? 'positive' : 'negative'
        }`}
        id={`${feedbackPanelID}-feedback-${
          isPositive ? 'positive' : 'negative'
        }`}
        isOpen={isOpen}
        isReadonly={isFeedbackSubmitted}
        maxLength={max_length}
        onClose={() => {
          focusThumbOnCloseRef.current = isPositive;
          onFeedbackClicked(isPositive);
        }}
        onSubmit={(event: CustomEvent<FeedbackSubmitDetails>) =>
          onSubmit(isPositive, event.detail)
        }
        initialValues={
          feedbackHistory && feedbackHistory?.is_positive === isPositive
            ? feedbackInitialValues
            : null
        }
        showTextArea={show_text_area}
        showBody={show_prompt}
        title={title || languagePack.feedback_defaultTitle}
        body={prompt || languagePack.feedback_defaultPrompt}
        categories={popupCategories}
        categoriesLabel={languagePack.feedback_categoriesLabel}
        placeholder={placeholder || languagePack.feedback_defaultPlaceholder}
        disclaimer={disclaimer}
        primaryLabel={languagePack.feedback_submitLabel}
      />
    );
  };

  return (
    <div className="cds-aichat--received--feedback" slot="footer">
      <div className="cds-aichat--message-footer">
        {shouldRenderFeedback && (
          <FeedbackButtons
            ref={feedbackButtonsRef}
            isPositiveOpen={isFeedbackOpen && isPositiveFeedbackSelected}
            isNegativeOpen={isFeedbackOpen && isNegativeFeedbackSelected}
            isPositiveSelected={isPositiveFeedbackSelected}
            isNegativeSelected={isNegativeFeedbackSelected}
            hasPositiveDetails={show_positive_details}
            hasNegativeDetails={show_negative_details}
            isPositiveDisabled={
              isNegativeFeedbackSelected || isFeedbackSubmitted
            }
            isNegativeDisabled={
              isPositiveFeedbackSelected || isFeedbackSubmitted
            }
            positiveLabel={languagePack.feedback_positiveLabel}
            negativeLabel={languagePack.feedback_negativeLabel}
            groupLabel={languagePack.feedback_groupLabel}
            data-cds-aichat-exclude-node-read
            panelID={feedbackPanelID}
            onClick={(event: CustomEvent<{ isPositive: boolean }>) =>
              onFeedbackClicked(event.detail.isPositive)
            }
          />
        )}
        {shouldRenderCustomFooter && footerOptions && (
          <MessageCustomFooterSlot footerOptions={footerOptions} />
        )}
      </div>
      {shouldRenderFeedback && (
        <div ref={feedbackDetailsRef}>
          {renderFeedbackPopup(true)}
          {renderFeedbackPopup(false)}
        </div>
      )}
    </div>
  );
}

export default React.memo(MessageResponseFooter);
