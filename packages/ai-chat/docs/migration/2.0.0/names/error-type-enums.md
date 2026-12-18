---
title: The error enums swap names
summary: Rename the service desk's ErrorType to ServiceDeskErrorType first, then OnErrorType to ErrorType, or run the type-rename codemod once to do both in that order.
issues: [2938]
items:
  - key: ErrorType
    kind: symbol
    change: renamed
    detection: silent
    replacement: [ServiceDeskErrorType]
  - key: OnErrorType
    kind: symbol
    change: renamed
    detection: runtime
    replacement: [ErrorType]
---

### Who is affected

Hosts that compare error types. Two enums change names:

- `OnErrorType`, the type of `errorType` in the data `onError` receives, is now {@link ErrorType}. Its members are unchanged.
- The service desk's numeric `ErrorType`, the type of `type` in a {@link ServiceDeskErrorInfo}, is now {@link ServiceDeskErrorType}. Its members are unchanged.

A TypeScript host gets build errors for both. In JavaScript, `OnErrorType` is no longer exported, so code that imports it fails when the page loads. `ErrorType` still exists with other members, so `ErrorType.CONNECTING` reads `undefined` with no error, and a service desk check that uses it never matches.

### What to do

Rename the service desk's `ErrorType` before you rename `OnErrorType`. In the other order, you can't tell the two apart.

The type-rename codemod reads each name once, from its 1.x spelling, so one run renames both correctly. Run it once, on your 1.x code, before any other 2.0.0 codemod:

```bash
npx @carbon/ai-chat-upgrade migrate type-renames src --write
```

A second run would rename your new `ErrorType` to `ServiceDeskErrorType`.

### Before (1.x)

```ts
import {
  ErrorType,
  OnErrorType,
  type OnErrorData,
  type ServiceDeskErrorInfo,
} from '@carbon/ai-chat';

export function onError(data: OnErrorData) {
  if (data.errorType === OnErrorType.MESSAGE_COMMUNICATION) {
    console.warn(data.message);
  }
}

export function isConnectingError(info: ServiceDeskErrorInfo) {
  return info.type === ErrorType.CONNECTING;
}
```

### After (2.0)

```ts
import {
  ErrorType,
  ServiceDeskErrorType,
  type ChatUIErrorData,
  type ServiceDeskErrorInfo,
} from '@carbon/ai-chat';

export function onError(data: ChatUIErrorData) {
  if (data.errorType === ErrorType.MESSAGE_COMMUNICATION) {
    console.warn(data.message);
  }
}

export function isConnectingError(info: ServiceDeskErrorInfo) {
  return info.type === ServiceDeskErrorType.CONNECTING;
}
```
