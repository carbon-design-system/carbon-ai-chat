---
title: State types drop the Public prefix
summary: Rename the state types to the names in the table, or run the type-rename codemod once to rename them for you.
issues: [2938]
items:
  - key: PublicChatState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIState]
  - key: PublicChatHumanAgentState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [HumanAgentState]
  - key: PublicInputState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [InputState]
  - key: PublicHistoryPanelState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [HistoryPanelState]
  - key: PublicCustomPanelsState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [CustomPanelsState]
  - key: PublicDefaultCustomPanelState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [DefaultCustomPanelState]
  - key: PublicWorkspaceCustomPanelState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [WorkspaceCustomPanelState]
---

### Who is affected

TypeScript hosts that name the type of `instance.state.get()` or one of its parts. The whole state is now {@link ChatUIState}, which extends the shared {@link ChatState}. The other state types drop `Public`. Nothing changes at run time.

### What to do

Run the type-rename codemod once, on your 1.x code, before any other 2.0.0 codemod:

```bash
npx @carbon/ai-chat-upgrade migrate type-renames src --write
```

Run it only once. To rename by hand, replace each 1.x name with its 2.0 name from the table.

### Before (1.x)

```ts
import type { ChatInstance, PublicChatState } from '@carbon/ai-chat';

export function isMainWindowOpen(instance: ChatInstance): boolean {
  const state: PublicChatState = instance.state.get();
  return state.viewState.mainWindow;
}
```

### After (2.0)

```ts
import type { ChatUIInstance, ChatUIState } from '@carbon/ai-chat';

export function isMainWindowOpen(instance: ChatUIInstance): boolean {
  const state: ChatUIState = instance.state.get();
  return state.viewState.mainWindow;
}
```
