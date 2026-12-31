---
title: The prebuilt chat's instance types take ChatUI names
summary: Rename the prebuilt chat's instance types to the names in the table, or run the type-rename codemod once to rename them for you.
issues: [2938]
items:
  - key: ChatInstance
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIInstance]
  - key: ChatInstanceMessaging
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIInstanceMessaging]
  - key: ChatInstanceInput
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIInstanceInput]
  - key: ChatInstanceServiceDeskActions
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatInstanceServiceDesk]
---

### Who is affected

TypeScript hosts that name the instance the chat hands to `onBeforeRender`, `onAfterRender`, and event handlers. In 1.x that type is `ChatInstance`. In 2.0.0 it's {@link ChatUIInstance}, with the same members.

The name `ChatInstance` stays, for a smaller type. {@link ChatInstance} holds only what the prebuilt chat shares with a conversation with no interface: `messaging`, `serviceDesk`, `state`, `on`, `off`, and `once`. `ChatInstanceMessaging` changes the same way: {@link ChatInstanceMessaging} has no `addMessage` or `addMessageChunk`. Code that keeps an old name fails to compile where it uses a member the smaller type lacks, such as `changeView`. Nothing changes at run time.

`ChatInstanceServiceDeskActions` is now {@link ChatInstanceServiceDesk}, which both kinds of chat use.

### What to do

Run the type-rename codemod once, on your 1.x code, before any other 2.0.0 codemod. It renames every type on this page:

```bash
npx @carbon/ai-chat-upgrade migrate type-renames src --write
```

Run it only once. A second run turns a correct 2.0.0 `ChatInstance` into `ChatUIInstance`. To rename by hand, replace each 1.x name with its 2.0 name from the table.

### Before (1.x)

```ts
import { ViewType, type ChatInstance } from '@carbon/ai-chat';

export async function openAndAsk(instance: ChatInstance, question: string) {
  await instance.changeView(ViewType.MAIN_WINDOW);
  await instance.messaging.send(question);
}
```

### After (2.0)

```ts
import { ViewType, type ChatUIInstance } from '@carbon/ai-chat';

export async function openAndAsk(instance: ChatUIInstance, question: string) {
  await instance.changeView(ViewType.MAIN_WINDOW);
  await instance.messaging.send(question);
}
```
