---
title: The state change event is gone
summary: Replace state:change handlers with instance.state.select for the fields you use.
issues: [2364]
items:
  - key: BusEventType.STATE_CHANGE
    kind: event
    change: removed
    detection: silent
    aliases: ['state:change']
    replacement:
      - key: ChatInstance.state
        kind: symbol
  - key: BusEventStateChange
    kind: symbol
    change: removed
    detection: compile
---

### Who is affected

Hosts that listen for `BusEventType.STATE_CHANGE`. A TypeScript host gets a build error. In JavaScript, `BusEventType.STATE_CHANGE` is now `undefined`, so `on()` throws that the event has no type. A handler registered with the string `"state:change"` raises no error; it just never runs.

### What to do

Select the values you use with `select()` on {@link ChatInstance.state}. Your listener runs only when the selected value changes, and the call returns a function that stops it. There's no `previousState`: keep the last value yourself if you need it. To watch several fields, select an object and pass `isEqual`, or call `subscribe()` and read `get()`.

### Before (1.x)

```ts
instance.on({
  type: BusEventType.STATE_CHANGE,
  handler: (event) => {
    const { previousState, newState } = event as BusEventStateChange;
    if (previousState.activeResponseId !== newState.activeResponseId) {
      highlight(newState.activeResponseId);
    }
  },
});
```

### After (2.0)

```ts
highlight(instance.state.get().activeResponseId);
const stop = instance.state.select(
  (state) => state.activeResponseId,
  (activeResponseId) => highlight(activeResponseId)
);
// Later, when you no longer need updates:
stop();
```
