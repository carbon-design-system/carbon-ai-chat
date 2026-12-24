---
title: Launcher
---

## Overview

The launcher is the button that opens the chat. The chat doesn't draw one: your page renders it and opens the chat when a user clicks it. A chat that's open by default and never closes, such as a full-screen chat, needs no launcher.

## Render a launcher

Render the `cds-aichat-launcher` component from `@carbon/ai-chat-components`, or a button of your own. Import the launcher stylesheet to place it in the corner where the floating window opens:

```css
@import '@carbon/ai-chat/css/chat-launcher-layout.css';
```

The stylesheet positions an element with the `cds-aichat-launcher` class. Add `cds-aichat-launcher--hidden` while the chat is open.

Open the chat from the launcher's click handler with {@link ChatInstance.changeView}. Hide the launcher while the chat is open, and show it again when the chat closes. Learn when it opens and closes from the {@link ChatProps.onViewChange | onViewChange} and {@link ChatProps.onViewPreChange | onViewPreChange} methods. Prefer them over the matching {@link BusEventType.VIEW_CHANGE | VIEW_CHANGE} and {@link BusEventType.VIEW_PRE_CHANGE | VIEW_PRE_CHANGE} bus events.

[Floating layout](./Layout.md#floating-layout) shows the full pattern. The float examples run it: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/basic-float) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/basic-float).

## Make it accessible

Give the launcher an accessible name. On `cds-aichat-launcher`, set `closed-label`, or `closedLabel` in React. When the chat closes, move focus back to your launcher yourself, in `onViewChange` once `mainWindow` turns `false`. Neither `cds-aichat-launcher` nor the chat does it for you.

`cds-aichat-launcher` also shows an unread dot with `show-unread-indicator`, and a custom icon with `launcher-avatar-url`.

## Position tokens

The launcher stylesheet reads two tokens. Set them in CSS on your page or on an ancestor of the launcher:

| Token | Default | Description |
| --- | --- | --- |
| `--cds-aichat-launcher-position-bottom` | `48px` | Distance from the bottom of the viewport |
| `--cds-aichat-launcher-position-right` | `32px` | Distance from the right of the viewport |

```css
:root {
  --cds-aichat-launcher-position-bottom: 24px;
}
```

## Style the launcher

`cds-aichat-launcher` takes its colors from Carbon's button tokens, such as `--cds-button-primary`. Set them on the launcher or on a parent:

```css
cds-aichat-launcher {
  --cds-button-primary: #0f62fe;
}
```

## Related

- [Layout](./Layout.md): layout modes, sizing tokens, the floating layout, and corner rounding.
- [Theming](./Theming.md): set the Carbon theme that the launcher's colors build on.
- [UI customization](./Customization.md): the hub for tailoring the chat UI.
