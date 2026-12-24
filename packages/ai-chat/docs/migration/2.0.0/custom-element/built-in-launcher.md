---
title: A closed chat no longer shows a launcher
summary: Render your own launcher, such as cds-aichat-launcher, and open the chat from it with changeView.
issues: [1959]
items:
  - key: cds-aichat-launcher-view
    kind: element
    change: removed
    detection: silent
  - key: launcher
    kind: config
    change: removed
    detection: silent
  - key: launcher.isOn
    kind: config
    change: removed
    detection: silent
  - key: launcher.showUnreadIndicator
    kind: config
    change: removed
    detection: silent
  - key: launcher.desktop
    kind: config
    change: removed
    detection: silent
  - key: launcher.mobile
    kind: config
    change: removed
    detection: silent
  - key: launcher.desktop.avatarUrlOverride
    kind: config
    change: removed
    detection: silent
  - key: launcher.mobile.avatarUrlOverride
    kind: config
    change: removed
    detection: silent
  - key: LauncherConfig
    kind: symbol
    change: removed
    detection: compile
  - key: launcher
    kind: attribute
    element: cds-aichat-container
    change: removed
    detection: silent
  - key: launcher
    kind: attribute
    element: cds-aichat-custom-element
    change: removed
    detection: silent
  - key: PageObjectId.LAUNCHER
    kind: symbol
    change: removed
    detection: runtime
    aliases: [launcher_open_chat]
---

### Who is affected

Every host that let the chat draw its launcher, including hosts that never set `launcher`. Their code still compiles, but a closed chat now shows nothing, so users have no way to open it. A chat that's open by default and never closes isn't affected.

A TypeScript host that sets `launcher` in a config literal, or imports `LauncherConfig`, gets a type error. A `launcher` attribute or property on the element is ignored with no warning. Tests that find the launcher by `PageObjectId.LAUNCHER`, or by its test ID `launcher_open_chat`, find nothing.

### What to do

1. Remove `launcher` from your config.
2. Render a launcher of your own. The `cds-aichat-launcher` component from `@carbon/ai-chat-components` draws the same button; any button works.
3. Import `@carbon/ai-chat/css/chat-launcher-layout.css` to place it where the old launcher sat. `--cds-aichat-launcher-position-bottom` and `--cds-aichat-launcher-position-right` still move it.
4. Open the chat from your launcher's click handler with {@link ChatInstance.changeView}.
5. Hide your launcher while the chat is open. Listen for the view change to know when. When the chat closes, move focus back to your launcher: the built-in launcher took focus back, and neither `cds-aichat-launcher` nor the chat does.

Give the launcher an accessible name: `closedLabel` in React, `closed-label` on the element. To show an unread dot or a custom icon, set `show-unread-indicator` or `launcher-avatar-url` on `cds-aichat-launcher`.

View changes no longer report the launcher-click reasons, because nothing in the chat can be clicked to open it. Point your tests at your own launcher.

[Launcher](../../../Launcher.md) covers the launcher, and [Floating layout](../../../Layout.md#floating-layout) shows a full floating window with its animation.

### Before (1.x)

```tsx
// 1.x: the chat draws its own launcher.
<ChatContainer
  {...config}
  launcher={{ isOn: true, showUnreadIndicator: true }}
/>
```

### After (2.0)

```tsx
import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-launcher-layout.css';

import { Chat, ChatInstance, PublicConfig, ViewType } from '@carbon/ai-chat';
import Launcher from '@carbon/ai-chat-components/es/react/launcher.js';
import React, { useState } from 'react';

const config: PublicConfig = {};

function App() {
  const [instance, setInstance] = useState<ChatInstance | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Chat
        {...config}
        className={open ? 'cds-aichat-float--open' : 'cds-aichat-float--close'}
        onAfterRender={setInstance}
        onViewChange={(event) => setOpen(event.newViewState.mainWindow)}
      />
      {instance && (
        <Launcher
          className={
            open
              ? 'cds-aichat-launcher cds-aichat-launcher--hidden'
              : 'cds-aichat-launcher'
          }
          closedLabel="Open chat"
          onToggle={() => instance.changeView(ViewType.MAIN_WINDOW)}
        />
      )}
    </>
  );
}
```
