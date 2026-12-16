# Basic / Float

Minimal Lit example of the float / launcher layout: `<cds-aichat>` in a floating window placed by the shipped float CSS, opened from your own `<cds-aichat-launcher>`, with a mock streaming `customSendMessage` backend. This is the canonical reference for the float chat shape.

## What this example shows

- Mounting the chat UI via `<cds-aichat>` with a `PublicConfig`.
- Placing the chat with the `cds-aichat-float--*` classes from `chat-float-layout.css`, switched from `onViewPreChange`, `onViewChange`, and `animationend`.
- Rendering your own `<cds-aichat-launcher>` once the chat has rendered, opening the chat with `instance.changeView`, and hiding the launcher while the window is open.
- Filling the screen with `cds-aichat-fullscreen` from `chat-phone-layout.css`, and squaring the corners with `layout.corners`, while the media query `(max-width: 499px), (max-height: 499px)` matches.
- Leaving the page under the full-screen window as it is: its one control, the launcher, is out of the tab order and the accessibility tree while the window is open, so the page needs no `inert`.
- Rendering the host element in light DOM so the page stylesheets reach the chat and the launcher.
- A mock `customSendMessage` that streams a response one word at a time using `addMessageChunk`.

## When to use this pattern

- You want a floating chat window that opens from a launcher button in the corner of the page.
- You want to own the launcher and the open and closed state in your element.
- You want the window to fill the screen of a phone, or of a small or zoomed browser window.
- You need a starting point for sending and receiving streaming messages with a mock backend.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `<cds-aichat>` | custom element | Mounts the chat UI in the floating window. |
| `<cds-aichat-launcher>` | custom element | Opens the chat from the corner of the page. |
| `chat-float-layout.css` / `chat-launcher-layout.css` | stylesheets | Place the floating window and the launcher. |
| `chat-phone-layout.css` / `cds-aichat-fullscreen` | stylesheet and class | Fills the screen while the media query matches. |
| `layout.corners` | property | Squares the corners while the window fills the screen. |
| `onViewPreChange` | property | Starts the closing animation and holds the close until it ends, so the window keeps its contents. |
| `onViewChange` | property | Switches the float classes once the chat has opened or closed. |
| `instance.changeView` | method | Opens the chat from the launcher. |
| `messaging.customSendMessage` | property | Mock backend that streams a response. |
| `instance.messaging.addMessage` | method | Emits non-streaming responses (the welcome message). |
| `instance.messaging.addMessageChunk` | method | Streams partial / complete / final chunks back to the UI. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-basic-float
```

See [../README.md](../README.md) for the full setup walkthrough.
