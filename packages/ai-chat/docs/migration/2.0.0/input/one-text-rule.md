---
title: Input text reads paragraphs as two newlines
summary: Expect two newlines between paragraphs and one for a line break in both editors and both helpers, and match a chosen token by its value.
issues: [2911]
items:
  - key: getRawText
    kind: symbol
    change: behavior
    detection: silent
  - key: textToDoc
    kind: symbol
    change: behavior
    detection: silent
  - key: PublicInputState.rawValue
    kind: symbol
    change: behavior
    detection: silent
  - key: PublicInputState.content
    kind: symbol
    change: behavior
    detection: silent
  - key: SuggestionItem.value
    kind: symbol
    change: behavior
    detection: silent
  - key: MessageInput.display_content
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that read the input's text or document, build documents from text, or match the text of a chosen mention or command. Nothing warns you.

In 1.x, the plain field, the rich editor, and the helpers each read the same draft differently. In 2.0 they follow one rule:

- A boundary between two paragraphs reads as two newlines, `"\n\n"`.
- A line break reads as one newline, `"\n"`.
- A mention or command reads as its {@link SuggestionItem.value}. An item with no `value` reads as its bare label, with no trigger character. In 1.x the rich editor read a token as its trigger plus its label, such as `/Summarize`.

So {@link getRawText} and {@link textToDoc} undo each other for every string, and {@link PublicInputState.rawValue} always equals `getRawText` of {@link PublicInputState.content}, in either editor.

What changes:

- `getRawText` joins paragraphs with two newlines, not one.
- `textToDoc` starts a paragraph at each `"\n\n"` and turns each other `"\n"` into a line break. In 1.x it started a paragraph at every newline.
- In the plain field, a newline the user types with Shift+Enter is a line break in `content`, not a new paragraph. A draft keeps its text when the rich editor loads.
- The user's message bubble draws {@link MessageInput.display_content} by the same rule: a gap between two paragraphs, and a new line at a line break. In 1.x a text-only document drew each new paragraph on the next line, with no gap. If you build these documents yourself, use `textToDoc`, or put a `hardBreak` between lines.
- Text the chat writes into the input, such as a restored draft, follows the same rule. Markup in that text stays as typed characters; it's never read as HTML.
- A chosen token's text changes. If you compare the sent text or `rawValue` with `===`, a command such as `/Summarize` no longer matches. Match the item's `value` instead, and give each item the `value` you want sent. The space the chat adds after a token is part of the text too; trim the text before you compare it.

### What to do

Split paragraphs on `"\n\n"`, or work with the document through `getRawText` and `textToDoc`. Give every mention and command item a `value`, and compare against that value.

### Before (1.x)

```ts
import type { PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  input: {
    command: {
      trigger: '/',
      items: [{ id: 'summarize', label: 'Summarize' }],
    },
  },
  messaging: {
    customSendMessage: async (request) => {
      if (request.input.text === '/Summarize') {
        // Summarize the conversation.
      }
    },
  },
};
```

### After (2.0)

```ts
import type { PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  input: {
    command: {
      trigger: '/',
      items: [{ id: 'summarize', label: 'Summarize', value: '/summarize' }],
    },
  },
  messaging: {
    customSendMessage: async (request) => {
      if (request.input.text.trim() === '/summarize') {
        // Summarize the conversation.
      }
    },
  },
};
```
