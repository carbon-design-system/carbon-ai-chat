---
title: A failed action is reported and the chat keeps working
summary: Handle an input or header action's thrown error or rejected promise in onError, and tell the user what failed.
issues: [2960]
items:
  - key: input.actions
    kind: config
    change: behavior
    detection: silent
  - key: header.actions
    kind: config
    change: behavior
    detection: silent
---

### Who is affected

Hosts whose {@link InputConfig.actions} or {@link HeaderConfig.actions} callbacks can throw or return a promise that rejects. Nothing warns you.

In 1.x, a throw from an action's `onClick` escaped into the page, and a rejected promise went unhandled. A failed menu item could also leave keyboard focus nowhere.

In 2.0, the chat catches both and calls {@link PublicConfig.onError} once, with {@link OnErrorType.INTEGRATION_ERROR} and `otherData: { error, action }`. `error` is what your callback threw or rejected with, and `action` is a copy of the entry the user activated, so match it by its `id`. Only that action stops:

- The actions stay in place, and the other actions and the menu still work.
- The user can still type and send.
- After a failed input menu item, focus returns to the menu's button, unless your callback moved focus somewhere else.

An `onClick` may now be `async`; its type is `(() => void) | (() => Promise<void>)`, so a callback that returns another value still fits.

### What to do

Nothing, unless you relied on the error reaching your own `window` error or `unhandledrejection` handler. Handle it in `onError` instead. The chat announces nothing when an action fails, so tell the user what failed.
