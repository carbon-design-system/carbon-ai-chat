---
title: The input config is now the prompt-line config
summary: Rename the input config key to promptLine, its isVisible field to isOn, and the InputConfig type to PromptLineConfig.
issues: [2938]
items:
  - key: InputConfig
    kind: symbol
    change: renamed
    detection: compile
    replacement: [PromptLineConfig]
  - key: input
    kind: config
    change: renamed
    detection: silent
    replacement: [promptLine]
  - key: input.isVisible
    kind: config
    change: renamed
    detection: silent
    replacement: [promptLine.isOn]
  - key: input
    kind: attribute
    element: cds-aichat-container
    change: renamed
    detection: silent
    replacement: [prompt-line]
  - key: input
    kind: attribute
    element: cds-aichat-custom-element
    change: renamed
    detection: silent
    replacement: [prompt-line]
---

### Who is affected

Hosts that set any prompt-line option: the `input` config key, the `input` prop on `ChatContainer` or `ChatCustomElement`, or the `input` property or attribute on a web component. The fields inside keep their names, except `isVisible`, which is now `isOn` to match `homescreen.isOn` and `upload.isOn`. The prompt line still shows when `isOn` is unset.

A TypeScript host gets a type error for `InputConfig`, and for an `input` key in a config object literal typed as the chat's config or passed as a React prop. Other hosts get no error: the chat ignores the `input` key, so the prompt line drops your options and shows with its defaults. That includes a TypeScript host that sets the `input` property in a Lit template or builds its config without the chat's type. An `input` attribute on a web component is ignored the same way.

### What to do

1. Rename the `input` key, prop, or property to `promptLine`, and the `input` attribute to `prompt-line`.
2. Inside it, rename `isVisible` to `isOn`.
3. Rename the `InputConfig` type to {@link PromptLineConfig}.

The type-rename codemod does step 3 for you, along with the other type renames on [Renamed APIs](../../../Migration-2.0.0-names.md). Run it once, on your 1.x code: `npx @carbon/ai-chat-upgrade migrate type-renames <paths> --write`. It doesn't do steps 1 and 2.

### Before (1.x)

```ts
import type { InputConfig, PublicConfig } from '@carbon/ai-chat';

const input: InputConfig = { isVisible: false, maxInputCharacters: 4000 };

const config: PublicConfig = { input };
```

```html
<cds-aichat-container input='{"isVisible":false}'></cds-aichat-container>
```

### After (2.0)

```ts
import type { ChatUIConfig, PromptLineConfig } from '@carbon/ai-chat';

const promptLine: PromptLineConfig = { isOn: false, maxInputCharacters: 4000 };

const config: ChatUIConfig = { promptLine };
```

```html
<cds-aichat-container prompt-line='{"isOn":false}'></cds-aichat-container>
```
