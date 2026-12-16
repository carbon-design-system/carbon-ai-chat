---
title: The input has no raw text updater
summary: Call input.updateContent instead, and convert text with getRawText and textToDoc.
issues: [1531]
items:
  - key: ChatInstanceInput.updateRawValue
    kind: symbol
    change: removed
    detection: runtime
    replacement: [ChatInstanceInput.updateContent]
---

### Who is affected

Hosts that call `instance.input.updateRawValue()`. A TypeScript host gets a build error. In JavaScript, the call throws because the method no longer exists.

### What to do

Call {@link ChatInstanceInput.updateContent} with an updater over the input's document. To keep working with text, read it with {@link getRawText} and write it back with {@link textToDoc}.

- `updateContent` returns a promise. While a custom prompt line has content, it rejects instead of throwing.
- It also accepts rich content, so the 1.x limit to plain paragraphs and unmarked text is gone.
- `getRawText` joins paragraphs and line breaks with one newline each, as the 1.x updater's `previous` did.
- `textToDoc` writes one paragraph per line. While the rich editor is open, 1.x wrote line breaks inside one paragraph instead. Build the document yourself if you need that.

### Before (1.x)

```ts
instance.input.updateRawValue((previous) => `${previous} Please summarize.`);
```

### After (2.0)

```ts
import { getRawText, textToDoc } from '@carbon/ai-chat';

await instance.input.updateContent((previous) =>
  textToDoc(`${getRawText(previous)} Please summarize.`)
);
```
