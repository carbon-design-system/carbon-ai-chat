---
title: Each error panel update replaces the last one
summary: Pass every field you want on each call to updateCatastrophicErrorPanel.
issues: [2890]
items:
  - key: ChatInstance.updateCatastrophicErrorPanel
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that call {@link ChatInstance.updateCatastrophicErrorPanel} more than once and leave out a field they set before. In 1.x a call kept the title, body, and `hideRetryButton` from earlier calls. Now each call replaces them. A field you leave out uses its default: the title and body from `strings`, and the retry button shown.

### What to do

Pass the title, body, and `hideRetryButton` again on each call that should keep them.

### Before (1.x)

```ts
instance.updateCatastrophicErrorPanel({
  isOpen: true,
  title: 'Service unavailable',
  hideRetryButton: true,
});
// Later, the title and the hidden retry button carry over.
instance.updateCatastrophicErrorPanel({
  isOpen: true,
  bodyText: 'Still trying to reconnect.',
});
```

### After (2.0)

```ts
instance.updateCatastrophicErrorPanel({
  isOpen: true,
  title: 'Service unavailable',
  hideRetryButton: true,
});
instance.updateCatastrophicErrorPanel({
  isOpen: true,
  title: 'Service unavailable',
  bodyText: 'Still trying to reconnect.',
  hideRetryButton: true,
});
```
