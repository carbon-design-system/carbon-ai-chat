---
title: System messages drop the date and agent variants
summary: Send variant divider wherever you sent date or agent.
issues: [3061]
items:
  - key: SystemMessageVariant
    kind: symbol
    change: reshaped
    detection: compile
  - key: SystemMessageItem.variant
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

You send a `system` item whose `variant` is `'date'` or `'agent'`.

### What to do

Send `'divider'` instead. In 1.x, `'date'` and `'agent'` already drew the same divider, so the line looks the same.

If you don't change the value, 2.0 draws the line in the default style, with no divider and no warning. TypeScript code that types the value as `SystemMessageVariant` stops compiling on the old values.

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
