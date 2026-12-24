---
title: When the chat saves state at boot
summary: Expect onStateChange at boot only when the chat's state differs from the initialState you passed.
issues: [2970]
items:
  - key: persistedState.onStateChange
    kind: config
    change: behavior
    detection: silent
---

### Who is affected

Hosts that set {@link PersistedStateConfig.onStateChange} and count on when it runs at boot.

In 1.x, the chat called it at boot when the first view change moved the view off all closed. So a saved launcher or open view came back to you as an echo. A partial value was reported only if the view moved. A remount that kept the chat reported twice: closed, then the view again. A change made in `onBeforeRender` was reported at once.

In 2.0, the chat calls it when its state differs from the last value you have. That's the `initialState` you passed, then the last value it gave you.

| At boot | 1.x | 2.0 |
| --- | --- | --- |
| You pass no `initialState` | One call when the launcher or the window shows | One call, with the whole state |
| You pass part of a value | One call if the view moves; none if it stays all closed | One call, with the whole state |
| You pass a whole saved value, and the chat boots as it says | One call, unless its view is all closed | No call |
| A `view:pre:change` handler cancels the first open, and you passed nothing | No call | One call, with the view all closed |
| A remount gets back the running chat, with the view it had | Two calls | No call, unless the launcher's call to action was still pending |

After boot, the chat still calls you once for each change.

### When the boot call comes

The chat holds every call until the mount's first view change settles: the change is made, a handler cancels it, or it fails. Then it calls you once if the state differs, before `onAfterRender`. A change you make before then, such as a message you add in `onBeforeRender`, is part of that call. A `view:pre:change` handler that never resolves means no call for that mount's changes. A destroy still reports the cleared value.

A mount removed before its first view change settles doesn't make the boot call. The next mount that gets back the chat makes it, once its own first view change settles.

### After destroy

With {@link LifecycleConfig.onUnmount} set to `'destroy'`, the chat clears the session and calls you with the cleared value. In 1.x, its view was all closed, so a boot from it showed neither the launcher nor the window. In 2.0, its view is the one a new chat with your config opens to. With {@link PublicConfig.openChatByDefault} on, the main window opens at the next boot. Without it, the launcher shows.

### Launcher fields

A boot from a saved value never restores an expanded launcher or a pending call to action: when you pass `initialState`, `launcherIsExpanded` and `launcherShouldStartCallToActionCounterIfEnabled` always start false. So a saved value with either set to true doesn't boot as given, and you get one call at that boot.

A remount that gets back the running chat also turns off a pending call to action. If it was still on, as it is after a boot with no `initialState` until the launcher expands or closes, the remount makes one call.

### What to do

Search your code for `onStateChange`:

- If you store each value you get, nothing changes. You get fewer calls.
- If you wait for the boot call to learn what the chat loaded, read `instance.state.get()` in `onAfterRender` instead. A whole saved value that boots as given makes no call.
- If you count calls, or expect two calls when a remount keeps the chat, expect one call at most.
- After destroy, save the cleared value as you would any other. The next boot opens as a new chat would.

See [Session state persistence](../../../StatePersistence.md) for the full rule.
