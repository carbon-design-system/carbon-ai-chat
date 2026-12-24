---
title: The chat has no method to disable the prompt line
summary: Set promptLine.isDisabled to stop the prompt line, or isReadonly to freeze the whole chat as 1.x did.
issues: [1531]
items:
  - key: ChatInstance.updateInputIsDisabled
    kind: symbol
    change: removed
    detection: runtime
    replacement: [PromptLineConfig.isDisabled, ChatUIConfig.isReadonly]
---

### Who is affected

Hosts that call `instance.updateInputIsDisabled()`. A TypeScript host gets a build error. In JavaScript, the call throws because the method no longer exists.

### What to do

Pick the config that matches what you need, and change it when you need to. The chat applies a new config on the next render.

| You want to | Set | Also stops |
| --- | --- | --- |
| Stop typing and sending from the prompt line | {@link PromptLineConfig.isDisabled} | Nothing else. `instance.messaging.send` still sends |
| Freeze the chat, as the 1.x method did | {@link ChatUIConfig.isReadonly} | Buttons and cards in messages, and `instance.messaging.send`, which rejects |

The 1.x deprecation warning pointed at `isDisabled`. If you already moved to it, nothing changes in 2.0.

- While the chat is connecting or connected to a human agent, the chat ignores both settings, as in 1.x.
- In 1.x, `updateInputIsDisabled(false)` could turn off a configured `isReadonly`. Set `isReadonly` to false instead. This also turns message buttons back on.

### Before (1.x)

```ts
instance.updateInputIsDisabled(true);
```

### After (2.0)

```tsx
// Stop only the prompt line.
<ChatContainer {...config} promptLine={{ ...config.promptLine, isDisabled: true }} />

// Or freeze the chat, as 1.x did.
<ChatContainer {...config} isReadonly />
```

```ts
// Web component: stop only the prompt line.
chatElement.promptLine = { ...chatElement.promptLine, isDisabled: true };

// Or freeze the chat, as 1.x did.
chatElement.isReadonly = true;
```
