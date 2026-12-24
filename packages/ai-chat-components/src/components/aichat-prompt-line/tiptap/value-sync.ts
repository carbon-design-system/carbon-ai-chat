/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Tiptap value-sync extension. Emits `cds-aichat-prompt-change` on every
 * doc-changing transaction with the editor's text, read by `getRawText`
 * (rawValue), and `getJSON()` (Tiptap-native content shape).
 *
 * Origin-awareness lives in `extension.storage.lastTransactionIsHost`, set by
 * the plugin's `appendTransaction` hook before the view-update fires. Host
 * code dispatching transactions via `getEditor()?.view.dispatch(tr)` should
 * tag the transaction with `setHostOriginMeta(tr)` (see `./origin-meta.ts`)
 * if it wants downstream readers (typing-indicator) to recognize it.
 */

import type { InputChangeEventDetail } from '../types.js';
import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';

import { projectRawValue } from './json-utils.js';
import { isHostOrigin } from './origin-meta.js';

export interface ValueSyncStorage {
  /** True iff the most recent doc-changing batch contained any host-origin tr. */
  lastTransactionIsHost: boolean;
}

/**
 * @eventOwner {import('../aichat-prompt-line.js').default}
 */
export const ValueSync = Extension.create<unknown, ValueSyncStorage>({
  name: 'carbonValueSync',

  addStorage() {
    return { lastTransactionIsHost: false };
  },

  addProseMirrorPlugins() {
    const { editor, storage } = this;
    return [
      new Plugin({
        appendTransaction(transactions) {
          storage.lastTransactionIsHost = transactions.some((tr) =>
            isHostOrigin(tr)
          );
          return null;
        },
        view: () => ({
          update(view, prevState) {
            if (view.state.doc === prevState.doc) {
              return;
            }
            view.dom.dispatchEvent(
              new CustomEvent<InputChangeEventDetail>(
                'cds-aichat-prompt-change',
                {
                  detail: {
                    rawValue: projectRawValue(editor),
                    content: editor.getJSON(),
                  },
                  bubbles: true,
                  composed: true,
                }
              )
            );
          },
        }),
      }),
    ];
  },
});
