/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { VERSION } from '../../sdk/utils/environmentVariables';
import { PersistedState } from '../../types/state/AppState';
import { IS_SESSION_STORAGE } from '../../sdk/utils/browserUtils';
import {
  getSuffix,
  truncateNamespace,
} from '../../sdk/services/NamespaceService';

/**
 * Reads and validates the Carbon AI Chat session from sessionStorage.
 * Returns null if no session exists, if the data is corrupt, or if the
 * session was written by a different version of the library (version mismatch).
 *
 * Pass the same namespace value as {@link PublicConfig.namespace} (if any). A namespace longer than 64
 * characters is cut to its first 64, as the chat cuts it.
 *
 * @deprecated Removed in 2.0.0, which no longer saves session state to `sessionStorage`. Set
 * {@link PublicConfig.persistedState}, save the value {@link PersistedStateConfig.onStateChange}
 * gives you, and read your own copy instead.
 *
 * @category Utilities
 *
 * @example
 * const session = readCarbonChatSession();
 * const wasOpen = session?.viewState.mainWindow === true;
 *
 * @example
 * // With a namespace matching PublicConfig.namespace
 * const session = readCarbonChatSession("myapp");
 * const wasOpen = session?.viewState.mainWindow === true;
 *
 * @category Utilities
 */
function readCarbonChatSession(namespace?: string): PersistedState | null {
  try {
    if (!IS_SESSION_STORAGE()) {
      return null;
    }
    const key = `CARBON_CHAT_SESSION${getSuffix(truncateNamespace(namespace))}`;
    const raw = window.sessionStorage.getItem(key);
    if (!raw) {
      return null;
    }
    const session = JSON.parse(raw) as PersistedState;
    if (session?.version !== VERSION) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export { readCarbonChatSession };
