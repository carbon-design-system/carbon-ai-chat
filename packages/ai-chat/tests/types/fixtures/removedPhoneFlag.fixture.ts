/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The page
 * now applies the phone layout, so no host takes the flag that turned the
 * chat's own phone layout off, and each line below is a type error.
 */

import type {
  CdsAiChatAttributes,
  CdsAiChatContainerAttributes,
  ChatContainerProps,
  ChatCustomElementProps,
  ChatProps,
  PublicConfig,
} from '../../../src/aiChatEntry.js';

export const config: PublicConfig = {
  // @ts-expect-error The config takes no phone flag.
  disableCustomElementMobileEnhancements: true,
};

export const chatProps: Partial<ChatProps> = {
  // @ts-expect-error Neither does Chat.
  disableCustomElementMobileEnhancements: true,
};

export const chatAttributes: Partial<CdsAiChatAttributes> = {
  // @ts-expect-error Nor cds-aichat.
  disableCustomElementMobileEnhancements: true,
};

export const containerProps: Partial<ChatContainerProps> = {
  // @ts-expect-error Nor ChatContainer.
  disableCustomElementMobileEnhancements: true,
};

export const containerAttributes: Partial<CdsAiChatContainerAttributes> = {
  // @ts-expect-error Nor cds-aichat-container.
  disableCustomElementMobileEnhancements: true,
};

export const customElementProps: Partial<ChatCustomElementProps> = {
  // @ts-expect-error Nor the ChatCustomElement alias.
  disableCustomElementMobileEnhancements: true,
};
