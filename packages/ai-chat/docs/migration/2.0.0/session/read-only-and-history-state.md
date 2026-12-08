---
title: State and messaging gain required read-only, history, and stop members
summary: Add the new required fields to any object you type as chat state, and a loadHistory function to any messaging object you build.
issues: [2824]
items:
  - key: ChatSDKState
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatState
    kind: symbol
    change: reshaped
    detection: compile
  - key: PublicChatHumanAgentState
    kind: symbol
    change: reshaped
    detection: compile
  - key: ChatSDKInstanceMessaging
    kind: symbol
    change: reshaped
    detection: compile
  - key: ChatInstanceMessaging
    kind: symbol
    change: reshaped
    detection: compile
---

### Who is affected

TypeScript hosts that build their own objects with these types, such as a mock of the chat's state or of `instance.messaging` in a test. The chat fills in every new member itself, so code that only reads state or calls the chat compiles and runs as before.

State gains five required fields:

- {@link ChatSDKState.isReadonly} is `true` while a send is blocked.
- {@link ChatSDKState.isHistoryLoaded} is `true` once history and the welcome message have loaded.
- {@link ChatSDKState.canStop} is `true` while the current reply can be stopped.
- {@link ChatSDKState.isReplyRunning} is `true` while the chat offers to stop the current reply, even when it can't be stopped right now.
- `humanAgent.capabilities` holds the service desk's file upload limits. See {@link PublicChatHumanAgentState}.

Messaging gains {@link ChatSDKInstanceMessaging.loadHistory}, which loads history before the main window first opens.

### What to do

Add the fields to each object you type as {@link PublicChatState}, {@link ChatSDKState}, or {@link PublicChatHumanAgentState}, and a `loadHistory` function to each object you type as {@link ChatInstanceMessaging} or {@link ChatSDKInstanceMessaging}.

### Before (1.x)

```ts
import type { ChatSDKState } from '@carbon/ai-chat';

const mockState: ChatSDKState = {
  messages: [],
  status: 'ready',
  humanAgent: {
    isConnected: false,
    isConnecting: false,
    isSuspended: false,
    responseUserProfiles: {},
  },
  activeResponseId: null,
};
```

### After (2.0)

```ts
import type { ChatSDKState } from '@carbon/ai-chat';

const mockState: ChatSDKState = {
  messages: [],
  status: 'ready',
  isReadonly: false,
  isHistoryLoaded: true,
  canStop: false,
  isReplyRunning: false,
  humanAgent: {
    isConnected: false,
    isConnecting: false,
    isSuspended: false,
    responseUserProfiles: {},
    capabilities: {
      allowFileUploads: false,
      allowMultipleFileUploads: false,
      allowedFileUploadTypes: '',
    },
  },
  activeResponseId: null,
};
```
