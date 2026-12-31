---
title: Initial state is partial, and each field you give wins over config
summary: Give only the fields you want to set, and give viewState only when you want it to override openChatByDefault.
issues: [2970]
items:
  - key: persistedState.initialState
    kind: config
    change: reshaped
    detection: silent
  - key: openChatByDefault
    kind: config
    change: behavior
    detection: silent
---

### Who is affected

Hosts that set {@link PersistedStateConfig.initialState}. In 1.x, any value counted as a restored session. {@link PublicConfig.openChatByDefault} never opened the window. A value with no `viewState` showed neither the launcher nor the window.

In 2.0, the chat boots each saved field on its own:

| A field you give | A field you leave out |
| --- | --- |
| The chat uses your value. | Config sets it, if config has a setting for it. Otherwise the chat uses its default. |

Two config settings fill a saved field. `openChatByDefault` fills `viewState`, and `launcher.showUnreadIndicator` fills `showUnreadIndicator`. The second is an exception to the table: when you set it, it wins over the value in `initialState`, as it did in 1.x.

- Leave out `viewState`, and `openChatByDefault` opens the main window. Without it, the launcher shows.
- Give `viewState`, and the chat opens to your view, whatever `openChatByDefault` says.
- Object fields such as `homeScreenState` aren't partial: give each one whole.

The same rule holds for a value you saved and a value you build. A value saved from `onStateChange` always has `viewState`, so it opens as it did in 1.x.

A host that passed a value to keep the window closed, such as `{ disclaimersAccepted }` with `openChatByDefault` on, now gets an open window. Nothing warns about it.

### Why the window opened

The {@link BusEventType.VIEW_PRE_CHANGE} and {@link BusEventType.VIEW_CHANGE} events now carry {@link BusEventViewPreChange.mainWindowOpenReason} when a change opens the main window:

| At load, the main window opens because | `mainWindowOpenReason` |
| --- | --- |
| `initialState.viewState` has it open | {@link MainWindowOpenReason.INITIAL_STATE} |
| A remount got back a chat that had it open | {@link MainWindowOpenReason.SESSION_HISTORY} |
| `openChatByDefault` is on, and no saved `viewState` | {@link MainWindowOpenReason.OPEN_BY_DEFAULT} |

1.x didn't tell you why the window opened. {@link MainWindowOpenReason} is new to the package exports in 2.0.

### A remount that keeps the chat

A mount that gets back a chat that's still running, such as a remount with {@link LifecycleConfig.reuseInstance} on, isn't a boot. It ignores its own `initialState` and `openChatByDefault`. The chat keeps its own state and opens to the view the earlier mount had. To start over, for example when a different user signs in, set `lifecycle.onUnmount` to `'destroy'` or use a new `namespace`.

### What to do

Search your code for `initialState`:

- If you pass a value you saved from `onStateChange`, nothing changes.
- If you build a value, give only the fields you want to set. Add `viewState` when you want the chat to open to that view whatever `openChatByDefault` says.
- If you need to know why the window opened at load, read `mainWindowOpenReason` in a `view:change` handler that you add in `onBeforeRender`.

### Before (1.x)

```ts
import type { PersistableState, PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  openChatByDefault: true,
  persistedState: {
    // Any value blocked openChatByDefault, so the window stayed closed.
    initialState: {
      disclaimersAccepted: { [window.location.hostname]: true },
    } as PersistableState,
  },
};
```

### After (2.0)

```ts
import type { PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  openChatByDefault: true,
  persistedState: {
    initialState: {
      disclaimersAccepted: { [window.location.hostname]: true },
      // Leave this out to let openChatByDefault open the window.
      viewState: { launcher: true, mainWindow: false },
    },
  },
};
```
