/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Translation between the internal {@link PersistedState} slice and the public
 * {@link PersistableState} contract used by {@link PersistedStateConfig}. This is the single place
 * where the two shapes are mapped, so the emit and restore paths cannot drift apart.
 */

import { PersistableState } from '../../types/config/PersistedStateConfig';
import { PersistedState } from '../../types/state/PersistedState';
import { VERSION } from '../utils/environmentVariables';

/**
 * Converts a host's {@link PersistableState}, whole or partial, into the saved
 * value the store boots from. It keeps only the fields the host gave a value,
 * so each half of the boot can tell a given field from one to fill, and stamps
 * the current `version`. It marks the session as restored
 * (`wasLoadedFromBrowser`), as the sessionStorage load path does.
 */
function fromPersistableState(
  input: Partial<PersistableState>
): Partial<PersistedState> {
  const given: Partial<PersistedState> = {};
  (Object.keys(input) as (keyof PersistableState)[]).forEach((key) => {
    if (input[key] !== undefined) {
      (given as Record<string, unknown>)[key] = input[key];
    }
  });
  return { ...given, version: VERSION, wasLoadedFromBrowser: true };
}

/**
 * Converts the internal {@link PersistedState} slice into the public {@link PersistableState} handed
 * to {@link PersistedStateConfig.onStateChange}, dropping the framework-internal bookkeeping
 * (`version`, `wasLoadedFromBrowser`). Listing every field explicitly makes this a compile-time guard:
 * if {@link PersistedState} gains a field, {@link PersistableState} includes it and this function
 * fails to type-check until the field is handled here.
 */
function toPersistableState(persisted: PersistedState): PersistableState {
  return {
    viewState: persisted.viewState,
    showUnreadIndicator: persisted.showUnreadIndicator,
    launcherIsExpanded: persisted.launcherIsExpanded,
    launcherShouldStartCallToActionCounterIfEnabled:
      persisted.launcherShouldStartCallToActionCounterIfEnabled,
    hasSentNonWelcomeMessage: persisted.hasSentNonWelcomeMessage,
    disclaimersAccepted: persisted.disclaimersAccepted,
    homeScreenState: persisted.homeScreenState,
    humanAgentState: persisted.humanAgentState,
  };
}

export { fromPersistableState, toPersistableState };
