/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { shutDownEveryChat } from '../../src/sdk/registry';

/** The longest a drain waits for the chats it shuts down. */
const DRAIN_BOUND_MS = 2000;

/** The real timer functions, kept from before any test installs fake ones. */
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;

/**
 * Shuts every chat down and frees every namespace, waiting at most
 * {@link DRAIN_BOUND_MS}, so a boot or shutdown a test holds open can't hang
 * the hook and hide the test's own failure.
 */
async function drain(): Promise<void> {
  let timer: ReturnType<typeof setTimeout>;
  const bound = new Promise<void>((resolve) => {
    timer = realSetTimeout(resolve, DRAIN_BOUND_MS);
  });
  await Promise.race([shutDownEveryChat(), bound]);
  realClearTimeout(timer);
}

/**
 * Every chat keeps its namespace through a grace window after its mount goes
 * away, so a chat one test leaves behind would be adopted by the next test's
 * mount, or collide with it. Drain before and after each test.
 */
export function drainChatsAroundEachTest(): void {
  beforeEach(drain);
  afterEach(drain);
}
