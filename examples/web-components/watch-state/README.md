# Watch state

Selects one public state field with `instance.state.select` to mirror homescreen visibility into the host UI.

## What this example shows

- Capturing the `ChatInstance` via `onBeforeRender`, reading `instance.state.get()`, and selecting `homeScreenState.isHomeScreenOpen` with `instance.state.select()`.
- Reflecting `homeScreenState.isHomeScreenOpen` into a Lit `@state` accessor displayed alongside the floating chat launcher.
- Configuring a homescreen with greeting and starter buttons.

## When to use this pattern

- Hosts that need to react to chat view/state changes (e.g. toggle external panels when the homescreen closes).
- You want a minimal reference for `instance.state.select`.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `<cds-aichat-container>` | custom element | Mounts the chat UI as a float launcher. |
| `messaging.customSendMessage` | property | Mock backend. |
| `homescreen.isOn` | property | Enables the homescreen. |
| `homescreen.greeting` | property | Greeting text on the homescreen. |
| `homescreen.starters` | property | Starter buttons. |
| `onBeforeRender` | property | Captures the `ChatInstance` and selects state. |
| `instance.state.get` | method | Reads initial homescreen state. |
| `instance.state.select` | method | Updates the host when homescreen state changes. |
| `ChatInstance` | type | Type of the instance handle. |
| `PublicConfig` | type | Types the chat configuration object. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-watch-state
```

See [../README.md](../README.md) for the full setup walkthrough.
