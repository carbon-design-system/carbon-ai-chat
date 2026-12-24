---
title: The view state no longer has a launcher
summary: Close the chat with a mainWindow value of false, and draw the unread dot on your own launcher.
issues: [1960]
items:
  - key: ViewType.LAUNCHER
    kind: symbol
    change: removed
    detection: runtime
  - key: ViewState.launcher
    kind: symbol
    change: removed
    detection: silent
  - key: ViewChangeReason.LAUNCHER_CLICKED
    kind: symbol
    change: removed
    detection: silent
    aliases: [launcherClicked]
  - key: ChatInstance.updateAssistantUnreadIndicatorVisibility
    kind: symbol
    change: removed
    detection: runtime
  - key: PersistedState.showUnreadIndicator
    kind: symbol
    change: removed
    detection: silent
---

### Who is affected

Hosts that close the chat through its launcher view, read `launcher` from the view state, or turn the unread dot on with `updateAssistantUnreadIndicatorVisibility()`. A TypeScript host gets a type error wherever it names one of these. Without type checks:

- `changeView('launcher')`, and any object with a `launcher` key, logs a console error and leaves the chat as it was. **The chat doesn't close.**
- Calling `updateAssistantUnreadIndicatorVisibility()` throws.
- `viewState.launcher` and `showUnreadIndicator` read as `undefined`, with no signal.

### What to do

1. Close the chat with `changeView({ mainWindow: false })`. Opening it doesn't change.
2. Replace reads of `viewState.launcher` with `viewState.mainWindow`. Show your launcher while it's `false`.
3. Keep the unread state in your own code, and pass it to your launcher. On `cds-aichat-launcher`, set `show-unread-indicator` for the dot and `unread-label` so screen readers hear it too. In 1.x the chat cleared the dot when its window opened, so clear yours in {@link ChatProps.onViewChange | onViewChange}.
4. Delete checks for `ViewChangeReason.LAUNCHER_CLICKED`. A click on your launcher reports {@link ViewChangeReason.CALLED_CHANGE_VIEW}.

A closed chat now always has the view state `{ mainWindow: false }`. In 1.x its `launcher` value depended on how the chat was closed. Because of that:

- State you saved from 1.x through {@link PublicConfig.persistedState} still loads, and the chat opens or stays closed as it was. The chat drops the two old fields.
- A chat that loads closed still fires its view events, but `oldViewState` and `newViewState` are now equal.

The example below removes the launcher while the chat is open. When the chat closes, move focus back to your launcher, as [Launcher](../../../Launcher.md) describes.

### Before (1.x)

```tsx
// 1.x
instance.changeView(ViewType.LAUNCHER);
instance.updateAssistantUnreadIndicatorVisibility(true);
```

### After (2.0)

```tsx
import '@carbon/ai-chat/css/chat-float-layout.css';

import { Chat, ChatInstance, ViewType } from '@carbon/ai-chat';
import Launcher from '@carbon/ai-chat-components/es/react/launcher.js';
import React, { useState } from 'react';

function App() {
  const [instance, setInstance] = useState<ChatInstance | null>(null);
  const [open, setOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);

  return (
    <>
      <button onClick={() => setHasUnread(true)}>Mark as unread</button>
      <button onClick={() => instance?.changeView({ mainWindow: false })}>
        Close chat
      </button>
      <Chat
        className={open ? 'cds-aichat-float--open' : 'cds-aichat-float--close'}
        onAfterRender={setInstance}
        onViewChange={(event) => {
          setOpen(event.newViewState.mainWindow);
          if (event.newViewState.mainWindow) {
            setHasUnread(false);
          }
        }}
      />
      {instance && !open && (
        <Launcher
          closedLabel="Open chat"
          showUnreadIndicator={hasUnread}
          unreadLabel={hasUnread ? 'Unread messages' : undefined}
          onToggle={() => instance.changeView(ViewType.MAIN_WINDOW)}
        />
      )}
    </>
  );
}
```
