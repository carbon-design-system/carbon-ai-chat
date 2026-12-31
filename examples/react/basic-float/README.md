# Basic / Float

Minimal React example of the float / launcher layout: `Chat` in a floating window placed by the shipped float CSS, opened from your own `Launcher`, with a mock streaming backend. This is the canonical reference for the float chat shape.

## What this example shows

- Mounting `Chat` with a `PublicConfig` object defined outside the component to avoid re-mount churn.
- Placing the chat with the `cds-aichat-float--*` classes from `chat-float-layout.css`, switched from `onViewPreChange`, `onViewChange`, and `animationend`.
- Rendering your own `Launcher` once the chat has rendered, opening the chat with `instance.changeView`, and hiding the launcher while the window is open.
- Filling the screen with `cds-aichat-fullscreen` from `chat-phone-layout.css`, and squaring the corners with `layout.corners`, while the media query `(max-width: 499px), (max-height: 499px)` matches.
- Leaving the page under the full-screen window as it is: its one control, the launcher, is out of the tab order and the accessibility tree while the window is open, so the page needs no `inert`.
- Implementing a mock backend via `customSendMessage` that streams a response one word at a time using `addMessageChunk`.

## When to use this pattern

- You want a floating chat window that opens from a launcher button in the corner of the page.
- You want to own the launcher and the open and closed state in your app.
- You want the window to fill the screen of a phone, or of a small or zoomed browser window.
- You need a reference for sending and receiving streaming messages with a mock backend.

## APIs and props demonstrated

| Symbol | Package / kind | Role in this example |
| --- | --- | --- |
| `Chat` | `@carbon/ai-chat` component | Mounts the chat UI in the floating window. |
| `Launcher` | `@carbon/ai-chat-components` component | Opens the chat from the corner of the page. |
| `chat-float-layout.css` / `chat-launcher-layout.css` | `@carbon/ai-chat` stylesheets | Place the floating window and the launcher. |
| `chat-phone-layout.css` / `cds-aichat-fullscreen` | `@carbon/ai-chat` stylesheet and class | Fills the screen while the media query matches. |
| `layout.corners` | config prop | Squares the corners while the window fills the screen. |
| `onViewPreChange` | component prop | Starts the closing animation and holds the close until it ends, so the window keeps its contents. |
| `onViewChange` | component prop | Switches the float classes once the chat has opened or closed. |
| `instance.changeView` | instance method | Opens the chat from the launcher. |
| `PublicConfig` | `@carbon/ai-chat` type | Types the config object passed to `Chat`. |
| `messaging.customSendMessage` | config prop | Mock backend that streams a response. |
| `instance.messaging.addMessage` | instance method | Emits non-streaming responses (the welcome message). |
| `instance.messaging.addMessageChunk` | instance method | Streams partial / complete / final chunks back to the UI. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-react-basic-float
```

See [../README.md](../README.md) for the full setup walkthrough.
