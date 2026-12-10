---
title: Panels no longer draw the AI gradient
summary: Remove the panel AI gradient options; panels always use the chat shell background.
issues: [1804]
items:
  - key: DefaultCustomPanelConfigOptions.aiEnabled
    kind: symbol
    change: removed
    detection: silent
  - key: MessageItemPanelInfo.ai_enabled
    kind: symbol
    change: removed
    detection: silent
    aliases:
      - ButtonItem.panel.ai_enabled
---

### Who is affected

Hosts that set `aiEnabled` when they open a custom panel, or send `ai_enabled` in the `panel` of a show-panel button. 2.0.0 removes both options, and panels render one way: the chat shell background, with a frame when you ask for one.

A TypeScript host that writes either option in an object literal gets a type error. A host that builds the options another way, or sends them in message JSON, gets no signal: the chat ignores the field.

{@link PublicConfig.aiEnabled} still turns on the AI theme for the chat. In 1.x it also drew the gradient on the panels the chat opens on its own, such as the disclaimer, error, and response panels. In 2.0.0 those panels use the chat shell background too.

### What to do

Delete `aiEnabled` from your custom panel options and `ai_enabled` from your show-panel buttons. Keep `showFrame` and `show_frame`; they still draw a frame with the chat shell background around the panel content.

### Before (1.x)

```ts
instance.customPanels.getPanel().open({
  title: 'Order details',
  aiEnabled: true,
  showFrame: true,
});
```

```json
{
  "response_type": "button",
  "kind": "default",
  "button_type": "show_panel",
  "label": "Open details",
  "panel": {
    "title": "Order details",
    "ai_enabled": true,
    "show_frame": true,
    "body": []
  }
}
```

### After (2.0)

```ts
instance.customPanels.getPanel().open({
  title: 'Order details',
  showFrame: true,
});
```

```json
{
  "response_type": "button",
  "kind": "default",
  "button_type": "show_panel",
  "label": "Open details",
  "panel": {
    "title": "Order details",
    "show_frame": true,
    "body": []
  }
}
```
