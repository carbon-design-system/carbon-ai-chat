---
title: Suggestion and token types no longer use React types
summary: Narrow the unknown values before you use them as React nodes, and pass icon function components rather than class components as avatars.
issues: [2281]
items:
  - key: SuggestionItem.avatar
    kind: symbol
    change: reshaped
    detection: compile
  - key: TriggerSuggestionConfig.renderCustomToken
    kind: symbol
    change: reshaped
    detection: compile
  - key: RenderInLightDomArgs.content
    kind: symbol
    change: reshaped
    detection: compile
---

### Who is affected

TypeScript hosts only. These types no longer import from React, so the chat's input types work without it. Nothing changes at run time, and every value that rendered in 1.x still renders.

- {@link SuggestionItem.avatar} accepts a string, a Carbon icon descriptor, or a function that takes `{ size }`. Icons from `@carbon/icons-react` still fit. A React class component no longer type-checks.
- {@link TriggerSuggestionConfig.renderCustomToken} returns `unknown`, not `HTMLElement | ReactNode`. Your renderer can return the same things. Only code that reads its result breaks.
- {@link RenderInLightDomArgs.content} is `unknown`, not `HTMLElement | ReactNode`. Passing content still works. Only code that reads the field breaks.

### What to do

Pass a function component or a `@carbon/icons-react` icon as an avatar. Where you read a result or a `content` field, narrow it first, for example with React's `isValidElement`.

### Before (1.x)

```tsx
import type { ReactNode } from 'react';
import type { SuggestionItem, TriggerSuggestionConfig } from '@carbon/ai-chat';

function previewChip(config: TriggerSuggestionConfig, item: SuggestionItem) {
  const chip: ReactNode = config.renderCustomToken?.(item);
  return chip;
}
```

### After (2.0)

```tsx
import { isValidElement, type ReactNode } from 'react';
import type { SuggestionItem, TriggerSuggestionConfig } from '@carbon/ai-chat';

function previewChip(config: TriggerSuggestionConfig, item: SuggestionItem) {
  const result = config.renderCustomToken?.(item);
  const chip: ReactNode = isValidElement(result) ? result : null;
  return chip;
}
```
