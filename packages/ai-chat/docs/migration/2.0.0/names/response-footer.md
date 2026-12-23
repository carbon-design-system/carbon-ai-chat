---
title: The message footer callback is now the response footer callback
summary: Rename renderCustomMessageFooter to renderCustomResponseFooter, and its three types from CustomMessageFooter to CustomResponseFooter.
issues: [2938]
items:
  - key: ChatContainerProps.renderCustomMessageFooter
    kind: symbol
    change: renamed
    detection: silent
    replacement: [ChatContainerProps.renderCustomResponseFooter]
  - key: CdsAiChatContainerAttributes.renderCustomMessageFooter
    kind: symbol
    change: renamed
    detection: silent
    replacement: [CdsAiChatContainerAttributes.renderCustomResponseFooter]
  - key: CdsAiChatCustomElementAttributes.renderCustomMessageFooter
    kind: symbol
    change: renamed
    detection: silent
    replacement: [CdsAiChatCustomElementAttributes.renderCustomResponseFooter]
  - key: RenderCustomMessageFooter
    kind: symbol
    change: renamed
    detection: compile
    replacement: [RenderCustomResponseFooter]
  - key: RenderCustomMessageFooterState
    kind: symbol
    change: renamed
    detection: compile
    replacement: [RenderCustomResponseFooterState]
  - key: WCRenderCustomMessageFooter
    kind: symbol
    change: renamed
    detection: compile
    replacement: [WCRenderCustomResponseFooter]
---

### Who is affected

Hosts that render their own footer under assistant responses: the `renderCustomMessageFooter` prop on `ChatContainer` or `ChatCustomElement`, or the `renderCustomMessageFooter` property on `cds-aichat-container` or `cds-aichat-custom-element`. The new name matches `renderCustomRequestFooter`, which renders the footer under the user's message. The callback takes the same arguments, runs at the same times, and renders the same way.

A TypeScript host gets a type error for the three types, for the old prop in JSX, and for the old property on an element typed as `cds-aichat-container`. Other hosts get no error: the chat ignores the old name, so responses show no footer. That includes a TypeScript host that sets the property in a Lit template. A host that fills footer slots by hand, with no callback, isn't affected.

### What to do

1. Rename the `renderCustomMessageFooter` prop or property to `renderCustomResponseFooter`.
2. Rename the types: `RenderCustomMessageFooter` to {@link RenderCustomResponseFooter}, `RenderCustomMessageFooterState` to {@link RenderCustomResponseFooterState}, and `WCRenderCustomMessageFooter` to {@link WCRenderCustomResponseFooter}.

The type-rename codemod does step 2 for you, along with the other type renames on [Renamed APIs](../../../Migration-2.0.0-names.md). Run it once, on your 1.x code: `npx @carbon/ai-chat-upgrade migrate type-renames <paths> --write`. It doesn't do step 1.

### Before (1.x)

```tsx
import { ChatContainer, type RenderCustomMessageFooter } from '@carbon/ai-chat';

const renderFooter: RenderCustomMessageFooter = (slotName, message) => (
  <CopyButton message={message} />
);

<ChatContainer renderCustomMessageFooter={renderFooter} />;
```

```ts
import type { RenderCustomMessageFooterState } from '@carbon/ai-chat';

element.renderCustomMessageFooter = (state: RenderCustomMessageFooterState) =>
  createCopyButton(state.messageItem);
```

### After (2.0)

```tsx
import {
  ChatContainer,
  type RenderCustomResponseFooter,
} from '@carbon/ai-chat';

const renderFooter: RenderCustomResponseFooter = (slotName, message) => (
  <CopyButton message={message} />
);

<ChatContainer renderCustomResponseFooter={renderFooter} />;
```

```ts
import type { RenderCustomResponseFooterState } from '@carbon/ai-chat';

element.renderCustomResponseFooter = (state: RenderCustomResponseFooterState) =>
  createCopyButton(state.messageItem);
```
