/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

interface PanelBodyContentDetail {
  target: HTMLElement;
  text: string;
}

type PanelBodyContentReadyEvent = CustomEvent<PanelBodyContentDetail | null>;

/**
 * True when two reports name the same target and text. A missing report,
 * `null` or `undefined`, equals only another missing one.
 */
function isSamePanelContent(
  a: PanelBodyContentDetail | null | undefined,
  b: PanelBodyContentDetail | null | undefined
): boolean {
  return a?.target === b?.target && a?.text === b?.text;
}

export { isSamePanelContent };
export type { PanelBodyContentDetail, PanelBodyContentReadyEvent };
