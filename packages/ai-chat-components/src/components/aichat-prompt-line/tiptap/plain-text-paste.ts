/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Tiptap plain-text-paste extension. Intercepts paste/drop events, extracts
 * plain text, and inserts it literally, as {@link textToDoc} reads text. Also
 * exports the helpers every other string write in the prompt line uses, so a
 * string never parses as HTML. Only requires `paragraph` and `text` nodes.
 */

import { Extension } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import type { Schema } from '@tiptap/pm/model';
import { Plugin, TextSelection, type Transaction } from '@tiptap/pm/state';

import { textToDoc } from './json-utils.js';

/**
 * Build `text` as an open slice of paragraphs, read as {@link textToDoc} reads
 * it. Open at both ends, so its first and last paragraphs merge into the
 * paragraph it lands in. A schema without `hardBreak` starts a paragraph at
 * every newline instead.
 */
export function literalTextSlice(schema: Schema, text: string): Slice {
  const normalized = text.replace(/\r\n?/g, '\n');
  const doc = textToDoc(
    schema.nodes.hardBreak ? normalized : normalized.replace(/\n/g, '\n\n')
  );
  const nodes = (doc.content ?? []).map((node) => schema.nodeFromJSON(node));
  return new Slice(Fragment.from(nodes), 1, 1);
}

/**
 * Replace `range`, or the selection when there's none, with `text` read
 * literally, and put the caret after it.
 */
export function insertLiteralText(
  tr: Transaction,
  text: string,
  range?: { from: number; to: number }
): Transaction {
  const slice = literalTextSlice(tr.doc.type.schema, text);
  if (!range) {
    return tr.replaceSelection(slice);
  }
  tr.replace(range.from, range.to, slice);
  return tr.setSelection(
    TextSelection.near(tr.doc.resolve(tr.mapping.map(range.to)))
  );
}

function createPastePlugin(): Plugin {
  return new Plugin({
    props: {
      handlePaste(view, event, _slice) {
        const text = event.clipboardData?.getData('text/plain');
        if (text == null) {
          return false;
        }

        view.dispatch(insertLiteralText(view.state.tr, text).scrollIntoView());
        return true;
      },

      handleDrop(view, event, _slice, moved) {
        // Allow internal drag-and-drop (moved content within the editor)
        if (moved) {
          return false;
        }

        // Block external drops to prevent rich content
        const text = event.dataTransfer?.getData('text/plain');
        if (!text) {
          return true; // block the drop
        }

        const pos = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        });
        if (!pos) {
          return true;
        }

        const slice = literalTextSlice(view.state.schema, text);
        const tr = view.state.tr.replace(pos.pos, pos.pos, slice);
        view.dispatch(tr.scrollIntoView());
        event.preventDefault();
        return true;
      },
    },
  });
}

export const PlainTextPaste = Extension.create({
  name: 'carbonPlainTextPaste',

  addProseMirrorPlugins() {
    return [createPastePlugin()];
  },
});
