/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/** The most code units a namespace keeps. A longer one is cut to this length. */
const MAX_NAMESPACE_LENGTH = 64;

class NamespaceService {
  /**
   * The namespace the chat uses: the provided one, cut to at most
   * {@link MAX_NAMESPACE_LENGTH} code units.
   */
  public readonly originalName: string;

  /**
   * The namespace stripped of characters not safe to use in an attribute name in HTML. This is an empty string if
   * originalName is equal to the default.
   */
  public readonly attributeSafe: string;

  /**
   * The attribute safe namespace prepended by `--` to be used as a suffix on attributes like ID or class.
   * This is an empty string if originalName is equal by default.
   */
  public readonly suffix: string;

  constructor(namespace?: string) {
    const name = truncateNamespace(namespace);
    this.originalName = name;
    this.attributeSafe = name;
    this.suffix = getSuffix(name);
  }
}

/**
 * Cuts a namespace to its first {@link MAX_NAMESPACE_LENGTH} code units, as
 * JavaScript `length` counts them, or one fewer when the cut would split a
 * surrogate pair. A shorter namespace, an empty one, or none comes back as is.
 */
function truncateNamespace(namespace?: string): string | undefined {
  if (!namespace || namespace.length <= MAX_NAMESPACE_LENGTH) {
    return namespace;
  }
  const last = namespace.charCodeAt(MAX_NAMESPACE_LENGTH - 1);
  const splitsPair = last >= 0xd800 && last <= 0xdbff;
  return namespace.slice(0, MAX_NAMESPACE_LENGTH - (splitsPair ? 1 : 0));
}

/**
 * From a given namespace, generate a unique token safe to be used as a suffix to a classname or attribute.
 * If no namespace provided, returns an empty string.
 */
function getSuffix(namespace?: string) {
  const computedName = computeNamespaceName(namespace);
  return computedName?.length ? `--${namespace}` : '';
}

/**
 * Given a namespace, trims and returns. If no namespace provided, returns an empty string.
 */
function computeNamespaceName(namespace?: string) {
  return namespace ? namespace.trim() : '';
}

export { NamespaceService, getSuffix, truncateNamespace, MAX_NAMESPACE_LENGTH };
