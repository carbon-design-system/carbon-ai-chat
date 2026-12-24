# Human agent

`ChatCustomElement` wired to a mock service desk via `serviceDeskFactory`, demonstrating how to hand off to a live agent while keeping the factory stable across re-renders.

## What this example shows

- Providing a `serviceDeskFactory` that returns a `MockServiceDesk` implementing the `ServiceDesk` interface.
- Using `useMemo` to keep the factory reference stable (because a new factory rebuilds an idle service desk integration).
- Passing runtime user data into the factory so the `MockServiceDesk` can identify the user.
- Integrating service desk hand-off with a standard `customSendMessage` mock backend.
- Reconnecting a live agent chat after a page reload: the page saves the state `persistedState.onStateChange` reports, including `humanAgentState`, and passes it back as `persistedState.initialState`.
- Giving the service desk its own state back after that reload: the desk saves the conversation ID and the current agent through `updatePersistedState`, and `reconnect` reads them from the factory's `persistedState`.

## When to use this pattern

- You need a template for wiring Carbon AI Chat to a live-agent / service desk backend.
- You have runtime-dependent factory parameters (e.g., user ID) and need a safe memoization pattern.
- Your users reload the page during an agent chat and should land back in it.

## APIs and props demonstrated

| Symbol | Package / kind | Role in this example |
| --- | --- | --- |
| `ChatCustomElement` | `@carbon/ai-chat` component | Mounts the chat UI. |
| `PublicConfig` | `@carbon/ai-chat` type | Types the config. |
| `ServiceDesk` | `@carbon/ai-chat` interface | Contract implemented by `MockServiceDesk`. |
| `ServiceDeskFactoryParameters` | `@carbon/ai-chat` type | Parameters passed to the factory. |
| `ServiceDeskCallback` | `@carbon/ai-chat` type | Used by `MockServiceDesk` to send updates back to the chat. |
| `ChatInstance` | `@carbon/ai-chat` type | Used by the mock service desk. |
| `MessageResponseTypes` / `UserType` / `ErrorType` / `AgentAvailability` | `@carbon/ai-chat` enums | Used inside the mock service desk. |
| `messaging.customSendMessage` | config prop | Mock backend. |
| `serviceDeskFactory` | config prop | Returns a live-agent service desk instance. |
| `persistedState` | config prop | Boots from the saved state and reports each change, so an agent chat survives a reload. |
| `PersistableState` | `@carbon/ai-chat` type | The state the page saves and passes back. |
| `VERSION` | `@carbon/ai-chat` constant | Saved with the state, so a value another release saved is dropped. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-react-human-agent
```

See [../README.md](../README.md) for the full setup walkthrough.
