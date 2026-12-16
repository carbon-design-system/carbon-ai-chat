/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The
 * built-in launcher's config, saved state, strings, and test ID are gone, so
 * each line below is a type error.
 */

import type {
  CdsAiChatAttributes,
  PersistedState,
  PublicConfig,
} from '../../../src/aiChatEntry.js';
import { PageObjectId } from '../../../src/aiChatEntry.js';

export const withLauncher: PublicConfig = {
  // @ts-expect-error The launcher config is gone.
  launcher: { isOn: true },
};

export const withCallToAction: PublicConfig = {
  // @ts-expect-error So are its call-to-action settings.
  launcher: { desktop: { isOn: true, title: 'Need help?' } },
};

export const withLauncherString: PublicConfig = {
  // @ts-expect-error The launcher's strings are gone from the language pack.
  strings: { launcher_isClosed: 'Open' },
};

export const elementLauncher: Partial<CdsAiChatAttributes> = {
  // @ts-expect-error Neither chat element takes a launcher field.
  launcher: { isOn: true },
};

// @ts-expect-error The call-to-action state is gone from saved state.
export type Expanded = PersistedState['launcherIsExpanded'];

// @ts-expect-error So is the launcher's test ID.
export const launcherId = PageObjectId.LAUNCHER;
