# Prompt line / Mentions & commands (custom render)

The Mentions & Commands example with a `renderCustomToken` supplied for mentions: each picked user appears in the input and in the sent message bubble as a Carbon `Tag` wrapped in a `Tooltip` showing the user's description on hover. Commands keep the default chip rendering.

## What this example shows

- Replacing the default mention chip with a custom inline element via `mention.renderCustomToken`, returning a `Tooltip`-wrapped Carbon `Tag`.
- Rendering the same chip in the sent message bubble via `renderUserDefinedInputNode`, which the chat calls for each `mention` and `command` node. Returning `null` for commands keeps their default chip.
- Mixing custom and default token rendering across the two slots — only `promptLine.mention` sets `renderCustomToken`, so commands fall back to the built-in chip.
- Using Carbon React's `Tooltip` with `autoAlign` so the popover escapes the editor's scroll-overflow clipping by positioning relative to the viewport.
- Persisting selections via `instance.input.updateStructuredData` (same flow as the non-custom example) so the custom rendering does not change the structured-data wire format, with a symmetric `onRemove` that drops a chip's field when it is deleted before sending.

## When to use this pattern

- You need richer in-input affordances for mentions (avatars, tooltips, status badges) than the default chip provides.
- Your design system already has a token/chip primitive (Carbon `Tag`, in this example) that you want to reuse.
- You want to customize one suggestion type's rendering while leaving others on the default chip.

## APIs and props demonstrated

| Symbol | Package / kind | Role in this example |
| --- | --- | --- |
| `ChatCustomElement` | `@carbon/ai-chat` component | Mounts the chat UI at the fullscreen baseline. |
| `ChatUIConfig` | `@carbon/ai-chat` type | Types the config object passed to `ChatCustomElement`. |
| `ChatUIInstance` | `@carbon/ai-chat` type | Captured in `onBeforeRender` so `onSelect` can update structured data. |
| `SuggestionItem` | `@carbon/ai-chat` type | Shape of each entry; passed to `renderCustomToken`. |
| `promptLine.mention` | config prop | Registers the `@`-mention trigger config on the input. |
| `promptLine.command` | config prop | Registers the `/`-command trigger config on the input. |
| `mention.renderCustomToken` | config prop | Returns a React node rendered in place of the default mention chip. |
| `renderUserDefinedInputNode` | component prop | Renders the custom mention chip inside the sent user message bubble. |
| `RenderUserDefinedInputNodeState` | `@carbon/ai-chat` type | Types the `{ node }` argument of the `renderUserDefinedInputNode` callback. |
| `mention.trigger` / `command.trigger` | config prop | Character (`@` or `/`) that opens the suggestion list. |
| `command.triggerPosition` | config prop | `"start"` constrains commands to the beginning of the line. |
| `mention.items` / `command.items` | config prop | Async filter (or static list) narrowing items as the user types. |
| `mention.onSelect` / `command.onSelect` | config prop | Hook that runs when the user picks a suggestion. |
| `mention.onRemove` / `command.onRemove` | config prop | Mirror of `onSelect`, fired when a user deletes a chip from the input. |
| `Tag` | `@carbon/react` component | Visual chip used inside the custom token renderer. |
| `Tooltip` | `@carbon/react` component | Hover affordance wrapping the custom mention chip. |
| `onBeforeRender` | component prop | Captures the `ChatUIInstance` ref used in `onSelect` / `onRemove`. |
| `instance.input.updateStructuredData` | instance method | Adds and removes mention/command picks on the message's structured data. |
| `layout.showFrame` | config prop | Hides the default frame so the chat fills the host. |
| `openChatByDefault` | config prop | Mounts straight into the conversation, no launcher. |
| `messaging.customSendMessage` | config prop | Reads `request.input.structured_data` and echoes the picks. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-react-prompt-line-mentions-and-commands-custom-render
```

See [../README.md](../README.md) for the full setup walkthrough.
