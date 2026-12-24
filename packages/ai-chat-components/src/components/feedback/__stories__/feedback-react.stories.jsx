/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/* eslint-disable */
import { manifestEventArgTypes } from '../../../../.storybook-react/manifest-event-arg-types.js';
import React from 'react';

import Feedback from '../../../react/feedback';
import Markdown from '../../../react/markdown';

const negativeCategories = [
  'Inaccurate',
  'Unhelpful',
  'Inappropriate',
  'Not relevant',
  'Too verbose',
  'Missing information',
];

const positiveCategories = [
  'Accurate',
  'Helpful',
  'Well-formatted',
  'Clear explanation',
  'Comprehensive',
];

export default {
  title: 'Components/Feedback',
  argTypes: {
    isOpen: {
      control: 'boolean',
      description: 'Whether the feedback panel is open',
    },
    isReadonly: {
      control: 'boolean',
      description: 'Whether the feedback is in read-only mode',
    },
    title: {
      control: 'text',
      description: 'Title of the feedback panel',
    },
    body: {
      control: 'text',
      description: 'Body text for the user',
    },
    disclaimer: {
      control: 'text',
      description:
        "Legal disclaimer markdown. This Storybook-only control passes a `Markdown` child with `slot='disclaimer'`.",
      table: { category: 'slot', type: { summary: 'string' } },
    },
    disclaimerCheckbox: {
      control: 'text',
      description: 'Label text to display with disclaimer checkbox',
      table: { type: { summary: 'string' } },
    },
    placeholder: {
      control: 'text',
      description: 'Placeholder for the text area',
    },
    primaryLabel: {
      control: 'text',
      description: 'Label for the primary button',
    },
    showTextArea: {
      control: 'boolean',
      description: 'Show the text area (defaults to false)',
    },
    showBody: {
      control: 'boolean',
      description: 'Show the body text (defaults to false)',
    },

    maxLength: {
      control: 'number',
      description:
        'The maximum number of characters allowed in the feedback text area.',
    },

    ...manifestEventArgTypes(Feedback),
  },
};

const renderFeedback = (args, options) => {
  const description = options?.description;
  const handleSubmit = options?.onSubmit ?? args.onSubmit;
  const handleClose = options?.onClose ?? args.onClose;

  return (
    <div style={{ padding: '1rem', maxWidth: '24rem' }}>
      {description ? (
        <p style={{ marginBottom: '1rem' }}>{description}</p>
      ) : null}
      <Feedback
        isOpen={args.isOpen}
        isReadonly={args.isReadonly}
        title={args.title}
        body={args.body}
        placeholder={args.placeholder}
        primaryLabel={args.primaryLabel}
        showTextArea={args.showTextArea}
        showBody={args.showBody}
        categories={options?.categories}
        disclaimerCheckbox={args.disclaimerCheckbox}
        initialValues={options?.initialValues}
        onSubmit={(event) => {
          const details = event.detail;
          handleSubmit?.(details);
        }}
        onClose={() => {
          handleClose?.();
        }}
        maxLength={args.maxLength}>
        {args.disclaimer ? (
          <Markdown slot="disclaimer" markdown={args.disclaimer} />
        ) : null}
      </Feedback>
    </div>
  );
};

export const Default = {
  args: {
    isOpen: true,
    isReadonly: false,
    title: 'Additional feedback',
    body: 'Why did you choose this rating?',
    placeholder: 'Add a comment',
    primaryLabel: 'Submit',
    showTextArea: true,
    showBody: true,
    onSubmit: undefined,
    onClose: undefined,
    maxLength: 1000,
  },
  render: (args) =>
    renderFeedback(args, {
      onSubmit: (details) => {
        console.log('Feedback submitted:', details);
        if (typeof window !== 'undefined') {
          window.alert(
            `Feedback submitted!\nText: ${details.text || '(empty)'}\nCategories: ${details.selectedCategories?.join(', ') || '(none)'}`
          );
        }
      },
      onClose: () => {
        console.log('Feedback closed');
      },
    }),
};

export const WithCategories = {
  args: {
    isOpen: true,
    isReadonly: false,
    title: 'Additional feedback',
    body: 'Why did you choose this rating?',
    placeholder: 'Add a comment',
    primaryLabel: 'Submit',
    showTextArea: true,
    showBody: true,
    maxLength: 1000,
  },
  render: (args) =>
    renderFeedback(args, {
      description:
        'Provide multiple categories when collecting specific negative feedback.',
      categories: negativeCategories,
      onSubmit: (details) => {
        console.log('Feedback submitted:', details);
        if (typeof window !== 'undefined') {
          window.alert(
            `Feedback submitted!\nText: ${details.text || '(empty)'}\nCategories: ${details.selectedCategories?.join(', ') || '(none)'}`
          );
        }
      },
      onClose: () => {
        console.log('Feedback closed');
      },
    }),
};

export const WithDisclaimer = {
  args: {
    isOpen: true,
    isReadonly: false,
    title: 'Additional feedback',
    body: 'Why did you choose this rating?',
    placeholder: 'Add a comment',
    disclaimer:
      'To better understand your feedback, a dedicated IBM team may review additional information (such as your prompt and the model output) to drive improvement of AI-powered features. Your content will not be used to train or enhance the AI model.',
    disclaimerCheckbox:
      'I agree to IBM collecting information related to my feedback.',
    primaryLabel: 'Submit',
    showTextArea: true,
    showBody: true,
    maxLength: 1000,
  },
  render: (args) =>
    renderFeedback(args, {
      categories: positiveCategories,
      onSubmit: (details) => {
        console.log('Feedback submitted:', details);
        if (typeof window !== 'undefined') {
          window.alert(
            `Feedback submitted!\nText: ${details.text || '(empty)'}\nCategories: ${details.selectedCategories?.join(', ') || '(none)'}`
          );
        }
      },
      onClose: () => {
        console.log('Feedback closed');
      },
    }),
};

export const ReadOnly = {
  args: {
    isOpen: true,
    isReadonly: true,
    title: 'Additional feedback',
    showTextArea: true,
    showBody: false,
    maxLength: 1000,
  },
  render: (args) =>
    renderFeedback(args, {
      categories: negativeCategories,
      initialValues: {
        text: "The response was inaccurate and didn't address my question properly. It also included irrelevant information.",
        selectedCategories: ['Inaccurate', 'Not relevant'],
      },
    }),
};

export const FeedbackEvents = {
  tags: ['!dev'],
  parameters: { chromatic: { disable: true } },
  argTypes: { ...manifestEventArgTypes(Feedback) },
};
