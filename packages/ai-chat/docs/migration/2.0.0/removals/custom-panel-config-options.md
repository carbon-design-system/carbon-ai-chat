---
title: The legacy custom panel options are gone
summary: Open the default panel with the default panel options, and handle close, restart, and back through chat events.
issues: [2825]
items:
  - key: CustomPanelConfigOptions
    kind: symbol
    change: removed
    detection: compile
  - key: CustomPanelConfigOptions.hideCloseButton
    kind: symbol
    change: removed
    detection: silent
  - key: CustomPanelConfigOptions.hidePanelHeader
    kind: symbol
    change: removed
    detection: silent
  - key: CustomPanelConfigOptions.onClickClose
    kind: symbol
    change: removed
    detection: silent
  - key: CustomPanelConfigOptions.onClickRestart
    kind: symbol
    change: removed
    detection: silent
  - key: CustomPanelConfigOptions.onClickBack
    kind: symbol
    change: removed
    detection: silent
  - key: CustomPanelConfigOptions.disableDefaultCloseAction
    kind: symbol
    change: removed
    detection: silent
  - key: CustomPanelOpenOptions
    kind: symbol
    change: reshaped
    detection: compile
---

### Who is affected

Hosts that open the default panel with `CustomPanelConfigOptions`, or pass any of its six old fields. A TypeScript host gets a build error. In JavaScript nothing fails: the chat ignores the old fields, so the panel loses the chat header inside it, and your callbacks stop running.

### What to do

Type the options as {@link DefaultCustomPanelConfigOptions}. `title`, `hideBackButton`, and `disableAnimation` work as before. For the rest:

| 1.x field | In 2.0 |
| --- | --- |
| `hideCloseButton: true` | Delete it. The default panel has no close button of its own. |
| `hideCloseButton: false` | Set {@link DefaultCustomPanelConfigOptions.showChatHeader \| showChatHeader} to keep the chat's own header, with its close button, above the panel. The button follows your header config. |
| `onClickClose`, `disableDefaultCloseAction` | Closing the chat fires {@link BusEventType.VIEW_PRE_CHANGE \| view:pre:change}. Set `cancel` there to keep the chat open, and run your follow-up in {@link BusEventType.VIEW_CHANGE \| view:change}. |
| `onClickRestart` | Listen for {@link BusEventType.PRE_RESTART_CONVERSATION \| pre:restartConversation} or {@link BusEventType.RESTART_CONVERSATION \| restartConversation}. |
| `onClickBack` | The back button closes the panel, which fires {@link BusEventType.CUSTOM_PANEL_CLOSE \| customPanel:close}. That event also fires when your code closes the panel. |
| `hidePanelHeader` | No replacement. The default panel always shows its header. Set `hideBackButton` to drop the back button. |

### Before (1.x)

```ts
const options: CustomPanelConfigOptions = {
  title: 'Order details',
  onClickBack: () => trackPanelClosed(),
};
instance.customPanels.getPanel().open(options);
```

### After (2.0)

```ts
import {
  BusEventType,
  type DefaultCustomPanelConfigOptions,
} from '@carbon/ai-chat';

const options: DefaultCustomPanelConfigOptions = { title: 'Order details' };
instance.on({
  type: BusEventType.CUSTOM_PANEL_CLOSE,
  handler: () => trackPanelClosed(), // also runs when your code closes the panel
});
instance.customPanels?.getPanel().open(options);
```
