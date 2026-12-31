---
title: The close panel button event is gone
summary: Listen for the custom panel or workspace close event instead; the removed event never fired.
issues: [1871]
items:
  - key: BusEventType.CLOSE_PANEL_BUTTON_TOGGLED
    kind: event
    change: removed
    detection: silent
    aliases: ['closePanelButton:toggled']
  - key: BusEventClosePanelButtonClicked
    kind: symbol
    change: removed
    detection: compile
---

### Who is affected

Code that listens for `closePanelButton:toggled` or uses its event type. The chat never fired it, so those handlers never ran. A TypeScript host that names it gets a build error. A handler registered with the string gets no signal.

### What to do

Delete the listener. To act when a panel closes, listen for one of these:

| Panel | Event |
| --- | --- |
| The default custom panel | {@link BusEventType.CUSTOM_PANEL_CLOSE \| customPanel:close} |
| The workspace | {@link BusEventType.WORKSPACE_CLOSE \| workspace:close} |

### After (2.0)

```ts
import { BusEventType } from '@carbon/ai-chat';

instance.on({
  type: BusEventType.CUSTOM_PANEL_CLOSE,
  handler: () => console.log('The custom panel closed'),
});
```
