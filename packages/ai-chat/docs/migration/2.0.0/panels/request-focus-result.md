---
title: The focus request resolves to whether focus reached its target
summary: Await requestFocus and read the boolean it resolves to.
issues: [2966]
items:
  - key: ChatInstance.requestFocus
    kind: symbol
    change: reshaped
    detection: silent
---

### Who is affected

Hosts that call {@link ChatInstance.requestFocus} and read its result, and tests that mock it. The call now returns a promise. In JavaScript, `if (instance.requestFocus())` is always true, since a promise is truthy, and nothing warns you. A TypeScript host that assigns the result to `boolean`, or mocks the method as `() => true`, gets a type error.

The answer also changed. It is now true only when focus is on or inside the place the chat picked, once the move settles:

- `shouldTakeFocusIfOpensAutomatically` no longer blocks the call.
- A disabled input resolves to false, since it can't take focus.
- While the workspace covers the chat as a panel, the call focuses its first control. With nothing in it to focus, the call resolves to false.
- On a phone, an open panel takes focus and the call resolves to true. The input still doesn't take focus there, so a call that targets it resolves to false.
- A page focus trap that pulls focus back out resolves to false.
- Focus already inside the target stays where it is, and the call resolves to true.
- Once the chat shuts down, the call resolves to false.

### What to do

Await the call, or use `.then`. Make mocks return `Promise.resolve(true)`.

### Before (1.x)

```ts
if (!instance.requestFocus()) {
  fallbackButton.focus();
}
```

### After (2.0)

```ts
if (!(await instance.requestFocus())) {
  fallbackButton.focus();
}
```
