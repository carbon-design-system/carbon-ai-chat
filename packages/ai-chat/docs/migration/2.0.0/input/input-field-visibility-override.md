---
title: The chat has no method to show or hide the prompt line
summary: Set promptLine.isOn in your config instead, and change it when you need to show or hide the prompt line.
issues: [1531]
items:
  - key: ChatInstance.updateInputFieldVisibility
    kind: symbol
    change: removed
    detection: runtime
    replacement: [PromptLineConfig.isOn]
---

### Who is affected

Hosts that call `instance.updateInputFieldVisibility()`. A TypeScript host gets a build error. In JavaScript, the call throws because the method no longer exists.

### What to do

Set {@link PromptLineConfig.isOn} in the `promptLine` config. To show or hide the prompt line later, pass a new config: the chat applies it on the next render.

- `isOn` defaults to true, as before.
- It also hides a custom prompt line, in assistant and human-agent views. Its content stays.
- Like the 1.x method, `isOn` hides the built-in prompt line only in the assistant view.

### Before (1.x)

```ts
instance.updateInputFieldVisibility(false);
```

### After (2.0)

```tsx
<ChatContainer {...config} promptLine={{ ...config.promptLine, isOn: false }} />
```

```ts
chatElement.promptLine = { ...chatElement.promptLine, isOn: false };
```
