/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. Every line must compile, and every
 * `@ts-expect-error` must fail to, so each case proves a public name and that its old spelling is gone.
 */

import type { GenericItemMessageFeedbackOptions } from '../../../src/serverEntry';
// The SDK handle stays out of the package entries in 1.x, so it comes from its module.
import type { ChatSDKHandle } from '../../../src/sdk/handle';

declare const handle: ChatSDKHandle;

// The config call is named for what it does: it replaces the whole config.
export const replaced: Promise<void> = handle.replaceConfig({});
// @ts-expect-error The old name, which read as a merge, is gone.
handle.updateConfig({});

// The feedback checkbox label is snake_case, like the other feedback options.
export const withCheckbox: GenericItemMessageFeedbackOptions = {
  is_on: true,
  disclaimer_checkbox: 'I agree',
};
export const withOldCheckbox: GenericItemMessageFeedbackOptions = {
  is_on: true,
  // @ts-expect-error The camelCase spelling is gone.
  disclaimerCheckbox: 'I agree',
};
