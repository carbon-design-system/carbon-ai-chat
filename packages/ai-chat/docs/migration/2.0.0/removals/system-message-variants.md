---
title: System messages drop the date and agent variants
summary: Send variant divider wherever you sent date or agent.
issues: [3061]
items:
  - key: SystemMessageVariant
    kind: symbol
    change: reshaped
    detection: compile
---

### Who is affected

You send a `system` item whose `variant` is `'date'` or `'agent'`.

### What to do

Send `'divider'` instead. In 1.x, `'date'` and `'agent'` already drew the same divider, so the line looks the same.

TypeScript code that types the value as `SystemMessageVariant` stops compiling on the old values. If you don't change the value, the chat converts it to `'divider'` when it loads or receives the message, and a development build warns. That conversion is planned for removal in 3.0. For saved transcripts, see "Load history saved by a 1.x chat" on the [messages page](../../../Migration-2.0.0-messages.md).

### Before (1.x)

```json
{
  "response_type": "system",
  "title": "Ada joined the chat",
  "variant": "agent"
}
```

### After (2.0)

```json
{
  "response_type": "system",
  "title": "Ada joined the chat",
  "variant": "divider"
}
```
