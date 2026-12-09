/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  ChatUIInstance,
  MessageRequest,
  MessageResponseTypes,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

import { sendResponse } from './sendResponse';

function doAudioSoundCloud(
  instance: ChatUIInstance,
  requestID?: MessageRequest['id']
) {
  return sendResponse(instance, {
    id: uuid(),
    request_id: requestID,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: "Here's an audio clip from SoundCloud:",
        },
        {
          response_type: MessageResponseTypes.AUDIO,
          title: 'An audio clip from SoundCloud',
          description: 'This description and the title above are optional.',
          source: 'https://soundcloud.com/kelab-gklm/baby-shark-do-do-do',
          alt_text: 'Baby Shark audio clip from SoundCloud',
        },
      ],
    },
  });
}

function doAudioMp3(
  instance: ChatUIInstance,
  requestID?: MessageRequest['id']
) {
  return sendResponse(instance, {
    id: uuid(),
    request_id: requestID,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: "Here's a native mp3 file with transcript for accessibility:",
        },
        {
          response_type: MessageResponseTypes.AUDIO,
          title: 'Your own mp3 file with transcript',
          description: 'This example includes a transcript for accessibility.',
          source:
            'https://web-chat.assistant.test.watson.cloud.ibm.com/assets/Teapot_Hasselhoff.mp3',
          alt_text: 'Audio recording about teapot and David Hasselhoff',
          file_accessibility: {
            transcript: {
              text: 'My text input is, you know, I am a teapot and then my image input is a picture of David Hasselhoff.',
              language: 'en',
              label: 'English Transcript',
            },
          },
        },
      ],
    },
  });
}

export { doAudioSoundCloud, doAudioMp3 };
