/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { manifestEventArgTypes } from '../../../../.storybook-react/manifest-event-arg-types.js';
import React from 'react';
import { Transcript } from '../../../react/transcript';
import { AudioPlayer } from '../../../react/audio-player';
import { Card } from '../../../react/card';
import Markdown from '../../../react/markdown';
import isChromatic from 'chromatic/isChromatic';
import './transcript-react.stories.css';

const WITH_TRANSCRIPT_SOURCE_CHROMATIC_DATA_URI =
  'data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA';

// The transcript is controlled, so each story keeps its own expanded state.
// Its markdown goes in the default slot, sanitized.
function ToggleableTranscript({ content, ...props }) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <Transcript
      {...props}
      expanded={expanded}
      onTranscriptToggle={(e) => setExpanded(e.detail.expanded)}>
      <Markdown sanitizeHTML markdown={content} />
    </Transcript>
  );
}

export default {
  title: 'Components/Audio player/Transcript',
  component: Transcript,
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
        'Transcript markdown. This Storybook-only control passes a sanitized `Markdown` as the child.',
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

    return (
      <ToggleableTranscript
        content={content}
        label={label}
        language={language}
      />
    );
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

    return (
      <ToggleableTranscript
        content={content}
        label={label}
        language={language}
      />
    );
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

    return (
      <Card>
        <div slot="media">
          <AudioPlayer
            source={audioSource}
            ariaLabel={audioTitle}
            data-rounded="top"
          />
        </div>
        <div slot="body" className="audio-player-card-body">
          <h4 className="audio-player-card-title">{audioTitle}</h4>
          <p className="audio-player-card-description">{audioDescription}</p>
          <ToggleableTranscript
            content={content}
            label={label}
            language={language}
          />
        </div>
      </Card>
    );
  },
};

export const MultipleLanguages = {
  render: () => {
    return (
      <div className="transcript-examples-container">
        <ToggleableTranscript
          content="This is an English transcript."
          label="English Transcript"
          language="en"
        />

        <ToggleableTranscript
          content="Esta es una transcripción en español."
          label="Transcripción en español"
          language="es"
        />

        <ToggleableTranscript
          content="これは日本語の文字起こしです。"
          label="日本語の文字起こし"
          language="ja"
        />
      </div>
    );
  },
};

export const WithEventHandling = {
  render: function EventHandlingExample(args) {
    const { content, label, language } = args;
    const [isExpanded, setIsExpanded] = React.useState(false);

    return (
      <>
        <p>
          Transcript is currently:{' '}
          <strong>{isExpanded ? 'Expanded' : 'Collapsed'}</strong>
        </p>
        <Transcript
          label={label}
          language={language}
          expanded={isExpanded}
          onTranscriptToggle={(e) => {
            setIsExpanded(e.detail.expanded);
          }}>
          <Markdown sanitizeHTML markdown={content} />
        </Transcript>
      </>
    );
  },
};

export const TranscriptEvents = {
  tags: ['!dev'],
  parameters: { chromatic: { disable: true } },
  argTypes: { ...manifestEventArgTypes(Transcript) },
};
