---
title: A namespace longer than 64 characters is shortened
summary: Keep each namespace to 64 characters or fewer, or the chat cuts it to 64.
issues: [2916]
items:
  - key: namespace
    kind: config
    change: behavior
    detection: runtime
---

### Who is affected

Hosts that set `namespace`, or the `namespace` attribute, to more than 64 characters. 1.x documented a 30-character limit but used the whole value.

In 2.0.0, the chat keeps the first 64 characters and warns in a development build. The warning shows the shortened name. The chat uses the shortened name everywhere, including element ids and the chat region's screen-reader label. Two namespaces that share their first 64 characters become the same namespace.

### What to do

Use a namespace of 64 characters or fewer. Names of 64 or fewer don't change.

### Before (1.x)

```tsx
<ChatContainer
  namespace="customer-support-premium-accounts-north-america-enterprise-tier-01"
  {...config}
/>
```

### After (2.0)

```tsx
<ChatContainer namespace="support-premium-na" {...config} />
```
