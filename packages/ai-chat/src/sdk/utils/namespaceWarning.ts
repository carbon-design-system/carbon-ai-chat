/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ServiceManager } from '../services/ServiceManager';
import {
  MAX_NAMESPACE_LENGTH,
  truncateNamespace,
} from '../services/NamespaceService';
import { consoleWarn } from './miscUtils';

/** The long namespaces each chat has already warned about, keyed by the chat's service manager. */
const warnedNamespaces = new WeakMap<object, Set<string>>();

/**
 * Warns, in every build, when a chat takes a namespace longer than
 * {@link MAX_NAMESPACE_LENGTH} characters, and names the shortened one it
 * uses. Each chat warns once per distinct long value, so a host that switches
 * between two long namespaces hears about each one once.
 */
export function warnTruncatedNamespace(
  serviceManager: ServiceManager,
  namespace: string | undefined
): void {
  const shortened = truncateNamespace(namespace);
  if (shortened === namespace) {
    return;
  }
  let warned = warnedNamespaces.get(serviceManager);
  if (!warned) {
    warned = new Set();
    warnedNamespaces.set(serviceManager, warned);
  }
  if (warned.has(namespace)) {
    return;
  }
  warned.add(namespace);
  consoleWarn(
    `The namespace "${namespace}" is longer than ${MAX_NAMESPACE_LENGTH} characters, so the chat shortened it to "${shortened}". Use a namespace of ${MAX_NAMESPACE_LENGTH} characters or fewer.`
  );
}
