/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

export {
  addUserDefinedResponse,
  getChatHost,
  getChatShadowRoot,
  type ChatInstanceWithStore,
  renderChatAndGetInstance,
  renderChatAndGetInstanceWithStore,
  setupAfterEach,
} from './render.js';
export { type BootedChat, bootChat, shutdownBootedChats } from './boot.js';
export { mockCustomSendMessage } from '../../../sdk/__tests__/helpers/config.js';
export { createBaseTestProps, createBaseConfig } from './config.js';
export {
  type TestChatContextOptions,
  createTestViewState,
  TestChatContext,
} from './context.js';
export {
  appRootReducer,
  makeConfigStore,
  withView,
  applyConfigChange,
} from './store.js';
export { withPublicState } from '../../../sdk/__tests__/helpers/store.js';
export {
  clearBrowserStorage,
  setupBeforeEach,
} from '../../../sdk/__tests__/helpers/setup.js';
export { slotSourceOf } from '../../../sdk/__tests__/helpers/slots.js';
export {
  itemFlagsFor,
  cannotDrawOf,
  itemsWithOptionSelected,
  needsAnnouncementOf,
} from './messageFlags.js';
