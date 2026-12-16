/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Returns the string to set for an attribute value, or `undefined` when the
 * attribute should be absent. `false`, `null`, and `undefined` mean absent,
 * and `true` becomes an empty string, the usual boolean form.
 */
export function toAttributeValue(value: unknown): string | undefined {
  if (value === false || value === null || value === undefined) {
    return undefined;
  }
  return value === true ? '' : String(value);
}

/**
 * Maps attribute values to the strings Carbon's spread directive expects.
 * Spread writes `false` as the string "false", which turns a boolean
 * attribute on, and skips `undefined` without removing the old attribute.
 * Leaving out the keys that {@link toAttributeValue} marks absent lets spread
 * remove the attribute.
 */
export function toSpreadAttributes(
  attributes: Record<string, unknown>
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(attributes)) {
    const attributeValue = toAttributeValue(value);
    if (attributeValue !== undefined) {
      result[name] = attributeValue;
    }
  }
  return result;
}
