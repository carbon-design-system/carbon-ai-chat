---
title: The launcher's call to action is gone
summary: Remove the call-to-action settings, because 2.0 has no replacement for the expanding launcher.
issues: [1532, 1959]
items:
  - key: launcher.desktop.isOn
    kind: config
    change: removed
    detection: silent
  - key: launcher.desktop.title
    kind: config
    change: removed
    detection: silent
  - key: launcher.desktop.timeToExpand
    kind: config
    change: removed
    detection: silent
  - key: launcher.mobile.isOn
    kind: config
    change: removed
    detection: silent
  - key: launcher.mobile.title
    kind: config
    change: removed
    detection: silent
  - key: launcher.mobile.timeToExpand
    kind: config
    change: removed
    detection: silent
  - key: LauncherCallToActionConfig
    kind: symbol
    change: removed
    detection: compile
  - key: PersistedState.launcherIsExpanded
    kind: symbol
    change: removed
    detection: silent
  - key: PersistedState.launcherShouldStartCallToActionCounterIfEnabled
    kind: symbol
    change: removed
    detection: silent
---

### Who is affected

Hosts that turned on the launcher's expanding greeting, and hosts that read `launcherIsExpanded` or `launcherShouldStartCallToActionCounterIfEnabled` from the chat's state or from saved state. A TypeScript host gets a type error where it names them. Other hosts get no signal: the settings do nothing, and the fields read as `undefined`.

### What to do

Delete the `desktop` and `mobile` call-to-action settings. There's no replacement. If you want a greeting next to your launcher, render it yourself.

Stop reading the two state fields. A session saved by 1.x that still has them loads without error, and the chat ignores them.

### Before (1.x)

```ts
// 1.x
const config = {
  launcher: {
    desktop: { isOn: true, title: 'Need help?', timeToExpand: 5000 },
  },
};
```

### After (2.0)

```ts
const config = {};
```
