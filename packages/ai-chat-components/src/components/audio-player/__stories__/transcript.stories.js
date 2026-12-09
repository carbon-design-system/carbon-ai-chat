/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../index';
import { html } from 'lit';
import isChromatic from 'chromatic/isChromatic';

const WITH_TRANSCRIPT_SOURCE_CHROMATIC_DATA_URI =
  'data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA';

// The transcript is controlled, so each story applies the requested state.
const toggle = (event) => {
  event.currentTarget.expanded = event.detail.expanded;
};

export default {
  component: 'cds-aichat-transcript',
  title: 'Components/Audio player/Transcript',
  args: {
    content:
      'My text input is, you know, I am a teapot and then my image input is a picture of David Hasselhoff.',
    label: 'English Transcript',
    language: 'en',
  },
  argTypes: {
    content: {
      control: 'text',
      table: { category: 'slot' },
      description:
        'Transcript markdown. This Storybook-only control slots a `cds-aichat-markdown` with `sanitize-html` into the default slot.',
    },
    label: {
      control: 'text',
      description: 'Label for the transcript toggle button',
    },
    language: {
      control: 'text',
      description: "Language code for the transcript (e.g., 'en', 'es')",
    },
  },
};

export const Default = {
  render: (args) => {
    const { content, label, language } = args;

    return html`
      <cds-aichat-transcript
        label=${label}
        language=${language}
        @cds-aichat-transcript-toggle=${toggle}>
        <cds-aichat-markdown
          sanitize-html
          .markdown=${content}></cds-aichat-markdown>
      </cds-aichat-transcript>
    `;
  },
};

export const LongTranscript = {
  args: {
    content: `This is a much longer transcript that demonstrates how the component handles extensive content. 

The transcript component is designed to be collapsible, allowing users to expand and view the full content when needed, while keeping the interface clean and uncluttered by default.

**Key Features:**
- Expandable/collapsible interface
- Markdown support for formatting
- Accessibility-focused design
- Clean visual presentation

This makes it ideal for providing detailed transcripts of audio content without overwhelming the user interface. Users can choose to read the transcript when they need it, making the content more accessible to those who prefer or require text-based alternatives to audio.`,
    label: 'Full Transcript',
    language: 'en',
  },
  render: (args) => {
    const { content, label, language } = args;

    return html`
      <cds-aichat-transcript
        label=${label}
        language=${language}
        @cds-aichat-transcript-toggle=${toggle}>
        <cds-aichat-markdown
          sanitize-html
          .markdown=${content}></cds-aichat-markdown>
      </cds-aichat-transcript>
    `;
  },
};

export const WithAudioPlayer = {
  args: {
    audioSource: isChromatic()
      ? WITH_TRANSCRIPT_SOURCE_CHROMATIC_DATA_URI
      : 'https://web-chat.assistant.test.watson.cloud.ibm.com/assets/Teapot_Hasselhoff.mp3',
    audioTitle: 'Your own mp3 file with transcript',
    audioDescription: 'This example includes a transcript for accessibility.',
    content:
      'My text input is, you know, I am a teapot and then my image input is a picture of David Hasselhoff.',
    label: 'English Transcript',
    language: 'en',
  },
  argTypes: {
    audioSource: {
      control: 'text',
      description: 'Audio source URL',
    },
    audioTitle: {
      control: 'text',
      description: 'Audio title',
    },
    audioDescription: {
      control: 'text',
      description: 'Audio description',
    },
  },
  render: (args) => {
    const {
      audioSource,
      audioTitle,
      audioDescription,
      content,
      label,
      language,
    } = args;

    return html`
      <cds-aichat-card>
        <div slot="media">
          <cds-aichat-audio-player
            source=${audioSource}
            aria-label=${audioTitle}
            data-rounded="top">
          </cds-aichat-audio-player>
        </div>
        <div slot="body" style="padding: 1rem;">
          <h4 style="margin: 0 0 0.5rem 0;">${audioTitle}</h4>
          <p style="margin: 0 0 1rem 0; color: var(--cds-text-secondary);">
            ${audioDescription}
          </p>
          <cds-aichat-transcript
            label=${label}
            language=${language}
            @cds-aichat-transcript-toggle=${toggle}>
            <cds-aichat-markdown
              sanitize-html
              .markdown=${content}></cds-aichat-markdown>
          </cds-aichat-transcript>
        </div>
      </cds-aichat-card>
    `;
  },
};

export const MultipleLanguages = {
  render: () => {
    return html`
      <div style="display: flex; flex-direction: column; gap: 1rem;">
        <cds-aichat-transcript
          label="English Transcript"
          language="en"
          @cds-aichat-transcript-toggle=${toggle}>
          <cds-aichat-markdown
            sanitize-html
            markdown="This is an English transcript."></cds-aichat-markdown>
        </cds-aichat-transcript>

        <cds-aichat-transcript
          label="Transcripción en español"
          language="es"
          @cds-aichat-transcript-toggle=${toggle}>
          <cds-aichat-markdown
            sanitize-html
            markdown="Esta es una transcripción en español."></cds-aichat-markdown>
        </cds-aichat-transcript>

        <cds-aichat-transcript
          label="日本語の文字起こし"
          language="ja"
          @cds-aichat-transcript-toggle=${toggle}>
          <cds-aichat-markdown
            sanitize-html
            markdown="これは日本語の文字起こしです。"></cds-aichat-markdown>
        </cds-aichat-transcript>
      </div>
    `;
  },
};
