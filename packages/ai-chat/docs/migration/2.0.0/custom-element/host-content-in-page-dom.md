---
title: Callback content and writeable elements now sit in the chat element's light DOM
summary: Style this content with ordinary page CSS, and stop reaching it through the chat element's shadow root.
issues: [1535]
items:
  - key: CdsAiChatCustomElementAttributes.renderUserDefinedResponse
    kind: symbol
    change: behavior
    detection: silent
  - key: CdsAiChatCustomElementAttributes.renderCustomRequestFooter
    kind: symbol
    change: behavior
    detection: silent
  - key: ChatInstance.writeableElements
    kind: symbol
    change: behavior
    detection: silent
  - key: renderInLightDom
    kind: symbol
    change: behavior
    detection: silent
  - key: BaseSuggestionConfig.renderCustomList
    kind: symbol
    change: behavior
    detection: silent
    aliases:
      - input.autocomplete.renderCustomList
      - input.mention.renderCustomList
      - input.command.renderCustomList
      - input.starters.renderCustomList
---

### Who is affected

Hosts that use the `cds-aichat-custom-element` web component and either style or look up what the chat shows for them. That covers what `renderUserDefinedResponse`, `renderCustomMessageFooter`, and `renderCustomRequestFooter` return, and the instance's writeable elements. The message footer callback is also renamed, in its own entry. In 1.x, the element kept this content inside its shadow root. In 2.0, the content sits in the element's light DOM, which is part of the page, and slots show it in the chat. Input content moves the same way: what you render with `renderInLightDom`, chips from `renderCustomToken`, and a list that `renderCustomList` returns as React content, on any of `input.autocomplete`, `input.mention`, `input.command`, or `input.starters`. A list returned as an element still sits inside the input.

These hosts see no change, because their content was already part of the page:

- React hosts.
- Hosts of `cds-aichat-container`.
- Content you put in a slot yourself.
- Output from markdown renderers and plugins.
- What `renderUserDefinedInputNode` returns for a block node in a sent message. Inline nodes stay inside the chat's message bubble on every host.

### What to do

- Search your code for `shadowRoot` on `cds-aichat-custom-element`, and for stylesheets you add to that shadow root.
- Look up this content through the element itself, not through its shadow root.
- Page CSS now reaches this content. Check that broad rules, such as `p { margin: 0 }`, don't restyle it.
- Remove any styles you added to the element's shadow root to reach this content.
- If your code empties the element or loops over its children, such as `chat.replaceChildren()`, skip the children the chat placed. They now sit there beside yours.

### Before (1.x)

```ts
const chat = document.querySelector('cds-aichat-custom-element');
const widget = chat.shadowRoot.querySelector('.my-widget');
```

### After (2.0)

```ts
const chat = document.querySelector('cds-aichat-custom-element');
const widget = chat.querySelector('.my-widget');
```
