/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * `carbonChatEnter` — Tiptap extension that binds plain `Enter` to fire
 * `cds-aichat-prompt-send-intent`, matching the chat UX where Enter sends and
 * Shift-Enter inserts a newline. `<cds-aichat-prompt-line>` installs
 * it in its base bundle (both surfaces send on Enter); it stays a standalone
 * extension so hosts composing their own editor can opt in the same way.
 */

import { Extension } from '@tiptap/core';

/**
 * @eventOwner {import('../aichat-prompt-line.js').default}
 */
export function carbonChatEnter(): Extension {
  return Extension.create({
    name: 'carbonChatEnter',
    addKeyboardShortcuts() {
      return {
        Enter: ({ editor }) => {
          // An empty draft takes Enter as a line break, the same "\n" the
          // plain field's native newline gives, not a second paragraph.
          if (editor.isEmpty) {
            return editor.commands.setHardBreak();
          }
          editor.view.dom.dispatchEvent(
            new CustomEvent<null>('cds-aichat-prompt-send-intent', {
              bubbles: true,
              composed: true,
            })
          );
          return true;
        },
      };
    },
  });
}
