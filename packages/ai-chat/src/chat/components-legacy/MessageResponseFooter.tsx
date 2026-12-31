/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useMemo, useRef, useState } from 'react';
import cloneDeep from 'lodash-es/cloneDeep.js';
import FeedbackButtons from '@carbon/ai-chat-components/es/react/feedback-buttons.js';
import Feedback, {
  type FeedbackInitialValues,
  type FeedbackSubmitDetails,
} from '@carbon/ai-chat-components/es/react/feedback.js';
import { prefix } from '@carbon/ai-chat-components/es/globals/settings.js';
import { useIntl } from '../hooks/useIntl';
import { useSharedSelector } from '../hooks/useSharedSelector';
import { shallowEqual } from '../../sdk/store/appStore';
import { AppState } from '../../types/state/AppState';
import { useUUID } from '../hooks/useUUID';
import { mergeMessageHistoryFromView } from '../../sdk/utils/messageMetadataCommands';
import { ServiceManager } from '../../sdk/services/ServiceManager';
import { LocalMessageItem } from '../../types/messaging/LocalMessageItem';
import {
  GenericItem,
  MessageHistoryFeedback,
  MessageResponse,
  MessageResponseHistory,
} from '../../types/messaging/Messages';
import {
  BusEventFeedback,
  BusEventPreFeedback,
  BusEventType,
  FeedbackInteractionType,
} from '../../types/events/eventBusTypes';
import { deepFreeze, readOnlyValues } from '../../sdk/utils/lang/objectUtils';
import { isResponse } from '../../sdk/utils/messageUtils';
import MessageCustomFooterSlot from './MessageCustomFooterSlot';

const selectFeedbackStrings = (state: AppState) => ({
  feedback_categoriesLabel: state.languagePack.feedback_categoriesLabel,
  feedback_defaultPlaceholder: state.languagePack.feedback_defaultPlaceholder,
  feedback_defaultPrompt: state.languagePack.feedback_defaultPrompt,
  feedback_defaultTitle: state.languagePack.feedback_defaultTitle,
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
  // Set while a `pre:feedback` gate runs, so a second click can't start another interaction from the same state.
  const isFeedbackGatePending = useRef(false);
  // Counts closes of the details popup. A close during a gate ends that interaction, so the gate's result is dropped.
  const feedbackCloseCount = useRef(0);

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

  /** Frozen copies of the item and message, for the feedback events' read-only fields. */
  function frozenTarget() {
    return readOnlyValues({ messageItem: localMessageItem.item, message });
  }

  /**
   * Runs `pre:feedback` for an interaction, then calls `apply` and fires `feedback` only if every handler accepts it.
   * A cancel or a failure leaves the controls as they were; the bus logs a failure.
   */
  async function gateFeedback(
    isPositive: boolean,
    interactionType: FeedbackInteractionType,
    apply: (text?: string, categories?: string[]) => void,
    details?: FeedbackSubmitDetails
  ) {
    if (isFeedbackGatePending.current) {
      return;
    }
    const target = frozenTarget();
    const readOnly = (value: unknown) => ({ value, enumerable: true });
    const event = Object.defineProperties(
      {
        type: BusEventType.PRE_FEEDBACK,
        text: details?.text,
        categories: details?.selectedCategories
          ? [...details.selectedCategories]
          : undefined,
      },
      {
        messageItem: readOnly(target.messageItem),
        message: readOnly(target.message),
        isPositive: readOnly(isPositive),
        interactionType: readOnly(interactionType),
      }
    ) as BusEventPreFeedback;
    isFeedbackGatePending.current = true;
    const closeCount = feedbackCloseCount.current;
    let outcome;
    try {
      outcome = await serviceManager.eventBus.gate(
        event,
        serviceManager.instance
      );
    } finally {
      isFeedbackGatePending.current = false;
    }
    if (
      outcome.kind !== 'accepted' ||
      closeCount !== feedbackCloseCount.current
    ) {
      return;
    }
    const { text, categories } = event;
    apply(text, categories);
    notifyFeedback(target, isPositive, interactionType, text, categories);
  }

  function notifyFeedback(
    target: { messageItem: GenericItem; message: MessageResponse },
    isPositive: boolean,
    interactionType: FeedbackInteractionType,
    text?: string,
    categories?: string[]
  ) {
    const event: BusEventFeedback = {
      type: BusEventType.FEEDBACK,
      messageItem: target.messageItem,
      message: target.message,
      interactionType,
      isPositive,
    };
    if (text !== undefined) {
      event.text = text;
    }
    if (categories !== undefined) {
      event.categories = cloneDeep(categories);
    }
    serviceManager.eventBus.notify(deepFreeze(event), serviceManager.instance);
  }

  /** The record the chat saves for a submission, without the fields nobody set. */
  function feedbackRecord(
    isPositive: boolean,
    text?: string,
    categories?: string[]
  ): MessageHistoryFeedback {
    const record: MessageHistoryFeedback = { is_positive: isPositive };
    if (text !== undefined) {
      record.text = text;
    }
    if (categories !== undefined) {
      record.categories = cloneDeep(categories);
    }
    return record;
  }

  function onFeedbackClicked(isPositive: boolean) {
    const toggleToSelected = isPositive
      ? !isPositiveFeedbackSelected
      : !isNegativeFeedbackSelected;
    const openDetails =
      (isPositive ? show_positive_details : show_negative_details) &&
      toggleToSelected;
    const setSelection = () => {
      setIsPositiveFeedbackSelected(isPositive ? toggleToSelected : false);
      setIsNegativeFeedbackSelected(isPositive ? false : toggleToSelected);
    };

    if (!toggleToSelected) {
      // Closing the details popup can't be stopped, so it fires only the notice.
      feedbackCloseCount.current += 1;
      setIsFeedbackOpen(false);
      setSelection();
      notifyFeedback(
        frozenTarget(),
        isPositive,
        FeedbackInteractionType.DETAILS_CLOSED
      );
      return;
    }

    if (openDetails) {
      void gateFeedback(
        isPositive,
        FeedbackInteractionType.DETAILS_OPENED,
        () => {
          setIsFeedbackOpen(true);
          setSelection();
          if (scrollElementIntoView && feedbackDetailsRef.current) {
            setTimeout(() => {
              scrollElementIntoView(feedbackDetailsRef.current!, 48, 56);
            });
          }
        }
      );
      return;
    }

    void gateFeedback(
      isPositive,
      FeedbackInteractionType.SUBMITTED,
      (text, categories) => {
        updateFeedbackHistory(feedbackRecord(isPositive, text, categories));
        setIsFeedbackSubmitted(true);
        setSelection();
      }
    );
  }

  function onSubmit(isPositive: boolean, details: FeedbackSubmitDetails) {
    void gateFeedback(
      isPositive,
      FeedbackInteractionType.SUBMITTED,
      (text, categories) => {
        setIsFeedbackSubmitted(true);
        setIsFeedbackOpen(false);
        updateFeedbackHistory(feedbackRecord(isPositive, text, categories));
      },
      details
    );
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
        class={`${prefix}-aichat--feedback-details-${
          isPositive ? 'positive' : 'negative'
        }`}
        id={`${feedbackPanelID}-feedback-${
          isPositive ? 'positive' : 'negative'
        }`}
        isOpen={isOpen}
        isReadonly={isFeedbackSubmitted}
        maxLength={max_length}
        onClose={() => onFeedbackClicked(isPositive)}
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
