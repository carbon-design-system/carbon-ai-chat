---
title: The feedback checkbox field is spelled disclaimer_checkbox
summary: Rename disclaimerCheckbox to disclaimer_checkbox in the feedback options you send.
issues: [3353]
items:
  - key: GenericItemMessageFeedbackOptions.disclaimerCheckbox
    kind: symbol
    change: renamed
    detection: silent
    replacement: [GenericItemMessageFeedbackOptions.disclaimer_checkbox]
---

### Who is affected

Hosts and backends that set `disclaimerCheckbox` in a response item's feedback options. The field now uses snake_case, like the other feedback options, such as `show_text_area`.

A TypeScript host that types the item gets a type error where it sets `disclaimerCheckbox`. A backend that sends JSON gets no error, and the chat shows no checkbox.

### What to do

Rename `disclaimerCheckbox` to `disclaimer_checkbox` in the feedback options you send. In 1.x the chat ignored the field. In 2.0 the feedback details popup draws the checkbox, and the user must check it before submitting details. A thumb whose details are turned off still submits at once, with no checkbox.

### Before (1.x)

```ts
const feedback = {
  is_on: true,
  id: 'answer-1',
  disclaimerCheckbox: 'I agree to share this feedback.',
};
```

### After (2.0)

```ts
import type { GenericItemMessageFeedbackOptions } from '@carbon/ai-chat';

const feedback: GenericItemMessageFeedbackOptions = {
  is_on: true,
  id: 'answer-1',
  disclaimer_checkbox: 'I agree to share this feedback.',
};
```
