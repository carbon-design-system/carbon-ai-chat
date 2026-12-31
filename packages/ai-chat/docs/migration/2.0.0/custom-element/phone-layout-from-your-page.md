---
title: Your page applies the phone layout
summary: Import the phone stylesheet, add cds-aichat-fullscreen to the chat element when your page decides the screen is a phone, and delete disableCustomElementMobileEnhancements.
issues: [1877]
items:
  - key: disableCustomElementMobileEnhancements
    kind: config
    change: removed
    detection: silent
  - key: disable-custom-element-mobile-enhancements
    kind: attribute
    element: cds-aichat-container
    change: removed
    detection: silent
  - key: disable-custom-element-mobile-enhancements
    kind: attribute
    element: cds-aichat-custom-element
    change: removed
    detection: silent
  - key: cds-aichat-float--mobile
    kind: css-class
    change: removed
    detection: silent
  - key: layout.corners
    kind: config
    change: behavior
    detection: silent
  - key: cds-aichat--is-phone
    kind: css-class
    change: removed
    detection: silent
  - key: cds-aichat--is-phone-portrait-mode
    kind: css-class
    change: removed
    detection: silent
  - key: cds-aichat--container-disable-mobile-enhancements
    kind: css-class
    change: removed
    detection: silent
---

### Who is affected

- Hosts whose chat filled a phone's screen. In 2.0, the chat doesn't size itself for phones. Your page adds the phone layout.
- Hosts that set `disableCustomElementMobileEnhancements`. A TypeScript host gets a type error; other hosts get nothing. Dropping it changes no size.
- Hosts that add `cds-aichat-float--mobile`. It's gone. For a full-screen window, use `cds-aichat-fullscreen`; otherwise drop the class.
- Hosts that style the chat's `cds-aichat--is-phone` classes. The chat no longer adds them.
- Hosts that leave corners to the chat. On a phone, they're no longer square unless you set `layout.corners`.

### What to do

Import `@carbon/ai-chat/css/chat-phone-layout.css`. When your page decides the screen is a phone, for example with a media query, add `cds-aichat-fullscreen` to the chat element and set `layout.corners` to `CornersType.SQUARE`. Keep the window above the on-screen keyboard from your page, with `visualViewport`. [Phone layout](../../../Layout.md#phone-layout) shows each step.

Delete `disableCustomElementMobileEnhancements` from your config, props, and attributes.

### After (2.0)

```tsx
import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-phone-layout.css';

// `fullscreen` comes from your own media query, such as
// '(max-width: 499px), (max-height: 499px)'.
<Chat
  className={
    fullscreen
      ? 'cds-aichat-float--open cds-aichat-fullscreen'
      : 'cds-aichat-float--open'
  }
  layout={{ corners: fullscreen ? CornersType.SQUARE : CornersType.ROUND }}
/>;
```
