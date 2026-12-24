/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Read by publicTypeNames.test.ts, which checks that its `Omit` check finds each way a type can
 * extend another through `Omit`, and leaves the two clean types alone.
 */

interface Shared {
  kept: string;
  dropped: string;
}
type SharedWithout = Omit<Shared, 'dropped'>;
type SharedWithoutPlus = SharedWithout & { added: string };

export interface Direct extends Omit<Shared, 'dropped'> {
  added: string;
}
export interface ThroughParent extends Direct {
  more: string;
}
export interface ThroughGrandparent extends ThroughParent {
  evenMore: string;
}
export interface ThroughAlias extends SharedWithout {
  added: string;
}
export type AliasOfIntersection = SharedWithoutPlus;

export interface Clean extends Shared {
  added: string;
}
/** Uses `Omit` in a member, which drops nothing from what it extends. */
export interface CleanWithOmitMember extends Clean {
  part: Omit<Shared, 'dropped'>;
}
