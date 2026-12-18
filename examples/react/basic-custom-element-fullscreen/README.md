# Basic / Custom element fullscreen

Fullscreen `Chat` integration that hosts the chat inside your own element with the frame disabled. This is the canonical baseline for non-float examples — other fullscreen examples derive from this shape.

## What this example shows

- Mounting `Chat` in a host element whose layout you control.
- Disabling the chat frame via `layout.showFrame: false` so the host CSS drives the size.
- Opening the chat automatically with `openChatByDefault`.
- Hiding the minimize button with `header.hideMinimizeButton`, since nothing could reopen a closed fullscreen chat.
- Wiring a mock backend through `customSendMessage`.

## When to use this pattern

- You want the chat to occupy a custom slot in your page layout rather than float.
- You need direct control over the chat host element's sizing and styling.
- You are building a full-screen chat UI.

## APIs and props demonstrated

| Symbol | Package / kind | Role in this example |
| --- | --- | --- |
| `Chat` | `@carbon/ai-chat` component | Mounts the chat into a host element you style. |
| `PublicConfig` | `@carbon/ai-chat` type | Types the config passed to `Chat`. |
| `messaging.customSendMessage` | config prop | Mock backend. |
| `layout.showFrame` | config prop | Disables the built-in frame. |
| `openChatByDefault` | config prop | Opens the chat on mount. |
| `header.hideMinimizeButton` | config prop | Removes the minimize button. |
| `className` | component prop | Host class applied to the custom element. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-react-basic-custom-element-fullscreen
```

See [../README.md](../README.md) for the full setup walkthrough.
