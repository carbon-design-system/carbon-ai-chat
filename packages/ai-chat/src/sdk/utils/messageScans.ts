/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Finds one message's local items without walking the transcript. The list of local IDs keeps an
 * index of each message's top-level IDs, built once per list, so a write that keeps the list finds
 * its message's items by looking them up. When the index can't answer, these fall back to the
 * full scan they replace.
 */

import type { LocalMessageItem } from '../../types/messaging/LocalMessageItem.js';
import type ObjectMap from '../../types/utilities/ObjectMap.js';
import { localIDsByMessage } from './messageChanges.js';

/** The store slices a scan reads. */
interface ItemSlices {
  allMessageItemsByID: ObjectMap<LocalMessageItem>;
  assistantMessageState: { localMessageIDs: readonly string[] };
}

/** Sees how many items each scan visits. Specs count it; production sets none. */
interface MessageScanObserver {
  onScan(scan: string, itemsVisited: number): void;
}

let observer: MessageScanObserver | undefined;

/**
 * Sets the observer that sees each scan, or clears it with `undefined`. Returns the one it
 * replaced.
 */
function observeMessageScans(
  next: MessageScanObserver | undefined
): MessageScanObserver | undefined {
  const last = observer;
  observer = next;
  return last;
}

/** Reports a scan to the observer, if one is set. */
function reportScan(scan: string, itemsVisited: number): void {
  observer?.onScan(scan, itemsVisited);
}

/**
 * Walks the nested local-item IDs referenced by `localItem` (body, footer, items,
 * gridLocalMessageItemIDs) and adds every reachable local-item ID to `out`.
 */
function collectNestedLocalIDs(
  localItem: LocalMessageItem | undefined,
  byID: ObjectMap<LocalMessageItem>,
  out: Set<string>
) {
  if (!localItem) {
    return;
  }
  const id = localItem.ui_state.id;
  if (out.has(id)) {
    return;
  }
  out.add(id);
  const ui = localItem.ui_state;
  const walk = (childID: string) =>
    collectNestedLocalIDs(byID[childID], byID, out);
  ui.bodyLocalMessageItemIDs?.forEach(walk);
  ui.footerLocalMessageItemIDs?.forEach(walk);
  ui.itemsLocalMessageItemIDs?.forEach(walk);
  ui.gridLocalMessageItemIDs?.forEach((row) =>
    row.forEach((cell) => cell.forEach(walk))
  );
}

/**
 * The listed top-level local IDs of a message, in list order: the IDs in `localMessageIDs` whose
 * item belongs to the message.
 *
 * @param state The slices to read.
 * @param messageID The message's ID.
 * @param scan The name the observer sees this scan under.
 */
function topLevelLocalIDsOf(
  state: ItemSlices,
  messageID: string,
  scan: string
): readonly string[] {
  const { localMessageIDs } = state.assistantMessageState;
  const index = localIDsByMessage(localMessageIDs, state.allMessageItemsByID);
  if (index) {
    const localIDs = index.get(messageID) ?? [];
    reportScan(scan, localIDs.length);
    return localIDs;
  }
  reportScan(scan, localMessageIDs.length);
  return localMessageIDs.filter(
    (localID) => state.allMessageItemsByID[localID]?.fullMessageID === messageID
  );
}

/**
 * The IDs of a message's local items, nested ones included: its listed top-level keys and what
 * they reach. Callers look each one up, so an ID with no stored item is harmless. When the list's
 * index can't answer, every stored item of the message.
 *
 * @param state The slices to read.
 * @param messageID The message's ID.
 * @param scan The name the observer sees this scan under.
 */
function messageLocalItemIDs(
  state: ItemSlices,
  messageID: string,
  scan: string
): ReadonlySet<string> {
  const { localMessageIDs } = state.assistantMessageState;
  const byID = state.allMessageItemsByID;
  const index = localIDsByMessage(localMessageIDs, byID);
  const localIDs = new Set<string>();
  if (index) {
    // A listed item's store key can differ from its `ui_state.id` (a chunk item without a stream
    // ID), so each listed key is added as well as what it reaches.
    (index.get(messageID) ?? []).forEach((localID) => {
      collectNestedLocalIDs(byID[localID], byID, localIDs);
      localIDs.add(localID);
    });
    reportScan(scan, localIDs.size);
    return localIDs;
  }
  const all = Object.entries(byID);
  reportScan(scan, all.length);
  all.forEach(([localID, localItem]) => {
    if (localItem?.fullMessageID === messageID) {
      localIDs.add(localID);
    }
  });
  return localIDs;
}

export {
  collectNestedLocalIDs,
  messageLocalItemIDs,
  observeMessageScans,
  reportScan,
  topLevelLocalIDsOf,
  type ItemSlices,
  type MessageScanObserver,
};
