---
title: Custom panels
---

## Overview

Open an overlay panel with your own content at any time — for pre-chat forms, post-chat feedback, or multi-step flows.

## Opening a panel

Open a panel from an event, a `user_defined` response, or an action a user takes on your website.

Decide whether the panel acts as a secondary view that users can dismiss quickly, or a primary interface that temporarily takes over the chat. When {@link DefaultCustomPanelConfigOptions.hideBackButton | hideBackButton} is `false` (the default), the main chat header stays visible and the panel gets its own header with a back button and title. Use this mode when a user drills into more detail or can dismiss the panel.

When you set `hideBackButton` to `true`, your panel does not get a secondary header, so use this mode when the user must complete an action to continue.

Control custom panels through {@link ChatInstance.customPanels | customPanels}. Use {@link CustomPanels.getPanel | getPanel} with a {@link PanelType} to get the default panel, then call {@link CustomPanelInstance.open | open} and {@link CustomPanelInstance.close | close} as needed. The default panel overlays the chat content window, and {@link DefaultCustomPanelConfigOptions | its configuration options} describe what you can set.

Example:

```ts
import { PanelType } from '@carbon/ai-chat';

const panel = instance.customPanels.getPanel(PanelType.DEFAULT);
panel.open({
  title: 'Interesting extra data',
  // Keep the assistant header/back button visible
  hideBackButton: false,
});
```

```ts
panel.open({
  // Full-screen takeover
  hideBackButton: true,
  title: 'Required form',
});

// ...later
// The back button closes the panel automatically. If you hide it, you must close the panel yourself.
panel.close();
```

The panel renders its content through the {@link WriteableElementName.CUSTOM_PANEL_ELEMENT | custom panel slot}, and [Slots](./WriteableElements.md) explains how to render into a slot.

### Open a panel without a header

Set {@link DefaultCustomPanelConfigOptions.hidePanelHeader | hidePanelHeader} when your content brings its own controls, such as a form or a viewer. The panel drops its header, title, and back button, so your content fills it.

```ts
panel.open({
  hidePanelHeader: true,
  // Not shown. Screen readers announce it as the panel's name.
  title: 'Order form',
});

// Your content's close button calls this. Escape in the panel also closes it.
panel.close();
```

Without a header, the panel still needs a name and a way out:

| Need | What the chat does | What you do |
| --- | --- | --- |
| Name | Uses `title` as the panel's accessible name. | Set `title`. |
| Close | Closes the panel when a user presses Escape in it. | Add a visible close control that calls `close()`. Call `preventDefault()` on an Escape your content handles itself, and the panel stays open. A widget that closes its own popup on Escape without `preventDefault()` closes the panel too. |
| Focus | Moves focus to the first focusable element in your content, or to the panel's content area when there is none. With automatic focus off, or on mobile devices, focus stays where it was. | Render your content before you call `open()`. |

### Align rounded corners in a panel

To match the panel's corners, read the corner tokens in your panel content's CSS.

> **Deprecated:** `data-rounded` and `data-stacked` on your own content are deprecated, and 2.0.0 removes them. They work until then. Read the corner tokens in your CSS instead, as shown here. See [Rounded corners](./Layout.md#rounded-corners).

```ts
const panelElement =
  instance.writeableElements[WriteableElementName.CUSTOM_PANEL_ELEMENT];
if (panelElement) {
  panelElement.innerHTML = `
    <div class="my-panel-content">
      <div class="panel-section panel-title">
        <h3>Form Title</h3>
      </div>
      <div class="panel-section">
        <input type="text" placeholder="Enter data" />
      </div>
      <div class="panel-actions">
        <button type="button">Cancel</button>
        <button type="button">Submit</button>
      </div>
    </div>
  `;
}
```

```css
/* Round the title's top corners and the last button's bottom corners. */
.panel-title {
  border-start-start-radius: var(
    --cds-aichat-border-radius-start-start,
    var(--cds-aichat-border-radius)
  );
  border-start-end-radius: var(
    --cds-aichat-border-radius-start-end,
    var(--cds-aichat-border-radius)
  );
}

.panel-actions {
  display: flex;
  flex-direction: column;
}

.panel-actions > :last-child {
  border-end-start-radius: var(
    --cds-aichat-border-radius-end-start,
    var(--cds-aichat-border-radius)
  );
  border-end-end-radius: var(
    --cds-aichat-border-radius-end-end,
    var(--cds-aichat-border-radius)
  );
}
```

## Related

- [Slots](./WriteableElements.md) — the {@link WriteableElementName.CUSTOM_PANEL_ELEMENT | custom panel slot} a panel renders through.
- [Layout](./Layout.md) — the corner tokens that round panel content.
- [Using with React](./React.md) — get the {@link ChatInstance} in a React app.
- [Using as a Web component](./WebComponent.md) — get the {@link ChatInstance} with the web component.
