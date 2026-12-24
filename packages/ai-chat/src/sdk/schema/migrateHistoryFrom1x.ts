/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Every conversion and check for message shapes a 1.x chat saved. Each function returns
 * its input unchanged when there is nothing to convert, never mutates it, and never
 * prints.
 */

import type { HistoryItem } from '../../types/messaging/History';

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === 'object' && value !== null;
}

/** System variants 1.x drew as a divider, which 2.0 no longer accepts. */
const DIVIDER_VARIANTS_1X = new Set<unknown>(['agent', 'date']);

/**
 * Converts one generic item. A 1.x `system` item with `variant: 'agent'` or `'date'`
 * becomes `'divider'`, which 1.x drew it as. Returns the item itself when it has nothing
 * to convert.
 */
function migrateItemFrom1x<T>(item: T): T {
  if (
    isRecord(item) &&
    item.response_type === 'system' &&
    DIVIDER_VARIANTS_1X.has(item.variant)
  ) {
    return { ...item, variant: 'divider' };
  }
  return item;
}

/**
 * Converts the top-level items of a message. Returns the message itself when none of
 * them changed; nested items need nothing.
 */
function migrateMessageFrom1x<T>(message: T): T {
  if (!isRecord(message) || !isRecord(message.output)) {
    return message;
  }
  const { generic } = message.output;
  if (!Array.isArray(generic)) {
    return message;
  }
  const next = generic.map(migrateItemFrom1x);
  if (next.every((item, index) => item === generic[index])) {
    return message;
  }
  return { ...message, output: { ...message.output, generic: next } };
}

/** The nodes a 1.x document held inside a line. */
const LINE_NODES_1X = new Set<unknown>([
  'text',
  'hardBreak',
  'mention',
  'command',
]);

/** Whether a node is a paragraph with nothing on it but nodes a line can hold. */
function isLine(node: unknown): node is { content?: AnyRecord[] } {
  if (!isRecord(node) || node.type !== 'paragraph') {
    return false;
  }
  const { type: _type, content = [], ...rest } = node;
  return (
    Object.keys(rest).length === 0 &&
    Array.isArray(content) &&
    content.every((child) => isRecord(child) && LINE_NODES_1X.has(child.type))
  );
}

/** A line node's text, read as both versions' `getRawText` read it. */
function lineNodeText({ type, text, attrs }: AnyRecord): unknown {
  if (type === 'text') {
    return text;
  }
  if (type === 'hardBreak') {
    return '\n';
  }
  return isRecord(attrs) ? attrs.value || attrs.label : '';
}

/** Splits nodes into paragraphs at each blank line, which is two breaks in a row. */
function toParagraphs(nodes: AnyRecord[]): AnyRecord[] {
  const paragraphs: AnyRecord[][] = [[]];
  for (let index = 0; index < nodes.length; index++) {
    if (
      nodes[index].type === 'hardBreak' &&
      nodes[index + 1]?.type === 'hardBreak'
    ) {
      paragraphs.push([]);
      index++;
    } else {
      paragraphs[paragraphs.length - 1].push(nodes[index]);
    }
  }
  return paragraphs.map((content) =>
    content.length ? { type: 'paragraph', content } : { type: 'paragraph' }
  );
}

/**
 * Converts a user message's `display_content` from one paragraph per line, which 1.x's
 * plain field saved, to line breaks inside a paragraph and a new paragraph at each blank
 * line. A 2.0 document can look the same, so it converts only when the message's text has
 * one newline between the paragraphs, not two. The text is compared trimmed, because 1.x
 * trimmed it and not the document. Returns the message itself otherwise.
 */
function migrateDisplayContentFrom1x<T>(message: T): T {
  if (!isRecord(message) || !isRecord(message.input)) {
    return message;
  }
  const { text, display_content: doc } = message.input;
  if (
    typeof text !== 'string' ||
    !isRecord(doc) ||
    doc.type !== 'doc' ||
    !Array.isArray(doc.content) ||
    !doc.content.every(isLine)
  ) {
    return message;
  }
  const lines = doc.content.map(({ content = [] }) => content);
  const texts = lines.map((line) => line.map(lineNodeText).join(''));
  const saved = text.trim();
  if (
    texts.join('\n').trim() !== saved ||
    texts.join('\n\n').trim() === saved
  ) {
    return message;
  }
  const nodes = lines.flatMap((line, index) =>
    index ? [{ type: 'hardBreak' }, ...line] : line
  );
  const content = toParagraphs(nodes);
  return {
    ...message,
    input: { ...message.input, display_content: { ...doc, content } },
  };
}

/** Whether a message needs a history ID: it has none, or an empty one. */
function isMissingID(id: unknown) {
  return id === undefined || id === null || id === '';
}

/** A 53-bit string hash (cyrb53), in base 36. */
function hash53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * An ID that's the same each time the same saved item loads: a hash of its time and
 * content. Content that can't become JSON, such as a cycle, falls back to the position.
 */
function stableHistoryID(message: AnyRecord, time: unknown, index: number) {
  const { id: _id, ...content } = message;
  try {
    return `history-${hash53(JSON.stringify([time, content]))}`;
  } catch {
    return typeof time === 'string'
      ? `history-${time}-${index}`
      : `history-${index}`;
  }
}

/**
 * Runs {@link migrateMessageFrom1x} and {@link migrateDisplayContentFrom1x} on each history
 * item, and gives each one with no `id` a stable one. `converted` is true when any item changed.
 */
function migrateHistoryItemsFrom1x(items: readonly unknown[]): {
  items: HistoryItem[];
  converted: boolean;
} {
  if (!Array.isArray(items)) {
    return { items: [], converted: false };
  }
  // Identical items in one call get a suffix, so they don't merge into one message.
  const seen = new Map<string, number>();
  let converted = false;
  const result = items.map((item, index) => {
    if (!isRecord(item) || !isRecord(item.message)) {
      return item;
    }
    let message = migrateDisplayContentFrom1x(
      migrateMessageFrom1x(item.message)
    );
    if (isMissingID(message.id)) {
      const id = stableHistoryID(message, item.time, index);
      const count = (seen.get(id) ?? 0) + 1;
      seen.set(id, count);
      message = { ...message, id: count > 1 ? `${id}-${count}` : id };
    }
    if (message === item.message) {
      return item;
    }
    converted = true;
    return { ...item, message };
  });
  return { items: result as HistoryItem[], converted };
}

/**
 * Converts history saved by a 1.x chat to 2.0 shapes, the same way the chat does when it
 * loads history. The chat's own conversion is planned for removal in 3.0, so run this on
 * your stored history before then.
 *
 * It makes three changes:
 *
 * - A `system` item with `variant: 'agent'` or `variant: 'date'` gets `variant: 'divider'`,
 *   which is how 1.x drew it.
 * - A user message whose {@link MessageInput.display_content} has one paragraph per line
 *   gets line breaks inside a paragraph, and a new paragraph at each blank line. It
 *   changes only when the message's `text` has a single newline where the paragraphs
 *   meet, so a 2.0 document stays as it is.
 * - A message with no `id`, or an empty one, gets a stable ID: the same saved item gets
 *   the same ID on each call over the same list. 3.0 will require an `id` on every
 *   message.
 *
 * Everything else passes through unchanged, including fields of your own. The migration
 * guide entry "Load history saved by a 1.x chat" lists what happens to each 1.x shape it
 * doesn't change.
 *
 * It returns a new array, the same length and order as `items`. An item it doesn't
 * change comes back as the same object, so `result[i] !== items[i]` tells you which items
 * changed. A changed item is a new object that may share nested objects with the input,
 * so copy it before you mutate it. It never mutates `items`, never throws, and prints
 * nothing. It doesn't check the data: a malformed item, such as `null`, comes back
 * unchanged even though it isn't a {@link HistoryItem}. A value that isn't an array
 * returns an empty array. Running it again on its own result changes nothing.
 *
 * @param items History items as you stored them, such as parsed JSON.
 * @returns The converted history items.
 *
 * @category Messaging
 * @category SDK
 *
 * @example Rewrite stored history on your server
 * ```ts
 * import { migrateHistoryFrom1x } from '@carbon/ai-chat/server';
 *
 * const stored: unknown[] = JSON.parse(savedTranscript);
 * const converted = migrateHistoryFrom1x(stored);
 * if (converted.some((item, index) => item !== stored[index])) {
 *   await saveTranscript(JSON.stringify(converted));
 * }
 * ```
 */
function migrateHistoryFrom1x(items: readonly unknown[]): HistoryItem[] {
  return migrateHistoryItemsFrom1x(items).items;
}

/** A 1.x shape that 2.0 drops, skips, ignores, or hands to custom rendering. */
type Lossy1xShape =
  'date' | 'nested-date' | 'pause' | 'chain-of-thought' | 'panel-ai-enabled';

/**
 * Lists the lossy 1.x shapes in the messages. It walks only the fields the chat builds
 * nested items from, so it never reads a `user_defined` payload or a field of the
 * host's. It reads only, returns on a cycle, and never throws.
 */
function find1xLossyShapes(messages: readonly unknown[]): Set<Lossy1xShape> {
  const found = new Set<Lossy1xShape>();
  const visited = new WeakSet<object>();

  const walkList = (list: unknown, nested: boolean) => {
    if (Array.isArray(list) && !visited.has(list)) {
      visited.add(list);
      list.forEach((item) => walkItem(item, nested));
    }
  };

  const walkItem = (item: unknown, nested: boolean) => {
    if (!isRecord(item) || visited.has(item)) {
      return;
    }
    visited.add(item);
    switch (item.response_type) {
      case 'date':
        found.add(nested ? 'nested-date' : 'date');
        return;
      case 'pause':
        found.add('pause');
        return;
      case 'card':
        walkList(item.body, true);
        walkList(item.footer, true);
        return;
      case 'button':
        if (isRecord(item.panel)) {
          if (item.panel.ai_enabled !== undefined) {
            found.add('panel-ai-enabled');
          }
          walkList(item.panel.body, true);
          walkList(item.panel.footer, true);
        }
        return;
      case 'carousel':
        walkList(item.items, true);
        return;
      case 'grid':
        if (Array.isArray(item.rows)) {
          item.rows.forEach((row: unknown) => {
            if (isRecord(row) && Array.isArray(row.cells)) {
              row.cells.forEach((cell: unknown) => {
                if (isRecord(cell)) {
                  walkList(cell.items, true);
                }
              });
            }
          });
        }
    }
  };

  try {
    messages.forEach((message) => {
      if (!isRecord(message)) {
        return;
      }
      if (
        isRecord(message.message_options) &&
        message.message_options.chain_of_thought !== undefined
      ) {
        found.add('chain-of-thought');
      }
      if (isRecord(message.output)) {
        walkList(message.output.generic, false);
      }
    });
  } catch {
    // Exotic input, such as a getter that throws, ends the walk with what it found.
  }
  return found;
}

export {
  migrateItemFrom1x,
  migrateMessageFrom1x,
  migrateHistoryItemsFrom1x,
  migrateHistoryFrom1x,
  find1xLossyShapes,
};
export type { Lossy1xShape };
