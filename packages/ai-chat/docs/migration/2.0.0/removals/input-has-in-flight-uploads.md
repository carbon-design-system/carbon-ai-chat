---
title: Upload progress is no longer on the input state
summary: Read hasInFlightUploads from the root of the state instead of state.input.
issues: [2364]
items:
  - key: PublicInputState.hasInFlightUploads
    kind: symbol
    change: removed
    detection: silent
    replacement: [ChatSDKState.hasInFlightUploads]
---

### Who is affected

Hosts that read `state.input.hasInFlightUploads`, for example to disable their own send button. A TypeScript host gets a build error. In JavaScript, the field reads `undefined`, so a check on it never sees an upload.

### What to do

Read {@link ChatSDKState.hasInFlightUploads} from the root of the state. It holds the same value.

### Before (1.x)

```ts
const uploading = instance.state.get().input.hasInFlightUploads;
```

### After (2.0)

```ts
const uploading = instance.state.get().hasInFlightUploads;
```
