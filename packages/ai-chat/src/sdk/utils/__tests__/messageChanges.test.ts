/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  changedMessageIDs,
  recordChangedKeys,
  withChangedKeys,
  type MessageSlices,
} from '../messageChanges.js';
import type { LocalMessageItem } from '../../../types/messaging/LocalMessageItem.js';
import {
  type Message,
  MessageResponseTypes,
} from '../../../types/messaging/Messages.js';

function local(id: string, messageID: string): LocalMessageItem {
  return {
    fullMessageID: messageID,
    item: { response_type: MessageResponseTypes.TEXT, text: id },
    ui_state: { id },
  };
}

function slices(): MessageSlices {
  return {
    messageIDs: ['m1', 'm2'],
    localMessageIDs: ['a', 'b'],
    allMessagesByID: {
      m1: { id: 'm1' } as Message,
      m2: { id: 'm2' } as Message,
    },
    allMessageItemsByID: {
      a: local('a', 'm1'),
      b: local('b', 'm2'),
      nested: local('nested', 'm2'),
    },
  };
}

describe('changedMessageIDs', () => {
  it('reports the message of a local item a write removed', () => {
    const before = slices();
    const items = { ...before.allMessageItemsByID };
    delete items.nested;
    recordChangedKeys(before.allMessageItemsByID, items, ['nested']);
    const after = { ...before, allMessageItemsByID: items };

    expect(changedMessageIDs(before, after)).toEqual(new Set(['m2']));
  });

  it('follows a map the writer built and recorded itself', () => {
    const before = slices();
    const items = { ...before.allMessageItemsByID, a: local('a', 'm1') };
    recordChangedKeys(before.allMessageItemsByID, items, ['a']);
    const after = { ...before, allMessageItemsByID: items };

    expect(changedMessageIDs(before, after)).toEqual(new Set(['m1']));
  });

  it('gives up when a write was not recorded', () => {
    const before = slices();
    const after = {
      ...before,
      allMessageItemsByID: { ...before.allMessageItemsByID },
    };

    expect(changedMessageIDs(before, after)).toBeUndefined();
  });

  it('gives up when the reader is more than 64 writes behind', () => {
    const before = slices();
    let items = before.allMessageItemsByID;
    for (let index = 0; index < 65; index++) {
      items = withChangedKeys(items, { a: local('a', 'm1') });
    }

    expect(
      changedMessageIDs(before, { ...before, allMessageItemsByID: items })
    ).toBeUndefined();
  });
});
