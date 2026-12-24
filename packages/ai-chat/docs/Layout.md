---
title: Layout
---

## Overview

Control where the chat renders, size it through CSS custom properties, float it in the corner of the page, and round its corners.

## Layout modes

Render the chat with {@link Chat} in React, or with the `cds-aichat` element in a web component host. You size and place the element in your page, and the chat grows to fill it. Use it as a sidebar, a full-screen view, or a panel nested in your UI.

The floating window is the same element with the [float layout classes](#floating-layout) on it. Your page adds a launcher button in the corner, and the window opens when a user clicks it. You switch the classes as the chat opens and closes, so you own the timing and the launcher.

> **Deprecated:** {@link ChatContainer} and `cds-aichat-container` still render the built-in floating window, but they are deprecated. Move to {@link Chat} or `cds-aichat` and follow [Floating layout](#floating-layout).

For more, see the [React](./React.md) and [web components](./WebComponent.md) guides.

## Layout CSS custom properties

Size and place the chat by overriding its `--cds-aichat-*` custom properties in your own stylesheet. The properties inherit through the chat's shadow boundary. Set them on a host element and they flow into the chat:

```css
.my-chat-host {
  --cds-aichat-messages-max-width: 720px;
  --cds-aichat-card-max-width: 480px;
}
```

These shared tokens apply to every layout:

| Token | Default | Description |
| --- | --- | --- |
| `--cds-aichat-messages-max-width` | `672px` | Maximum width for message content area, including prompt line |
| `--cds-aichat-messages-min-width` | `320px` | Minimum width for message content area, including prompt line |
| `--cds-aichat-workspace-min-width` | `480px` | Minimum width for workspace panel |
| `--cds-aichat-history-width` | `320px` | Width of the history / conversation list panel |
| `--cds-aichat-card-max-width` | `424px` | Maximum width for card components |

Set these tokens with CSS. Config through {@link LayoutConfig.customProperties | customProperties}, with keys from {@link LayoutCustomProperties}, still works but is deprecated. 2.0.0 removes both the config and the enum.

## Floating layout

A floating window sits in a corner of the page and opens from a launcher button. Build it from four parts:

1. The float stylesheet, which places, sizes, and animates the window.
2. The float classes, which you switch as the chat opens and closes.
3. The size and position tokens, if the defaults don't suit your page.
4. A launcher button that your page renders. See [Launcher](./Launcher.md).

The [float example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/basic-float) runs this pattern in React, and the [web component float example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/basic-float) runs it in Lit.

### Import the stylesheet

Import the CSS file once in your page:

```css
@import '@carbon/ai-chat/css/chat-float-layout.css';
```

Or, with Sass, load the partial, which emits the same rules:

```scss
@use '@carbon/ai-chat/scss/chat-float-layout';
```

### The float classes

Put these classes on the `cds-aichat` element. With React, pass them through the `className` prop of {@link Chat}.

| Class | Effect |
| --- | --- |
| `cds-aichat-float--open` | Fixes the window in the corner and sets its size. Keep it on while the window opens, stays open, and closes. |
| `cds-aichat-float--opening` | Plays the entrance animation. Add it with `--open`. |
| `cds-aichat-float--closing` | Plays the exit animation. Add it with `--open`. |
| `cds-aichat-float--close` | Hides the window. Use it while the chat is closed. |
| `cds-aichat-float--mobile` | Adjusts the placement and the entrance on a phone. Add it beside the other classes. |

Both animations end in an `animationend` event on the element. With `prefers-reduced-motion: reduce`, neither plays and no event fires.

### Switch the classes

Switch the classes from two methods:

- {@link ChatProps.onViewPreChange | onViewPreChange} runs before the view changes, and the chat waits for the promise it returns. When the chat is about to close, add `--closing` and resolve once the animation ends. The chat keeps its contents in place until then.
- {@link ChatProps.onViewChange | onViewChange} runs after the view changes. Add `--opening` when the chat opens, and `--close` once it has closed. Passing it also stops the element from sizing itself to 0x0 while the chat is closed.

Use these methods in place of the {@link BusEventType.VIEW_PRE_CHANGE | VIEW_PRE_CHANGE} and {@link BusEventType.VIEW_CHANGE | VIEW_CHANGE} bus events. Set `launcher: { isOn: false }`, so that only your launcher shows.

In React:

```tsx
import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-launcher-layout.css';

import {
  BusEventViewChange,
  BusEventViewPreChange,
  Chat,
  ChatInstance,
  ViewType,
} from '@carbon/ai-chat';
import Launcher from '@carbon/ai-chat-components/es/react/launcher.js';
import React, { useRef, useState } from 'react';

type FloatPhase = 'closed' | 'opening' | 'open' | 'closing';

const FLOAT_CLASSES: Record<FloatPhase, string> = {
  closed: 'cds-aichat-float--close',
  opening: 'cds-aichat-float--open cds-aichat-float--opening',
  open: 'cds-aichat-float--open',
  closing: 'cds-aichat-float--open cds-aichat-float--closing',
};

const launcher = { isOn: false };

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function FloatingChat() {
  const [phase, setPhase] = useState<FloatPhase>('closed');
  const [instance, setInstance] = useState<ChatInstance | null>(null);
  const closingDone = useRef<(() => void) | null>(null);

  function onViewPreChange(event: BusEventViewPreChange) {
    const closing =
      event.oldViewState.mainWindow && !event.newViewState.mainWindow;
    if (!closing || reducedMotion()) {
      return undefined;
    }
    setPhase('closing');
    // The chat waits for this promise before it closes.
    return new Promise<void>((resolve) => {
      closingDone.current = resolve;
    });
  }

  function onViewChange(event: BusEventViewChange) {
    if (!event.newViewState.mainWindow) {
      setPhase('closed');
    } else {
      setPhase(reducedMotion() ? 'open' : 'opening');
    }
  }

  function onAnimationEnd(event: React.AnimationEvent) {
    // Animations inside the chat bubble up too. Count only the window's own.
    if (event.target !== event.currentTarget) {
      return;
    }
    if (phase === 'opening') {
      setPhase('open');
    } else if (phase === 'closing') {
      closingDone.current?.();
      closingDone.current = null;
    }
  }

  return (
    <>
      <Chat
        className={FLOAT_CLASSES[phase]}
        launcher={launcher}
        onAfterRender={setInstance}
        onViewPreChange={onViewPreChange}
        onViewChange={onViewChange}
        onAnimationEnd={onAnimationEnd}
        // ... other config properties
      />
      {instance && (
        <Launcher
          className={
            phase === 'closed'
              ? 'cds-aichat-launcher'
              : 'cds-aichat-launcher cds-aichat-launcher--hidden'
          }
          aiEnabled
          closedLabel="Open chat"
          onToggle={() => instance.changeView(ViewType.MAIN_WINDOW)}
        />
      )}
    </>
  );
}
```

In a web component host, the same logic sets the `class` attribute of `cds-aichat`. Render into light DOM, so that the page's stylesheets reach the element:

```typescript
import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-launcher-layout.css';
import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
import '@carbon/ai-chat-components/es/components/launcher/index.js';

import {
  type BusEventViewChange,
  type BusEventViewPreChange,
  type ChatInstance,
  ViewType,
} from '@carbon/ai-chat';
import { html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';

type FloatPhase = 'closed' | 'opening' | 'open' | 'closing';

const FLOAT_CLASSES: Record<FloatPhase, string> = {
  closed: 'cds-aichat-float--close',
  opening: 'cds-aichat-float--open cds-aichat-float--opening',
  open: 'cds-aichat-float--open',
  closing: 'cds-aichat-float--open cds-aichat-float--closing',
};

const launcher = { isOn: false };

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

@customElement('floating-chat')
export class FloatingChat extends LitElement {
  @state() accessor phase: FloatPhase = 'closed';
  @state() accessor instance: ChatInstance | null = null;
  private closingDone: (() => void) | null = null;

  createRenderRoot() {
    return this;
  }

  onAfterRender = (instance: ChatInstance) => {
    this.instance = instance;
  };

  onViewPreChange = (event: BusEventViewPreChange) => {
    const closing =
      event.oldViewState.mainWindow && !event.newViewState.mainWindow;
    if (!closing || reducedMotion()) {
      return undefined;
    }
    this.phase = 'closing';
    // The chat waits for this promise before it closes.
    return new Promise<void>((resolve) => {
      this.closingDone = resolve;
    });
  };

  onViewChange = (event: BusEventViewChange) => {
    if (!event.newViewState.mainWindow) {
      this.phase = 'closed';
    } else {
      this.phase = reducedMotion() ? 'open' : 'opening';
    }
  };

  onAnimationEnd = (event: AnimationEvent) => {
    // Animations inside the chat bubble up too. Count only the window's own.
    if (event.target !== event.currentTarget) {
      return;
    }
    if (this.phase === 'opening') {
      this.phase = 'open';
    } else if (this.phase === 'closing') {
      this.closingDone?.();
      this.closingDone = null;
    }
  };

  render() {
    const launcherClass =
      this.phase === 'closed'
        ? 'cds-aichat-launcher'
        : 'cds-aichat-launcher cds-aichat-launcher--hidden';
    return html`
      <cds-aichat
        class=${FLOAT_CLASSES[this.phase]}
        .launcher=${launcher}
        .onAfterRender=${this.onAfterRender}
        .onViewPreChange=${this.onViewPreChange}
        .onViewChange=${this.onViewChange}
        @animationend=${this.onAnimationEnd}></cds-aichat>
      ${
        this.instance
          ? html`<cds-aichat-launcher
              class=${launcherClass}
              ai-enabled
              closed-label="Open chat"
              @cds-aichat-launcher-toggle=${() =>
                this.instance?.changeView(
                  ViewType.MAIN_WINDOW
                )}></cds-aichat-launcher>`
          : nothing
      }
    `;
  }
}
```

The launcher's `--hidden` class sets `visibility: hidden`. That also takes the launcher out of the tab order while the window is up.

### Size and position tokens

The float stylesheet reads these tokens. Set them on the element or on an ancestor:

| Token | Default | Description |
| --- | --- | --- |
| `--cds-aichat-width` | `380px` | Width of the window |
| `--cds-aichat-height` | `calc(100vh - 4rem)` | Height of the window |
| `--cds-aichat-min-height` | `max(150px, calc(min(256px, 100vh) - var(--cds-aichat-bottom-position)))` | Minimum height of the window |
| `--cds-aichat-max-height` | `640px` | Maximum height of the window |
| `--cds-aichat-messages-max-width` | `672px` | Maximum width of the window, from the shared tokens above |
| `--cds-aichat-z-index` | `99999` | z-index of the window |
| `--cds-aichat-bottom-position` | `48px` | Distance from the bottom of the viewport |
| `--cds-aichat-right-position` | `32px` | Distance from the right of the viewport |
| `--cds-aichat-top-position` | `auto` | Distance from the top of the viewport |
| `--cds-aichat-left-position` | `auto` | Distance from the left of the viewport |

The window is 380px wide by default. To keep a narrow screen from scrolling sideways, shrink it to fit:

```css
:root {
  --cds-aichat-width: min(380px, calc(100vw - 4rem));
}
```

> **Note:** RTL uses logical `inset-inline` placement while still reading the same `--cds-aichat-right-position` and `--cds-aichat-left-position` tokens. To mirror placement, override those tokens under `[dir="rtl"]`.

### Add a launcher

Your page renders the button that opens the window. The snippets above use the `cds-aichat-launcher` component and its stylesheet. [Launcher](./Launcher.md) covers its tokens. To use your own button instead, open the chat from it with `instance.changeView(ViewType.MAIN_WINDOW)` and hide it while the window is open, as the snippets do with `cds-aichat-launcher--hidden`.

## Rounded corners

AI Chat components share a rounded-modifier system that keeps corners consistent across slotted content. You can use it two ways:

1. Read the rounded modifier tokens in your own CSS.
2. Add `data-rounded` (and `data-stacked` when needed) so the system applies rounding for you.

Built-in components already carry these attributes. Add `data-rounded` and `data-stacked` yourself only on your own slotted content.

**Quick guide**

| Goal | Use | Why |
| --- | --- | --- |
| Style one surface (single element, single box) | Read tokens in CSS | You control the exact CSS and just need the value |
| Round the first/last item in a group | `data-rounded` on the wrapper | The system applies the correct corners for you |
| The children are stacked vertically | `data-rounded` + `data-stacked` | "Top" and "bottom" map to first and last in the stack |
| You need both automatic rounding and custom CSS | `data-rounded` for the group + tokens in your own CSS | Keeps everything aligned |

Supported values for `data-rounded`:

- `""` (empty string) for all corners
- `top`, `top-left`, `top-right`
- `bottom`, `bottom-left`, `bottom-right`

Use `data-stacked` when children stack vertically. Without `data-stacked`, `data-rounded="top"` and `data-rounded="bottom"` round the first and last child in a horizontal row.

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

Or let the system apply rounding for you with `data-rounded`. Render this into a footer slot. It then inherits the correct rounding for the current layout:

```html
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
