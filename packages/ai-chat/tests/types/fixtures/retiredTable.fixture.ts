/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. The table that decides what a
 * shut-down chat's instance does limits each member's rule by its type: only a member that returns
 * a promise can reject, and only a member that returns nothing can log plainly.
 */

import type { RetiredTable } from '../../../src/chat/utils/retiredInstance';

interface Sample {
  load: () => Promise<void>;
  clear: () => void;
  value: number;
}

interface Flagged {
  flag: () => boolean;
}

export const flagFits: RetiredTable<Flagged> = {
  flag: { log: () => false },
};

export const flagLogs: RetiredTable<Flagged> = {
  // @ts-expect-error A member that returns a value logs through { log }, which supplies it.
  flag: 'log',
};

export const fits: RetiredTable<Sample> = {
  load: 'reject',
  clear: 'log',
  value: 'exempt',
};

export const promiseLogs: RetiredTable<Sample> = {
  // @ts-expect-error A member that returns a promise can't log.
  load: 'log',
  clear: 'log',
  value: 'exempt',
};

export const voidRejects: RetiredTable<Sample> = {
  load: 'reject',
  // @ts-expect-error A member that returns nothing can't reject.
  clear: 'reject',
  value: 'exempt',
};

export const propertyRejects: RetiredTable<Sample> = {
  load: 'reject',
  clear: 'log',
  // @ts-expect-error A plain property can't reject.
  value: 'reject',
};
