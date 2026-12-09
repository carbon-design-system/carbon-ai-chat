/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Base enum of data-testid values used in @carbon/ai-chat-components.
 * This enum contains test IDs for low-level components.
 */
export enum PageObjectId {
  /**
   * The `cds-aichat-chat-header` element the `@carbon/ai-chat` chat renders. No element in this package sets it.
   */
  CHAT_HEADER = 'chat_header',

  /**
   * The header title the `@carbon/ai-chat` chat slots into its header. No element in this package sets it.
   */
  HEADER_TITLE = 'header_title',

  /**
   * The header name the `@carbon/ai-chat` chat slots into its header. No element in this package sets it.
   */
  HEADER_NAME = 'header_name',
}
