# History saved by a 1.x chat

Three transcripts of one conversation, each saved the way a 1.x host could save it. The 2.0 history tests load them to show the chat reads real 1.x output.

| File | Capture point | What it keeps |
| --- | --- | --- |
| `state-messages.json` | A `state.messages` snapshot at the end of the conversation | Every message, including the chat's own "Request cancelled" note and its `inline_error` for the failed silent send. No `ui_state_internal`. |
| `receive.json` | A handler on `send` and `receive`, registered after the chat opened | Each request and reply with `ui_state_internal`. No chat-written notes, and no welcome request or reply, which went out before the handler was registered. |
| `backend.json` | The mock backend's own record: each request it got and each reply it wrote, in order | No `id` or `request_id` on any message, and a `time` the backend chose. |

Each file is a `HistoryItem[]` array. For the first two, `time` is the message's `history.timestamp` as an ISO string, which is what a host returns from `customLoadHistory`.

## Provenance

- Version: `@carbon/ai-chat` 1.26.0, tag `v1.26.0`, commit `bee2eb57f3d6facc91a56e2b32b9c05f1725b14a` (on `release/v1.26.0`).
- Captured on 2026-12-16 in a worktree at that tag, after `npm install && npm run aiChat:build`.
- A throwaway Jest spec under the package's Jest config (jsdom) mounted the 1.x `ChatContainer` with a mock `customSendMessage`. The spec isn't kept.

## Steps

1. The mock backend answered the welcome request with text and an option. The spec selected the first option the way the 1.x option component does.
2. The spec sent "Connect me". The backend replied with a `system` item, `variant: 'agent'`, alone in its response, and a host field `my_ref: 'abc'`. A second reply with no `request_id` held a `variant: 'default'` note. The agent note is host-sent: 1.x 1.26.0 and later never write `'agent'` themselves.
3. It sent "Book a time" (a top-level `date` item, then a card with a `date` in its `body`), "Think" (a `pause` item), "Thread" (`thread_id: 'main'` and `parent_thread_id`), and "Panel" (a `show_panel` button with `panel.ai_enabled`). The "Billing" reply carries `message_options.chain_of_thought`.
4. It sent "Stop me" and stopped it before a reply, which added the "Request cancelled" note. Then it sent "Silent fail" with `silent: true`, which the backend rejected, and the chat added an `inline_error`.
5. It wrote `state.messages` and every `send` and `receive` payload, each through `JSON.stringify`.
6. For `backend.json` it took the requests the backend got and the replies it wrote, removed `id` and `request_id` from each, and loaded them back through 1.x's `customLoadHistory` in a second chat. `onError` wasn't called. `console.error` printed 1.x's own notice that a card doesn't support `date` in its `body`, and a jsdom-only layout error (`getClientRects`).
