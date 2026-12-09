---
title: Structured data
---

## Overview

A user's message sometimes carries more than text — a form selection, a rating, or an uploaded file. {@link StructuredData | Structured data} is a typed payload that travels with the user's input, so your agent gets that extra context.

Structured data is request-side only: it travels on {@link MessageInput.structured_data | input.structured_data} in the {@link MessageRequest | request} your {@link ChatUIMessagingConfig.customSendMessage | customSendMessage} function receives, and it's never part of a {@link MessageResponse | response}. Two sources fill it, and both merge into one payload:

- **The host sets it** — push fields into the pending input with {@link ChatUIInstanceInput.updateStructuredData | updateStructuredData}.
- **File uploads contribute it** — when {@link ChatUIConfig.upload | upload} is on, each file's {@link ChatUIUploadConfig.onFileUpload | onFileUpload} handler returns a fragment that merges in.

## The shape

A {@link StructuredData | structured data} payload has two parts. `fields` is an array of {@link StructuredField | field} entries, each with an `id`, a `value`, and an optional `label` and {@link StructuredFieldType | type}. `user_defined` is an escape hatch for any data that doesn't fit a field.

```typescript
const data: StructuredData = {
  fields: [
    { id: 'rating', value: 4 },
    { id: 'topics', value: ['billing', 'shipping'] },
  ],
  user_defined: { source_widget: 'checkout-page' },
};
```

Each field's `value` is carried as `unknown` — the chat never inspects it, so put whatever your backend needs there and narrow it yourself in {@link ChatUIMessagingConfig.customSendMessage}.

`type` is optional, and only three values mean anything to the chat: `file` (see [File uploads](#file-uploads) below), and `mention` / `command` (produced by the {@link PromptLineConfig.mention} and {@link PromptLineConfig.command} input nodes). You may set `type` to any other string to tag a field for your own code, but the chat treats it as an opaque pass-through hint.

## Setting structured data from the host

Call {@link ChatUIInstanceInput.updateStructuredData | updateStructuredData} with an updater that receives the current pending data (or `undefined`) and returns the next value — return `undefined` to clear it. Whatever is pending merges into the next message the user sends.

```typescript
// Add a field, preserving anything already pending.
instance.input.updateStructuredData((prev) => ({
  ...prev,
  fields: [...(prev?.fields ?? []), { id: 'rating', value: 4 }],
}));
```

Host data and upload contributions stay separate: uploads merge on top of what you set and never overwrite it, so you never reconcile the two. Read the current merged snapshot from `instance.getState().input.structuredData`.

## Reading it on your server

Inside {@link ChatUIMessagingConfig.customSendMessage | customSendMessage}, read the payload off the request. It clears after each send, so the next message starts clean.

Because `value` is `unknown`, narrow it before you use it:

```typescript
async function customSendMessage(request, requestOptions, instance) {
  const fields = request.input.structured_data?.fields ?? [];

  const rating = fields.find((field) => field.id === 'rating')?.value;
  if (typeof rating === 'number') {
    // ...handle the rating alongside request.input.text
  }

  const files = fields
    .filter((field) => field.type === 'file')
    .map((field) => field.value as FileFieldValue);
}
```

## File uploads

A file upload is one kind of structured data: an uploaded file becomes a `file`-typed {@link StructuredField | field} that you read on the server exactly like any other field.

Enable it with {@link ChatUIConfig.upload | upload}. Set `isOn: true`, provide an `onFileUpload` handler, and optionally constrain attachments with `accept`, `maxFileSizeBytes`, and `maxFiles` (see {@link ChatUIUploadConfig} for the full list):

```typescript
const config: ChatUIConfig = {
  messaging: { customSendMessage },
  upload: {
    isOn: true,
    onFileUpload: handleFileUpload,
    accept: 'image/*,.pdf',
  },
};
```

{@link ChatUIUploadConfig.onFileUpload | onFileUpload} runs once per file, the moment it's selected. It receives the `File` and an `AbortSignal` and returns a `Promise<StructuredData>` — typically you upload to your backend and return a reference to the stored file:

```typescript
async function handleFileUpload(
  file: File,
  abortSignal: AbortSignal
): Promise<StructuredData> {
  const body = new FormData();
  body.append('file', file);

  const res = await fetch('/api/upload', {
    method: 'POST',
    body,
    signal: abortSignal,
  });
  const { id, url } = await res.json();

  const reference: ExternalFileReference = {
    type: 'reference',
    id,
    url,
    name: file.name,
    mime_type: file.type || 'application/octet-stream',
    size: file.size,
  };

  return { fields: [{ id: 'file', type: 'file', value: reference }] };
}
```

Honor the `abortSignal`; it fires when the user removes a pending upload, when the conversation restarts or clears or its session is destroyed, or with reason {@link CancellationReason.CHAT_REMOVED} when the chat is removed from the page. Throw or reject to mark the file errored in the UI. While an upload is in flight, the Send button is disabled — watch this with {@link InputState.hasInFlightUploads | hasInFlightUploads}.

A `file` field's value is a {@link FileFieldValue | file value}, one of two types. A {@link ExternalFileReference | reference} (`type: "reference"`) points to a file you uploaded yourself — the common case shown above. An {@link InlineFile | inline file} (`type: "inline"`) carries the raw `File` through to `customSendMessage` for you to upload there.

### What the chat renders

The user's message bubble shows one chip per `file`-typed {@link StructuredField | field}, in field order, below the message text. A chip is not interactive: it shows the file name, and either a thumbnail or a file-type icon derived from `name` and `mime_type`.

A chip previews an image or video where it can, and falls back to the file-type icon where it cannot:

| Value | Preview |
| --- | --- |
| {@link InlineFile \| Inline file} | Image and video, read from the `File` in the page. |
| {@link ExternalFileReference \| Reference} with a `url` | Image only, with `url` as the source. |
| Either, restored from history | File-type icon. A `File` does not survive the round trip; a `url` does. |

`url` is used as an image source and nothing else — no download link is rendered, and a video is never fetched back from the server. `size` and `label` are ignored entirely. All three remain available to your own code.

A {@link ExternalFileReference | reference} renders from its metadata alone and needs no `File`, which is why it still displays after a conversation is restored.

A `file` field whose value is neither shape is skipped, and the rest of the message still renders.

> **Note**: A raw `File` cannot be serialized into a {@link HistoryItem}, so an inline file restored from history has no name left to show and its chip falls back to a generic label. Return an {@link ExternalFileReference | reference} from {@link ChatUIUploadConfig.onFileUpload | onFileUpload} if you persist conversations. See [Conversation history](./CustomHistory.md).

## Related

- [Message format](./MessageFormat.md) — the request and response shapes, including `input.structured_data`.
- [Conversation history](./CustomHistory.md) — restoring messages, including their attachments.
- [Server communication](./CustomServer.md) — wire the chat to your server.
- File upload examples: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-file-upload) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-file-upload).
