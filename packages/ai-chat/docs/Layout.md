---
title: Layout
---

## Overview

Control where the chat renders, size it through CSS custom properties, float it in the corner of the page, and round its corners.

## Layout modes

The standard way to use Carbon AI Chat is the custom element. Use {@link ChatCustomElement} in React, or `cds-aichat-custom-element` as a web component. You size and place the element in your DOM and the chat grows to fill it. Use it as a sidebar, a full-screen view, or a panel nested in your UI.

The classic floating widget is the same custom element with the exported [float layout classes](#floating-layout) applied. It's a launcher in the corner and a window that opens on click. The classes are exported on purpose so that you can apply them yourself to drive the open and close behavior. {@link ChatContainer} and `cds-aichat-container` wire those classes for you. Reach for them only when you'd rather skip that work.

For more, see the [React](./React.md) and [web components](./WebComponent.md) guides.

## Layout CSS custom properties

Size and place the chat by overriding its `--cds-aichat-*` custom properties in your own stylesheet. The properties inherit through the chat's shadow boundary. Set them on a host element and they flow into the chat:

```css
.my-chat-host {
  --cds-aichat-messages-max-width: 720px;
  --cds-aichat-card-max-width: 480px;
}
```

These shared tokens apply to both the floating and custom-element layouts:

| Token | Default | Description |
| --- | --- | --- |
| `--cds-aichat-messages-max-width` | `672px` | Maximum width for message content area, including prompt line |
| `--cds-aichat-messages-min-width` | `320px` | Minimum width for message content area, including prompt line |
| `--cds-aichat-workspace-min-width` | `480px` | Minimum width for workspace panel |
| `--cds-aichat-history-width` | `320px` | Width of the history / conversation list panel |
| `--cds-aichat-card-max-width` | `424px` | Maximum width for card components |

Set these tokens with CSS. Config through {@link LayoutConfig.customProperties | customProperties}, with keys from {@link LayoutCustomProperties}, still works but is deprecated. 2.0.0 removes both the config and the enum.

## Floating layout

To float the chat, apply the exported float classes to your custom element and import the float stylesheet:

```css
@import '@carbon/ai-chat/css/chat-float-layout.css';
```

The classes drive the floating widget:

- `cds-aichat-float--open` — fixed positioning and dimensions.
- `cds-aichat-float--opening` — entrance animation.
- `cds-aichat-float--closing` — exit animation.
- `cds-aichat-float--close` — hidden.
- `cds-aichat-float--mobile` — mobile placement.

Toggle the classes as the chat opens and closes. Use the {@link ChatCustomElementProps.onViewChange | onViewChange} and {@link ChatCustomElementProps.onViewPreChange | onViewPreChange} methods. Prefer these over the {@link BusEventType.VIEW_CHANGE | VIEW_CHANGE} and {@link BusEventType.VIEW_PRE_CHANGE | VIEW_PRE_CHANGE} bus events. For a full working pattern with open and close animations, see the [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/custom-element-as-float) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/custom-element-as-float) custom-element-as-float examples. {@link ChatContainer} applies these classes for you, if you'd rather not wire them yourself.

Size and placement of the floating container come from these tokens:

| Token | Default | Description |
| --- | --- | --- |
| `--cds-aichat-height` | `calc(100vh - 4rem)` | Height of the floating chat container |
| `--cds-aichat-min-height` | `max(150px, calc(min(256px, 100vh) - var(--cds-aichat-bottom-position)))` | Minimum height of the floating chat container |
| `--cds-aichat-max-height` | `640px` | Maximum height of the floating chat container |
| `--cds-aichat-width` | `min(380px, var(--cds-aichat-max-width))` | Width of the floating chat container |
| `--cds-aichat-max-width` | inherited | Maximum width of the floating chat container |
| `--cds-aichat-z-index` | `99999` | z-index of the floating chat container |
| `--cds-aichat-bottom-position` | `48px` | Distance from the bottom of the viewport |
| `--cds-aichat-right-position` | `32px` | Distance from the right of the viewport |
| `--cds-aichat-top-position` | `auto` | Distance from the top of the viewport |
| `--cds-aichat-left-position` | `auto` | Distance from the left of the viewport |

> **Note:** RTL uses logical `inset-inline` placement while still reading the same `--cds-aichat-right-position` and `--cds-aichat-left-position` tokens. To mirror placement, override those tokens under `[dir="rtl"]`.

The launcher that opens the floating window has its own configuration and styling tokens. See [Launcher](./Launcher.md).

## Rounded corners

Want your own slotted content to match the chat's corners? Read the corner tokens in your CSS. They follow the chat's corner settings in every layout. See [Corner CSS custom properties](#corner-css-custom-properties).

> **Deprecated:** `data-rounded` and `data-stacked` on your own content are deprecated, and 2.0.0 removes them. They work until then. Read the corner tokens in your CSS instead, as shown in [Round a group with the corner tokens](#round-a-group-with-the-corner-tokens).

Built-in components also set them on their own markup. That markup is private, so you have nothing to change there.

**Quick guide**

| Goal | Read the tokens on |
| --- | --- |
| Round one surface | The surface itself |
| Round the first and last item in a row | The row's `:first-child` and `:last-child` |
| Round the top or bottom of a vertical stack | A column flex container's `:first-child` or `:last-child` |

### The deprecated attributes

Until 2.0.0, both attributes work on your own slotted content. `data-rounded` takes these values:

- `""` (empty string) for all corners
- `top`, `top-left`, `top-right`
- `bottom`, `bottom-left`, `bottom-right`

`data-stacked` lays the children out in a column. Then `top` rounds the first child, and `bottom` the last. Without it, `top` and `bottom` round the first and last child in a row.

### Per-corner configuration

Configure corners one at a time with {@link LayoutConfig.corners | corners}. Pass a single {@link CornersType} value to round every corner or pass a {@link PerCornerConfig} object to control each corner:

**Simple configuration (all corners the same):**

```typescript
{
  layout: {
    corners: CornersType.ROUND; // or CornersType.SQUARE
  }
}
```

**Per-corner configuration:**

```typescript
import { CornersType, PerCornerConfig } from '@carbon/ai-chat';

{
  layout: {
    corners: {
      startStart: CornersType.ROUND,  // Top-left (LTR) / Top-right (RTL)
      startEnd: CornersType.SQUARE,   // Top-right (LTR) / Top-left (RTL)
      endStart: CornersType.SQUARE,   // Bottom-left (LTR) / Bottom-right (RTL)
      endEnd: CornersType.ROUND       // Bottom-right (LTR) / Bottom-left (RTL)
    }
  }
}
```

**Partial configuration (unspecified corners fall back to {@link CornersType.ROUND}):**

```typescript
{
  layout: {
    corners: {
      startStart: CornersType.SQUARE,
      startEnd: CornersType.SQUARE
      // endStart and endEnd default to CornersType.ROUND
    }
  }
}
```

> **Note:** Corner names use CSS logical properties for RTL support. `startStart` means "block-start inline-start". It maps automatically to the correct physical corner based on text direction.

### Corner CSS custom properties

To round your own slotted content to match, read the radius tokens. The system uses a two-tier fallback: set `--cds-aichat-border-radius` (defaults to `0.5rem` / `8px`) to round all corners uniformly, or override individual RTL-safe corners:

- `--cds-aichat-border-radius` (base token)
- `--cds-aichat-border-radius-start-start`
- `--cds-aichat-border-radius-start-end`
- `--cds-aichat-border-radius-end-start`
- `--cds-aichat-border-radius-end-end`

Apply them with the matching logical `border-*-radius` properties using the fallback chain so rounding follows text direction:

```css
.my-custom-surface {
  border-start-start-radius: var(
    --cds-aichat-border-radius-start-start,
    var(--cds-aichat-border-radius)
  );
  border-start-end-radius: var(
    --cds-aichat-border-radius-start-end,
    var(--cds-aichat-border-radius)
  );
  border-end-start-radius: var(
    --cds-aichat-border-radius-end-start,
    var(--cds-aichat-border-radius)
  );
  border-end-end-radius: var(
    --cds-aichat-border-radius-end-end,
    var(--cds-aichat-border-radius)
  );
}

.my-custom-card {
  /* Round only the top corners */
  border-start-start-radius: var(
    --cds-aichat-border-radius-start-start,
    var(--cds-aichat-border-radius)
  );
  border-start-end-radius: var(
    --cds-aichat-border-radius-start-end,
    var(--cds-aichat-border-radius)
  );
}
```

### Round a group with the corner tokens

To round the bottom of a stack, lay it out as a flex column. Then give its last child the two bottom-corner tokens. Put this in a footer slot, and its last button matches the chat's bottom corners:

```html
<div class="my-footer-actions">
  <button type="button">Cancel</button>
  <button type="button">Save</button>
</div>
```

```css
.my-footer-actions {
  display: flex;
  flex-direction: column;
}

.my-footer-actions > :last-child {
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

It does the same job as the deprecated attribute form below, which 2.0.0 removes. If the last child is a Carbon button, also put both declarations on `.my-footer-actions > :last-child::part(button)`, so the button's own corners match.

```html
<!-- Deprecated: removed in 2.0.0. Use the CSS above instead. -->
<div class="my-footer-actions" data-rounded="bottom" data-stacked>
  <button type="button">Cancel</button>
  <button type="button">Save</button>
</div>
```

## Related

- [Launcher](./Launcher.md) — configure or replace the launcher and style its tokens.
- [Header](./Header.md) — title, buttons, menus, and the AI label in the header bar.
- [Home screen](./Homescreen.md) — the optional landing view with greeting and starter prompts.
- [Theming](./Theming.md) — set colors, typography, and the Carbon theme that these layout tokens build on.
- [UI customization](./Customization.md) — the hub for slotting your own content and tailoring the UI.
- [Using with React](./React.md) — render the chat in a React app and choose a layout mode.
- [Using as a Web component](./WebComponent.md) — render the chat as a custom element and choose a layout mode.
