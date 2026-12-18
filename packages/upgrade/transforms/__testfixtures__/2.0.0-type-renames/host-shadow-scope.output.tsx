/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatUIInstance, PageObjectID } from '@carbon/ai-chat';

export function wrap<ChatInstance>(value: ChatInstance): ChatInstance {
  return value;
}

export function lookup(PageObjectId: string) {
  return PageObjectId;
}

export function nested(instance: ChatUIInstance) {
  {
    const PageObjectId = 'local';
    return [instance, PageObjectId];
  }
}

export const settings = {
  PageObjectId: PageObjectID,
  ChatInstance: 'a key, not a reference',
};

export interface Holder {
  ChatInstance: ChatUIInstance;
}

export function destructured({ PageObjectId }: { PageObjectId: string }) {
  const [ChatInstance] = [PageObjectId];
  return ChatInstance;
}

export function block(source: { PageObjectId: string }) {
  if (source) {
    const { PageObjectId } = source;
    return PageObjectId;
  }
  return PageObjectID.MAIN_PANEL;
}
