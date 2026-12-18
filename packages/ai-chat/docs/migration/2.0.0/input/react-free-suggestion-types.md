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
- {@link TriggerSuggestionConfig.renderCustomToken} returns `unknown`, not `HTMLElement | ReactNode`. Your renderer can return the same things. Only code that calls it and reads the result breaks.
- {@link RenderInLightDomArgs.content} is `unknown`, not `HTMLElement | ReactNode`. Passing content still works. Only code that reads the field breaks.

### What to do

Pass a function component or a `@carbon/icons-react` icon as an avatar. Where you read a result or a `content` field, narrow it first: check for an `HTMLElement`, then use React's `isValidElement`.

### Before (1.x)

```tsx
import type { ReactNode } from 'react';
import type { SuggestionItem, TriggerSuggestionConfig } from '@carbon/ai-chat';

function chipPreview(
  config: TriggerSuggestionConfig,
  item: SuggestionItem
): ReactNode {
  const result = config.renderCustomToken?.(item);
  return result instanceof HTMLElement ? result.textContent : result;
}
```

### After (2.0)

```tsx
import { isValidElement, type ReactNode } from 'react';
import type { SuggestionItem, TriggerSuggestionConfig } from '@carbon/ai-chat';

function chipPreview(
  config: TriggerSuggestionConfig,
  item: SuggestionItem
): ReactNode {
  const result = config.renderCustomToken?.(item);
  if (result instanceof HTMLElement) {
    return result.textContent;
  }
  return isValidElement(result) ? result : null;
}
```
