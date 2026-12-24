# Custom element / As float

The floating layout pattern: `<cds-aichat>` with the shipped float and launcher CSS classes, opened from a host-owned `<cds-aichat-launcher>`.

## What this example shows

- Importing `chat-float-layout.css` and `chat-launcher-layout.css` from `@carbon/ai-chat` to drive positioning and entrance/exit animations.
- Suppressing the built-in launcher with `launcher: { isOn: false }` and rendering a standalone `<cds-aichat-launcher>` instead.
- Driving open/close state through a local `FloatPhase` machine and `animationend` events so the host element is never collapsed to 0×0.
- Calling `instance.changeView(ViewType.MAIN_WINDOW)` on launcher click.
- Using the `onViewChange` prop to intercept the chat's default hide behavior and trigger the closing animation.
- Disabling Shadow DOM on the outer Lit element so imported global layout classes apply to the host.

## When to use this pattern

- You want a floating chat on `<cds-aichat>` and need to control mount order, lazy loading, or surrounding layout.
- You want to ship a fully custom launcher while reusing Carbon float-layout animations.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `<cds-aichat>` | custom element | Hosts the chat; animated through float-layout CSS classes. |
| `<cds-aichat-launcher>` | custom element | The host's launcher. |
| `@carbon/ai-chat/css/chat-float-layout.css` | stylesheet | Supplies `cds-aichat-float--{open,opening,close,closing}` classes. |
| `@carbon/ai-chat/css/chat-launcher-layout.css` | stylesheet | Supplies `cds-aichat-launcher` / `--hidden` classes. |
| `messaging.customSendMessage` | property | Mock backend that echoes user input. |
| `launcher.isOn` | property | Disabled (`false`) so the host's launcher is the only launcher. |
| `onAfterRender` | property | Captures `ChatInstance` and marks the chat ready. |
| `onViewChange` | property | Suppresses default hide behavior and drives phase transitions. |
| `instance.changeView(ViewType.MAIN_WINDOW)` | method | Opens the chat on launcher click. |
| `animationend` | DOM event | Advances the phase machine from opening→open / closing→closed. |
| `ai-enabled`, `closed-label` | attributes | Configure the `<cds-aichat-launcher>`. |
| `cds-aichat-launcher-toggle` | DOM event | Fired by the launcher; the handler calls `changeView(ViewType.MAIN_WINDOW)`. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-custom-element-as-float
```

See [../README.md](../README.md) for the full setup walkthrough.
