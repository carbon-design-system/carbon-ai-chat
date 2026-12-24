---
title: Load history saved by a 1.x chat
summary: Return your saved 1.x items as they are; the chat converts them until 3.0, and you can run migrateHistoryFrom1x to rewrite them at rest.
issues: [3298]
items:
  - key: HistoryItem
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that saved 1.x transcripts and load them into 2.0, through {@link PublicConfigMessaging.customLoadHistory | customLoadHistory} or {@link ChatInstanceMessaging.insertHistory | insertHistory}. It applies however you saved them:

- A snapshot of `state.messages`. It holds the chat's own notes, such as "Request cancelled".
- Messages you kept from `send` and `receive` handlers. They hold `ui_state_internal` but not the chat's notes.
- A transcript your backend wrote. Its messages may have no `id`.

### What the chat does

When it loads history, from `customLoadHistory` or `insertHistory`, the chat makes three changes before any handler sees the data:

- A `system` item with `variant: 'agent'` or `variant: 'date'` gets `variant: 'divider'`. 1.x drew all three the same way, so the line looks the same.
- A user message whose {@link MessageInput.display_content} has one paragraph per line gets line breaks inside a paragraph, and a new paragraph at each blank line. 1.x saved each line the user typed in the plain field as a paragraph. 2.0 reads a new paragraph as a blank line, so without this change each line would draw with a gap below it. The chat converts the document only when the message's `text` has a single newline where the paragraphs meet.
- A history message with no `id`, or an empty one, gets a stable ID. The same saved item gets the same ID each time it loads, so inserting the same items twice shows each message once. A live message with no `id` still gets a random one, and a warning in development.

On a message you add live, with `addMessage`, a chunk, `upsertMessage`, or `sendMessageToUser`, it makes only the `variant` change.

It never adds `request_id`, and it keeps fields of your own. The chat's own conversion is planned for removal in 3.0. {@link migrateHistoryFrom1x} runs the same conversion, so you can rewrite stored history before then.

### What passes through

Everything else loads as it is. This is what happens to each 1.x shape that changed in 2.0:

| 1.x shape | What 2.0 does | What to do |
| --- | --- | --- |
| A top-level `date` item | Hands it to your `renderUserDefinedResponse`, with its saved data | Render it yourself, or drop it before you load |
| A `date` item inside a card, carousel, grid, or button panel | Drops it, as 1.x did | Nothing, or move the content into the parent |
| A `pause` item | Skips it in history, as 1.x did. A live message still pauses | Nothing, or drop it before you load |
| `message_options.chain_of_thought` | Keeps it on the message, but doesn't show it | Convert it to `reasoning` if your users need to see it |
| `thread_id` and `parent_thread_id` | Keeps them as fields of your own | Nothing, or drop them |
| `ai_enabled` on a button's `panel` | Ignores it | Nothing, or drop it |
| `display_content` with several paragraphs, when `text` has blank lines between them or was changed after the user typed it. 1.x saved several lines pasted into the rich editor with blank lines in `text` | Keeps it, and draws a gap between the paragraphs | Nothing, or drop `display_content` to show `text` |
| The chat's "Request cancelled" note, a `system` item | Draws it as an ordinary response, in the language it was saved in | Drop it if you don't want it shown |
| The chat's `inline_error` for a failed send | Draws it as an inline error | Drop it if you don't want it shown |
| A reply with no `request_id` | Leaves `request_id` missing | Nothing |

Malformed items, such as `null` or a response with `output: null`, aren't 1.x shapes, and this entry doesn't cover them.

### What you see in development

In a development build, each chat prints each of these warnings once:

- The chat converted messages in a 1.x shape. It names {@link migrateHistoryFrom1x}.
- A lossy shape was in the data: a top-level or nested `date` item, a `pause` item in history, `chain_of_thought`, or a panel's `ai_enabled`.
- A message you added live had no `id`, so the chat gave it a random one.

A production build prints nothing, so don't rely on the warnings to find old data.

### What to do

- Keep returning your saved items as they are. They load in 2.0 with no change from you.
- Set an `id` on every message, in history and in each message you add live. 2.0 fills a missing one and warns, and 3.0 requires it.
- Before 3.0, rewrite stored history with {@link migrateHistoryFrom1x}, on your server or in the browser.
- Decide what to do with each shape in the table above.

### Before (1.x)

```ts
const config = {
  messaging: {
    customLoadHistory: async () => loadTranscript(),
  },
};
```

### After (2.0)

Your `customLoadHistory` stays the same. To rewrite stored history before 3.0, run this on your server:

```ts
import { migrateHistoryFrom1x } from '@carbon/ai-chat/server';

// Runs on your server, once per stored transcript.
async function upgradeTranscript(id: string) {
  const stored: unknown[] = await readTranscript(id);
  const converted = migrateHistoryFrom1x(stored);
  // An item that didn't change comes back as the same object.
  if (converted.some((item, index) => item !== stored[index])) {
    await writeTranscript(id, converted);
  }
}
```
