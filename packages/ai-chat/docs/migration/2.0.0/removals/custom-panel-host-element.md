---
title: Custom panels no longer have a hostElement
summary: Render panel content into the panel's writeable element; hostElement was always undefined.
issues: [2825]
items:
  - key: CustomPanelInstance.hostElement
    kind: symbol
    change: removed
    detection: silent
---

### Who is affected

Code that reads `hostElement` from a custom panel. It was always `undefined`, so nothing rendered through it. A TypeScript host gets a build error. In JavaScript the read still returns `undefined`.

### What to do

Render into the panel's writeable element: {@link WriteableElementName.CUSTOM_PANEL_ELEMENT} for the default panel, {@link WriteableElementName.WORKSPACE_PANEL_ELEMENT} for the workspace, or {@link WriteableElementName.HISTORY_PANEL_ELEMENT} for history.

### After (2.0)

```ts
import { WriteableElementName } from '@carbon/ai-chat';

const element =
  instance.writeableElements[WriteableElementName.CUSTOM_PANEL_ELEMENT];
if (element) {
  element.textContent = 'Order details';
}
```
