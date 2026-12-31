---
title: The float container is deprecated
summary: Mount Chat or cds-aichat and apply the float layout classes yourself, as the floating layout guide shows.
issues: [1535]
items:
  - key: ChatContainer
    kind: symbol
    change: deprecated
    replacement: [Chat]
    detection: silent
  - key: ChatContainerProps
    kind: symbol
    change: deprecated
    replacement: [ChatProps]
    detection: silent
  - key: cds-aichat-container
    kind: element
    change: deprecated
    replacement: [cds-aichat]
    detection: silent
  - key: CdsAiChatContainerAttributes
    kind: symbol
    change: deprecated
    replacement: [CdsAiChatAttributes]
    detection: silent
---

### Who is affected

React hosts that render `ChatContainer`, and web component hosts that put `cds-aichat-container` on the page, to get the built-in floating window. Both are deprecated. They still work, with the same floating window, but no longer fill a phone's screen. Nothing warns at runtime. Your editor strikes through `ChatContainer`, `ChatContainerProps`, and `CdsAiChatContainerAttributes`.

`cds-aichat` still renders `cds-aichat-container` inside its shadow root. Only its use as a page element is deprecated.

### What to do

Mount {@link Chat} in React, or `cds-aichat` in a web component host, and size and place it with your own CSS. To keep a floating window, apply the float layout classes and toggle them as the chat opens and closes. [Floating layout](../../../Layout.md#floating-layout) shows how.

To fill a phone's screen, you have to move off the float container. Its window sits inside its shadow root, so a class such as `cds-aichat-fullscreen` on the container doesn't reach it. On `Chat` or `cds-aichat`, the class works, as [Phone layout](../../../Layout.md#phone-layout) shows.

There is no codemod, because the layout code differs for each page.
