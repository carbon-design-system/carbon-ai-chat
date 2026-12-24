---
title: State objects you build need the fields the chat always sets
summary: Add the nine fields to any state object you build yourself, such as a test mock.
issues: [2364]
items:
  - key: PublicChatState.error
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatState.pendingUploads
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatState.hasInFlightUploads
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatState.isRestarting
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatState.messageItems
    kind: symbol
    change: reshaped
    detection: compile
  - key: ChatState.error
    kind: symbol
    change: reshaped
    detection: compile
  - key: ChatState.pendingUploads
    kind: symbol
    change: reshaped
    detection: compile
  - key: ChatState.hasInFlightUploads
    kind: symbol
    change: reshaped
    detection: compile
  - key: ChatState.isRestarting
    kind: symbol
    change: reshaped
    detection: compile
  - key: ChatState.messageItems
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatHumanAgentState.isScreenSharing
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatHumanAgentState.isReconnecting
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatHumanAgentState.isTyping
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatHumanAgentState.isUploadingFile
    kind: symbol
    change: reshaped
    detection: compile
---

### Who is affected

TypeScript hosts that build their own state object, such as a mock of `instance.state.get()` in a test. In 1.x the nine fields below were optional, though the chat always set them. In 2.0 they're required on {@link ChatState}, {@link ChatUIState}, and {@link HumanAgentState}, so an object without them is a type error.

Code that only reads state isn't affected, and nothing changes at run time. You no longer need to check these fields for `undefined`.

`humanAgent.availability` stays optional.

### What to do

Add the missing fields to each state object you build, on the root and on `humanAgent`. These values match a chat at rest:

| Field                                | Value at rest |
| ------------------------------------ | ------------- |
| {@link ChatState.error}              | `null`        |
| {@link ChatState.pendingUploads}     | `[]`          |
| {@link ChatState.hasInFlightUploads} | `false`       |
| {@link ChatState.isRestarting}       | `false`       |
| {@link ChatState.messageItems}       | `[]`          |
| `humanAgent.isScreenSharing`         | `false`       |
| `humanAgent.isReconnecting`          | `false`       |
| `humanAgent.isTyping`                | `false`       |
| `humanAgent.isUploadingFile`         | `false`       |

### Before (1.x)

```ts
import type { PublicChatHumanAgentState } from '@carbon/ai-chat';

const humanAgent: PublicChatHumanAgentState = {
  isConnected: false,
  isConnecting: false,
  isSuspended: false,
  responseUserProfiles: {},
};
```

### After (2.0)

```ts
import type { HumanAgentState } from '@carbon/ai-chat';

const humanAgent: HumanAgentState = {
  isConnected: false,
  isConnecting: false,
  isSuspended: false,
  responseUserProfiles: {},
  isScreenSharing: false,
  isReconnecting: false,
  isTyping: false,
  isUploadingFile: false,
};
```
