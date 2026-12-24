---
title: React's Chat renders the chat element with no wrapper
summary: Rename ChatCustomElement to Chat and point CSS that went through the wrapper div at cds-aichat.
issues: [1535]
items:
  - key: ChatCustomElement
    kind: symbol
    change: deprecated
    replacement: [Chat]
    detection: silent
  - key: ChatCustomElementProps
    kind: symbol
    change: deprecated
    replacement: [ChatProps]
    detection: silent
  - key: ChatCustomElementProps.className
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

React hosts that use `ChatCustomElement`. It is now {@link Chat}, and its props are {@link ChatProps}. The old names still work, as deprecated aliases, and your editor strikes them through.

The DOM changed for both names. In 1.x, the component rendered a `div` with your `className` and `id`, and put `cds-aichat-container` inside it. Now it renders `<cds-aichat>` with your `className` and `id`, and no `div`.

These break:

- CSS that goes through the wrapper, such as `.my-chat > cds-aichat-container` or `.my-chat > div`. Nothing matches it now.
- Code that reads the wrapper with `document.querySelector('.my-chat')`. It now gets the `cds-aichat` element.

A selector on the class alone, such as `.my-chat`, still matches, so sizing CSS keeps working.

### What to do

- Rename `ChatCustomElement` to `Chat`, and `ChatCustomElementProps` to `ChatProps`.
- Rewrite CSS that goes through the wrapper to target the element itself.

A codemod can rename the two names. Fix the selectors by hand.

### Before (1.x)

```tsx
import { ChatCustomElement } from '@carbon/ai-chat';

<ChatCustomElement className="my-chat" messaging={messaging} />;
// Renders <div class="my-chat"><cds-aichat-container>.
```

```css
.my-chat > cds-aichat-container {
  border: 1px solid var(--cds-border-subtle);
}
```

### After (2.0)

```tsx
import { Chat } from '@carbon/ai-chat';

<Chat className="my-chat" messaging={messaging} />;
// Renders <cds-aichat class="my-chat">.
```

```css
cds-aichat.my-chat {
  border: 1px solid var(--cds-border-subtle);
}
```
