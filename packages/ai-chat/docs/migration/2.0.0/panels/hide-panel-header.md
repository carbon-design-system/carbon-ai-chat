---
title: Hide the default panel's header with the default panel options
summary: Pass hidePanelHeader in the default panel options; Escape now closes a header-free panel.
issues: [3133]
items:
  - key: CustomPanelConfigOptions.hidePanelHeader
    kind: symbol
    change: renamed
    detection: silent
    replacement: [DefaultCustomPanelConfigOptions.hidePanelHeader]
---

### Who is affected

Hosts that open the default panel without a header. TypeScript hosts that type the options as `CustomPanelConfigOptions` get a type error, since 2.0 removes that type. JavaScript hosts get no signal: the panel still opens without a header, but Escape now closes it.

### What to do

Type the options as {@link DefaultCustomPanelConfigOptions} and keep `hidePanelHeader: true`. Set `title` too. It isn't shown, but screen readers announce it as the panel's name.

The panel now closes when a user presses Escape in it. If your content uses Escape for something else, call `preventDefault()` on that `keydown`, and the panel stays open.

### Before (1.x)

```ts
// 1.x only: CustomPanelConfigOptions doesn't exist in 2.0.
const options: CustomPanelConfigOptions = { hidePanelHeader: true };
instance.customPanels.getPanel().open(options);
```

### After (2.0)

```ts
import type { DefaultCustomPanelConfigOptions } from '@carbon/ai-chat';

const options: DefaultCustomPanelConfigOptions = {
  hidePanelHeader: true,
  title: 'Order form',
};
instance.customPanels?.getPanel().open(options);
```
