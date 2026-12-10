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
 * `cds-aichat` attribute type and its deprecated name are the same type from
 * every entry, so each assigns to the other.
 */

import type {
  CdsAiChatAttributes,
  CdsAiChatCustomElementAttributes,
} from '../../../src/aiChatEntry.js';
import type {
  CdsAiChatAttributes as ServerCdsAiChatAttributes,
  CdsAiChatCustomElementAttributes as ServerCdsAiChatCustomElementAttributes,
} from '../../../src/serverEntry.js';
import type {
  CdsAiChatAttributes as ElementCdsAiChatAttributes,
  CdsAiChatCustomElementAttributes as AliasCdsAiChatCustomElementAttributes,
} from '../../../src/web-components/cds-aichat-custom-element/index.js';

declare const current: CdsAiChatAttributes;
declare const deprecated: CdsAiChatCustomElementAttributes;

export const toDeprecated: CdsAiChatCustomElementAttributes = current;
export const toCurrent: CdsAiChatAttributes = deprecated;

export const fromServer: ServerCdsAiChatAttributes = deprecated;
export const fromServerDeprecated: ServerCdsAiChatCustomElementAttributes =
  current;

export const fromAliasEntry: ElementCdsAiChatAttributes = deprecated;
export const fromAliasEntryDeprecated: AliasCdsAiChatCustomElementAttributes =
  current;
