/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// Registered globally, so the chat and the toolbar agree on the key even when
// a page loads two copies of this package. Copying an action keeps it.
const ACTION_TEST_ID = Symbol.for('@carbon/ai-chat-components/action-test-id');

/**
 * Sets the `data-testid` that `cds-aichat-toolbar` renders for one of the
 * chat's own actions, such as its close button. For `@carbon/ai-chat` only, not
 * public API. Don't mark it with the TSDoc internal tag, or even name that tag
 * here: the build would strip the type the chat imports.
 */
export function setActionTestId<T extends object>(
  action: T,
  testId: string
): T {
  return Object.assign(action, { [ACTION_TEST_ID]: testId });
}

/** Reads the test ID that `setActionTestId` set. */
export function getActionTestId(action: object): string | undefined {
  return (action as { [ACTION_TEST_ID]?: string })[ACTION_TEST_ID];
}
