/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/* eslint-disable */
import React from 'react';

import Feedback from '../../../react/feedback';
import FeedbackButtons from '../../../react/feedback-buttons';

export default {
  title: 'Components/Feedback/Buttons',
  argTypes: {
    isPositiveSelected: {
      control: 'boolean',
      description: 'Whether the positive button is selected',
    },
    isNegativeSelected: {
      control: 'boolean',
      description: 'Whether the negative button is selected',
    },
    isPositiveDisabled: {
      control: 'boolean',
      description: 'Whether the positive button is disabled',
    },
    isNegativeDisabled: {
      control: 'boolean',
      description: 'Whether the negative button is disabled',
    },
    positiveLabel: {
      control: 'text',
      description: 'Accessibility label for positive button',
    },
    negativeLabel: {
      control: 'text',
      description: 'Accessibility label for negative button',
    },
    groupLabel: {
      control: 'text',
      description: 'Accessible name for the group that holds both buttons',
    },
    // Panel-related properties - hidden by default, shown only in WithDetailsPanel story
    hasPositiveDetails: {
      control: 'boolean',
      description: 'Whether positive button opens a details panel',
      table: { disable: true },
    },
    hasNegativeDetails: {
      control: 'boolean',
      description: 'Whether negative button opens a details panel',
      table: { disable: true },
    },
    isPositiveOpen: {
      control: 'boolean',
      description: 'Whether the positive details panel is open',
      table: { disable: true },
    },
    isNegativeOpen: {
      control: 'boolean',
      description: 'Whether the negative details panel is open',
      table: { disable: true },
    },
  },
};

const renderButtons = (args, options) => {
  const description = options?.description ?? '';
  const clickHandler = options?.onClick;

  return (
    <div style={{ padding: '2rem' }}>
      {description ? (
        <p style={{ marginBottom: '1rem' }}>{description}</p>
      ) : null}
      <FeedbackButtons
        isPositiveSelected={args.isPositiveSelected}
        isNegativeSelected={args.isNegativeSelected}
        isPositiveDisabled={args.isPositiveDisabled}
        isNegativeDisabled={args.isNegativeDisabled}
        hasPositiveDetails={args.hasPositiveDetails}
        hasNegativeDetails={args.hasNegativeDetails}
        isPositiveOpen={args.isPositiveOpen}
        isNegativeOpen={args.isNegativeOpen}
        positiveLabel={args.positiveLabel}
        negativeLabel={args.negativeLabel}
        groupLabel={args.groupLabel}
        onClick={(event) => {
          const { isPositive } = event.detail;
          clickHandler?.(isPositive);
        }}
      />
    </div>
  );
};

const reactPositiveCategories = [
  'Accurate',
  'Helpful',
  'Clear explanation',
  'Comprehensive',
];

const reactNegativeCategories = [
  'Inaccurate',
  'Unhelpful',
  'Inappropriate',
  'Too verbose',
];

const FeedbackButtonsWithDetailsDemo = ({
  hasPositiveDetails,
  hasNegativeDetails,
  positiveLabel,
  negativeLabel,
}) => {
  const panelID = 'feedback-panel-demo';
  const buttonsRef = React.useRef(null);
  // Which thumb gets focus back once its panel closes from inside the panel.
  const [returnFocusTo, setReturnFocusTo] = React.useState(null);

  React.useEffect(() => {
    if (returnFocusTo === null) {
      return;
    }
    buttonsRef.current?.focusButton(returnFocusTo);
    setReturnFocusTo(null);
  }, [returnFocusTo]);
  const [state, setState] = React.useState({
    isPositiveSelected: false,
    isNegativeSelected: false,
    isPositiveOpen: false,
    isNegativeOpen: false,
    isSubmitted: false,
    lastSubmission: null,
  });

  const recordSubmission = React.useCallback(
    (prevState, isPositive, details) => {
      const submission = {
        isPositive,
        text: details?.text || '',
        selectedCategories: details?.selectedCategories || [],
      };

      // eslint-disable-next-line no-console
      console.log(
        `[Feedback Demo] ${isPositive ? 'Positive' : 'Negative'} submission recorded`,
        submission
      );

      return {
        ...prevState,
        isPositiveSelected: isPositive,
        isNegativeSelected: !isPositive,
        isPositiveOpen: false,
        isNegativeOpen: false,
        isSubmitted: true,
        lastSubmission: submission,
      };
    },
    []
  );

  const handleButtonClick = React.useCallback(
    (isPositive) => {
      setState((prev) => {
        if (prev.isSubmitted) {
          return prev;
        }

        const currentlySelected = isPositive
          ? prev.isPositiveSelected
          : prev.isNegativeSelected;
        const toggleToSelected = !currentlySelected;
        const hasDetails = isPositive ? hasPositiveDetails : hasNegativeDetails;
        const openDetails = hasDetails && toggleToSelected;

        if (toggleToSelected && !hasDetails) {
          return recordSubmission(prev, isPositive, {
            text: '',
            selectedCategories: [],
          });
        }

        return {
          ...prev,
          isPositiveSelected: isPositive ? toggleToSelected : false,
          isNegativeSelected: isPositive ? false : toggleToSelected,
          isPositiveOpen: openDetails && isPositive,
          isNegativeOpen: openDetails && !isPositive,
        };
      });
    },
    [hasNegativeDetails, hasPositiveDetails, recordSubmission]
  );

  const handleSubmit = React.useCallback(
    (isPositive, details) => {
      setState((prev) => recordSubmission(prev, isPositive, details));
    },
    [recordSubmission]
  );

  const renderFeedbackPanel = (isPositive) => {
    const label = isPositive ? 'positive' : 'negative';
    const categories = isPositive
      ? reactPositiveCategories
      : reactNegativeCategories;
    const placeholder = 'Add a comment';

    return (
      <Feedback
        key={label}
        className={`cds-aichat--feedback-details-${label}`}
        id={`${panelID}-feedback-${label}`}
        isOpen={isPositive ? state.isPositiveOpen : state.isNegativeOpen}
        isReadonly={state.isSubmitted}
        categories={categories}
        showBody
        showTextArea
        showPrompt
        title="Additional feedback"
        body="Why did you choose this rating?"
        prompt="Add a comment"
        placeholder={placeholder}
        cancelLabel="Close"
        submitLabel="Submit"
        onClose={() => {
          handleButtonClick(isPositive);
          setReturnFocusTo(isPositive);
        }}
        onSubmit={(event) => {
          handleSubmit(isPositive, event.detail);
          setReturnFocusTo(isPositive);
        }}
      />
    );
  };

  return (
    <div style={{ padding: '2rem' }}>
      <p style={{ marginBottom: '1rem' }}>
        {hasPositiveDetails && hasNegativeDetails
          ? 'Both buttons open details panels for collecting more information.'
          : 'Negative feedback opens a details panel for more information.'}
      </p>
      <FeedbackButtons
        ref={buttonsRef}
        isPositiveSelected={state.isPositiveSelected}
        isNegativeSelected={state.isNegativeSelected}
        isPositiveDisabled={state.isNegativeSelected || state.isSubmitted}
        isNegativeDisabled={state.isPositiveSelected || state.isSubmitted}
        hasPositiveDetails={hasPositiveDetails}
        hasNegativeDetails={hasNegativeDetails}
        isPositiveOpen={state.isPositiveOpen}
        isNegativeOpen={state.isNegativeOpen}
        positiveLabel={positiveLabel}
        negativeLabel={negativeLabel}
        onClick={(event) => {
          handleButtonClick(event.detail.isPositive);
        }}
      />
      <div style={{ marginTop: '1rem', maxWidth: '26rem' }}>
        {hasPositiveDetails ? renderFeedbackPanel(true) : null}
        {hasNegativeDetails ? renderFeedbackPanel(false) : null}
      </div>
      {state.lastSubmission ? (
        <p style={{ marginTop: '0.5rem', fontSize: '0.875rem' }}>
          Last submission:{' '}
          <strong>
            {state.lastSubmission.isPositive ? 'Positive' : 'Negative'}
          </strong>
          {state.lastSubmission.text ? ` — ${state.lastSubmission.text}` : null}
        </p>
      ) : null}
    </div>
  );
};

export const Default = {
  args: {
    isPositiveSelected: false,
    isNegativeSelected: false,
    isPositiveDisabled: false,
    isNegativeDisabled: false,
    positiveLabel: 'I like this response',
    negativeLabel: 'I dislike this response',
    groupLabel: 'Response feedback',
  },
  render: (args) =>
    renderButtons(args, {
      description: 'Click the buttons to provide feedback on this message.',
      onClick: (isPositive) => {
        console.log(`${isPositive ? 'Positive' : 'Negative'} button clicked`);
        if (typeof window !== 'undefined') {
          window.alert(
            `${isPositive ? 'Positive' : 'Negative'} feedback recorded!`
          );
        }
      },
    }),
};

export const WithDetailsPanel = {
  args: {
    positiveLabel: 'I like this response',
    negativeLabel: 'I dislike this response',
    hasPositiveDetails: true,
    hasNegativeDetails: true,
  },
  argTypes: {
    // Show panel-related properties in the table but make them read-only
    hasPositiveDetails: {
      control: 'boolean',
      description: 'Whether positive button opens a details panel',
      table: { disable: false },
    },
    hasNegativeDetails: {
      control: 'boolean',
      description: 'Whether negative button opens a details panel',
      table: { disable: false },
    },
  },
  render: (args) => (
    <FeedbackButtonsWithDetailsDemo
      hasPositiveDetails={args.hasPositiveDetails}
      hasNegativeDetails={args.hasNegativeDetails}
      positiveLabel={args.positiveLabel}
      negativeLabel={args.negativeLabel}
    />
  ),
};
