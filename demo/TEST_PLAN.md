# Carbon AI Chat - Manual Testing Plan

## Goals

We should be looking for what here can can automate, and as we do, we can remove it from this list.

Automated upload checks: `packages/ai-chat/src/chat/__tests__/inputActionsUpload.test.tsx` and `config/upload.contract.test.ts` beside it cover file selection, pending state, upload limits, and completed-file removal. They check that Remove stays usable while an upload is pending. `tests/file-upload-styles.spec.ts` checks chip styles under strict CSP, and components' `file-upload-item.browser.test.ts` checks sheet ownership through moves and updates.

## Testing Tracks

### Track 1: Core Configuration & Instance Control

**Focus:** Test PublicConfig and ChatInstance methods NOT available through demo UI.

#### Demo UI Available Features (Test Normally)

- Theme switching, layout config, direction switching (LTR/RTL)
- Header and homescreen configuration
- Demo launcher: the built-in launcher is off in every layout. The float and fullscreen layouts render the demo's own `cds-aichat-launcher` (test id `demo_launcher`), and the sidebar opens from the demo header. The launcher appears only once the chat has rendered. Tab reaches it with a visible focus ring, Enter opens the chat, and it stays hidden, and out of the accessibility tree, while the chat is open. In the float layout, closing plays the close animation and the launcher returns; with reduced motion on, both skip the animation. `tests/smoke.spec.ts` covers open, hide, and return in both frameworks.
- Host compatibility page (`host-compatibility.html?surface=`): `react-chat` and `wc-chat` mount `Chat` and `cds-aichat`. `react-container`, `react-custom`, `wc-container`, and `wc-custom` mount the deprecated names, so the aliases stay covered. `tests/react-host-compatibility.spec.ts` boots all six.
- Launcher: keyboard open/dismiss, unread labels, live avatar config, reduced motion, and missing animation events, on the React host (float, LTR) and the web-component host (float, RTL) (`packages/ai-chat/src/chat/__tests__/view/nativeLauncher.browser.test.tsx`).
- Header menus: arrow keys, Escape focus return, and AI-label keyboard access, on the React host (float, LTR) and the web-component host (sidebar, RTL) (`packages/ai-chat/src/chat/components/header/__tests__/headerMenuFocus.browser.test.ts`).
- Native panel frames: direct slot chains, custom event order, option reset, focus/reactivation, retained DOM/React state, and response, citation, and mobile-history openings on both hosts (`packages/ai-chat/src/chat/__tests__/panels/panelComposition.browser.test.tsx`).
- Native autocomplete fixture: delayed list readiness, keyboard selection, retained React context and state, root replacement, borrowed elements, two chats, direct slots, editor focus, and narrow/wide height caps (`packages/ai-chat/src/chat/__tests__/input/nativeAutocomplete.browser.test.tsx`). The production input uses the same native autocomplete owner.
- Home starters and return actions: mouse and keyboard paths, input focus, narrow RTL layout, and both host paths (`packages/ai-chat/src/chat/__tests__/panels/homeScreenNavigation.browser.test.ts`).
- Chat instance controls (focus, scroll, input visibility, restart)
- Native shell lifecycle: phone viewport resize, same-parent moves with retained message/input and live regions, mobile programmatic-focus suppression, user focus, and close/reopen on both hosts (`packages/ai-chat/src/chat/__tests__/view/mobileShell.phone.browser.test.tsx`).
- Remount behavior: under **Chat Configuration → Lifecycle**, pick **Reuse the chat**, send a message, connect to an agent, then select **Remount the chat**. The new chat element keeps the transcript and the agent chat. With **New chat (default)**, a remount starts over; check that by hand. The reuse case runs on both hosts in `tests/remount-reuse.spec.ts`.
- Slots, layout frame/content width settings
- Writeable elements, layout frame/content width settings
- Input "Expanded layout" toggle: editor fills its own full-width row; message actions + send control drop to a second row (actions to the start, send to the end); with the "Additional actions menu" enabled the `input.actions` render inline as icon buttons instead of in the "+" popover, and collapse into a "more" (⋯) overflow menu when the row is too narrow to fit them all (narrow the window / use a small layout to verify; confirm the hidden actions are reachable and fire from the menu). Verify non-expanded is unchanged and that toggling live reflows correctly (incl. RTL).
- Native input actions: compact keyboard menus, disabled controls, links, fixed actions and responsive overflow; late prompt slots, consumer identity, focus, and 32px occupied layout on both hosts (`packages/ai-chat/src/chat/__tests__/input/nativeInputActions.browser.test.tsx`).
- Built-in native input: check direct slots, Enter and Shift+Enter, public editor upgrades with selection, retained custom nodes, disabled textarea/rich focus, cleared and restored default placeholders, resumed editing, and concurrent length/upload live regions through both hosts (`packages/ai-chat/src/chat/__tests__/input/nativeInput.browser.test.ts`).
- Writeable element `promptLineActionsEnd`: its slotted content (the green swatch in the demo) appears only when the input "Expanded layout" toggle is on; it is absent in the default compact layout.
- Input "@mentions" / "/commands" toggles: enable one (or both) and reload — confirm the toggle stays "Enable" (query-string round-trip re-injects the callbacks). With "@mentions" on, type `@` anywhere in the message and pick a suggestion — confirm a chip renders. With "/commands" on, type `/` at the start of a line and pick a suggestion — confirm a chip renders; typing `/` mid-message should NOT open the picker. Delete a chip before sending and confirm it doesn't show up in the echoed response. Send a message with a mention/command chip and confirm the mock backend echoes the mention/command names in a text message before the normal canned response for the typed text, and the browser console shows no errors.

#### Carbon v12 menus and registration

Test both React and web-component hosts in light/dark themes and LTR/RTL.

- [ ] Open the header menu, a history item menu, and a toolbar menu forced to overflow by a narrow width.
- [ ] Use Up/Down to reach the first and last items. Escape closes each menu and returns focus to its trigger.
- [ ] Activate items with Enter and Space. Disabled items do nothing; danger items and separate dividers remain visible.
- [ ] Confirm iconless items have no icon gutter. Check menus near every viewport edge.
- [ ] Open the header AI label. Its tooltip and details remain visible and keyboard reachable.
- [ ] Use VoiceOver and NVDA to check item names, disabled/danger states, menu opening, and focus return.
- [ ] Run `npm test -- tests/carbon-registration.spec.ts` from `demo/` after a fresh package build. Each page imports one entry.
- [ ] Check the normal entries and generated prefixed entries in packed consumers. Generated tags use `acme-*`, and no `cds-*` tag renders.

The demo builds these test entries with the public prefix CLI before `npm run build` and `npm start`. If a package watcher rebuilds the components, run `npm run generate:carbon-registration` in `demo/` to refresh the prefixed test pages.

Menu links use the activation helper. They lack native anchor behavior, such as modifier-click and an "open link" context menu. Track that limitation in [#2317](https://github.com/carbon-design-system/carbon-ai-chat/issues/2317).

#### setChatConfig Testing (Use `window.setChatConfig()`)

- [ ] **Error handling:** `onError: (data) => console.log(data)`
- [ ] **Focus behavior:** `shouldTakeFocusIfOpensAutomatically: true`
- [ ] **HTML sanitization:** `shouldSanitizeHTML: false`
- [ ] **Namespace:** `namespace: "test1"` vs `"test2"`
- [ ] **Assistant name:** `assistantName: "My Assistant"`
- [ ] **Locale:** `locale: "es"`
- [ ] **Custom strings:** `strings: { welcome: "Custom welcome" }`
- [ ] **Message timeout:** `messaging.messageTimeoutSecs: 5`
- [ ] **Loading indicators:** `messaging.messageLoadingIndicatorTimeoutSecs: 1`
- [ ] **Skip welcome:** `messaging.skipWelcome: true`
- [ ] **Custom CSS properties:** `layout.customProperties: { height: "300px" }`

#### ChatInstance Methods (Use `window.chatInstance`)

- [ ] **Event handling:** `instance.on({type: 'send', handler: console.log})`
- [ ] **Messaging:** `instance.messaging.sendMessage('test')`
- [ ] **Custom load history:** Test with examples/history project
- [ ] **Scroll to message:** `instance.scrollToMessage('msg-id')`
- [ ] **Session management:** `instance.destroySession()`
- [ ] **State access:** `instance.getState()`
- [ ] **Custom panels:** `instance.customPanels`

#### Built-in panel bodies

Repeat in React and web-component modes, including RTL and a dark theme. Automated cases live in `packages/ai-chat/src/chat/__tests__/panels/panelBodies.browser.test.tsx`.

- [ ] **Disclaimer:** Use long HTML. Accept stays disabled until the text reaches the bottom. Use the keyboard to accept.
- [ ] **Iframe:** Open an iframe response. Change its title without reloading it. Change its source and confirm fresh content.
- [ ] **Error:** Call `updateCatastrophicErrorPanel` with markdown text. Change the title, text, retry flag, and locale while open.
- [ ] **Prompts:** Request screen sharing through the mock service desk. Check footer focus, Escape, and both actions. Cover it with a higher-priority error, then close the error.
- [ ] **Speech:** With a screen reader, check loading and prompt notices. A prompt that becomes active again must not speak twice.

#### Stream completion reading position

- [ ] In chunk mode and `?useUpsertMessage`, stream a long text answer. Scroll down a little (about 30px), then farther (about 200px). At completion, the same text stays at the same viewport offset; the chat does not move to the bottom.
- [ ] Repeat with `complete_item` before `final_response`, a final response with a second item, and delayed final rows. Check the frames around completion for a jump or surplus blank space. The scroll-down button reflects remaining text.
- [ ] Scroll back up with the wheel or Page Up during completion. The newer position stays. Keep focus on the same history handle or input control and check keyboard scrolling.
- [ ] Leave one stream untouched, stop another, then restart. Request pins and Stop behavior still work. Repeat in Safari and record the version.

### Track 2: Message Response Types

**Focus:** Test all message types from demo dropdown.

#### Test All Response Types

- [ ] **audio**
- [ ] **button**
- [ ] **card**
- [ ] **carousel**
- [ ] **code**
- [ ] **code (stream)**
- [ ] **conversational search**
- [ ] **conversational search (stream)**
- [ ] **date**
- [ ] **grid**
- [ ] **human agent**
- [ ] **iframe**
- [ ] **inline error**
- [ ] **image**
- [ ] **unordered list**
- [ ] **option list**
- [ ] **ordered list**
- [ ] **table**
- [ ] **table (stream)**
- [ ] **text**
- [ ] **text (stream)**
- [ ] **text with feedback**
- [ ] **text with feedback (stream)**
- [ ] **text from watsonx agent**
- [ ] **text from third party human**
- [ ] **text from third party bot**
- [ ] **text (stream) from third party bot**
- [ ] **text with chain of thought**
- [ ] **text (stream) with chain of thought**
- [ ] **html**
- [ ] **html (stream)**
- [ ] **user_defined**
- [ ] **user_defined (stream)**
- [ ] **video**

#### Choice selection display and state

Run the option-list and button fixtures in both frameworks (React and web component).

- [ ] **Option buttons:** Select the default, input-text, missing-label, and missing-input choices. The control remains label-first, while the transcript uses the configured display text and fallback. A silent choice shows no user bubble but still becomes selected and disabled.
- [ ] **Dropdown:** Repeat the option checks with the dropdown fixture. Choices with duplicate outbound text remain independently selectable, and exactly one choice is restored after reload.
- [ ] **Post-back buttons:** Check top-level, body, and footer post-backs, including the standard footer button. Before selection, the focusable button exposes `aria-pressed="false"`; afterward it exposes `aria-pressed="true"`, is disabled, and has the non-color outline. A generally disabled but unselected button remains `aria-pressed="false"` without the selected outline.
- [ ] **Keyboard and focus:** Reach every choice with Tab, activate buttons with Enter and Space, and operate the dropdown with arrow keys and Enter. After activation, focus returns to the message input.
- [ ] **Reload:** Reload or restore history after choosing each fixture. The same option or post-back is selected using the stored transcript label, including nested body/footer buttons, with no more than one selected control.
- [ ] **Send failure:** Force the host send handler to reject. Visible and silent choices remain selected and disabled; the selection is not rolled back.
- [ ] **Screen reader:** Confirm the accessible control name stays label-first and the post-back pressed state changes from false to true. Confirm the selected outline remains visible in high-contrast mode.

#### Replies after restart

Compare the [upstream main demo](https://carbon-design-system.github.io/carbon-ai-chat/demo/) with the local demo at `http://localhost:3001/`.

1. Dismiss the cookie banner and open the chat if needed.
2. Expand **Chat instance methods** in the sidebar. Find **Restart conversation** before sending.
3. Send `text (consecutive responses)` and click **Restart conversation** within three seconds.
4. Wait five seconds. On upstream main, two old replies starting “We'd love to hear your thoughts on Carbon!” appear. On this branch, neither appears.
5. Send `table (stream)`. Wait for the table to finish, then send `text`. Both replies should complete normally.
6. Reload and send `text (consecutive responses)` without restarting. Both replies should appear after about four seconds.
7. Send `text (stream)` and press **Stop response** while it streams. The partial reply should remain and the stop button should disappear.

The demo echoes the original `request.id` in every reply, including each stream chunk. The delayed command keeps its timers after restart so this check exercises late delivery.

#### Message footers

Run each in both frameworks (React and web component).

Both footers follow the **Slot visibility** dropdown, so set it to "Show slots" first.

- [ ] **Both directions:** send any message; a green box naming `renderCustomRequestFooter` appears beneath your message, and one naming `renderCustomMessageFooter` appears beneath the reply.
- [ ] **Streamed reply:** send "text (stream)"; the reply's green box appears once the stream finishes.
- [ ] **Restored conversation:** open a conversation from the history panel; both your messages and the replies carry green boxes.
- [ ] **Attachment-only message:** send a message with a file and no text; no footer appears beneath it.
- [ ] **Slots hidden:** switch to "Hide slots" with footers on screen; every green box goes away. Your messages lose the extra height; replies that arrived with the slots shown keep a small gap until the page reloads, and replies sent afterward have none.
- [ ] **Restart:** restart the conversation and confirm no footer content is left behind.

#### Markdown custom renderers

Set **Chat Configuration → Markdown → Table rendering** to `customRenderers.table` in the sidebar (or deep-link it: append `markdownCustomRenderers` to the `settings` query param), then send **table**.

- [ ] The table renders as the demo's own "Custom table: N columns, M rows" node instead of the Carbon table, in all four container shapes (react/web-component × float/fullscreen).
- [ ] That node is a child of the outermost chat element, not of the markdown element inside the shadow root — check in devtools. The tree that element sits in differs by shape: the document for the React ones, `<demo-app>`'s shadow root for the web-component ones. Add a rule to that root and confirm it reaches the node.
- [ ] Send **table (stream)** and confirm one node is reused as chunks arrive, rather than a new one per chunk.

#### Send mode (`?useUpsertMessage`)

The mock backend uses `addMessage` / `addMessageChunk` by default. Add `?useUpsertMessage` on a pre-release build to use `upsertMessage`. The mode helper is `src/customSendMessage/sendResponse.ts`.

The flag works on localhost, 127.0.0.1, ::1, and paths under `/tag/next/` or `/tag/alpha/`. These builds show **Chat Configuration → Messaging → Use upsertMessage**. The checkbox sets or clears the flag and reloads the page. Published `/tag/latest/` and `/version/…` pages and root Netlify preview URLs ignore the flag and hide the checkbox. Use localhost to test native upserts from a PR checkout.

When stopping `text (stream)` in either mode, keep the partial answer and show only **Response stopped**, without an extra **Request cancelled** notice. Stopping before any response arrives still shows **Request cancelled**.

Three Playwright projects cover send mode:

- `chromium` and `firefox` cover the default mode.
- `chromium-upsert-message` adds the flag. It skips `react-host-compatibility.spec.ts`, which calls `addMessage` directly.

Set `PORT` when another demo is running, for example `PORT=3101 npm test` from `demo/`.

`send-response.spec.ts` checks API calls and the environment gate. Its checkbox case runs in `chromium` and checks that URL settings and the hash survive both toggles.

Run these in both modes:

- [ ] Stream text, reasoning steps and trace, and chain of thought.
- [ ] Send **table (stream)** and confirm the custom renderer node is reused as chunks arrive.
- [ ] Send **user_defined (stream)** and **conversational search (stream)**.
- [ ] Send **text (stream early resolve)** with "Show stop button immediately" on.
- [ ] Stop a stream partway: the message settles and the stop button goes away.
- [ ] `packages/ai-chat/src/chat/__tests__/messaging/stopStreamingCancellable.browser.test.ts` and `stopStreamingCancellable.test.ts` beside it cover both send modes. When `cancellable` changes from `true` to `false`, Stop stays visible but disabled. An omitted value leaves it disabled; `true` enables it again. Disabled Stop ignores clicks, Enter, and Space. A completed stream hides it.
- [ ] **card (stream)** and **carousel (stream)**: these entries only appear when `?useUpsertMessage` is set, alphabetically beside their non-streaming versions. The card's body and footer appear before the stream ends; carousel cards arrive one at a time.
- [ ] After **carousel (stream)** ends, Next reaches all three cards and the count advances from "1 / 3" to "3 / 3".
- [ ] The request stays pinned through carousel initialization and stream completion, including with conversation history. Check each frame for jumps. Automated in `packages/ai-chat/src/chat/__tests__/view/carouselAutoScroll.browser.test.ts`, with auto-scroll through resizes, streams, and completion in `autoScrollResize.browser.test.ts` beside it.
- [ ] Both side borders stay visible on every carousel card.
- [ ] As each carousel card arrives, the first card stays visible and the new card does not flash below it before joining the carousel.
- [ ] With VoiceOver, both modes announce the same things.

#### Auto-scroll after content resizes

- [ ] After **user_defined (stream)** completes, grow and shrink its custom content. The request stays pinned; scrolling away stops re-pinning.
- [ ] Resize older content above the latest request. The latest request stays at the same viewport offset.
- [ ] Stream text, reasoning steps, and code. Expand and collapse reasoning steps; the request stays pinned.

#### Inline markdown regression coverage

CI checks native copy/paste and word selection in core markdown and structured sent messages. The tests cover all four surfaces in Chromium, Firefox, and WebKit. Structured fallback text also keeps its blank lines.

### Track 3: Mobile & Non-Chrome Browser Support

**Focus:** Smoke testing across browsers, emphasis on mobile.

**REQUIREMENT: Need iPhone and Android device access.**

#### Desktop Browser Smoke Tests

Test text (stream), html (stream), audio, video message types in:

- [ ] **Firefox:** Basic functionality, theme switching, responsiveness
- [ ] **Safari:** Basic functionality, theme switching, responsiveness
- [ ] **Edge:** Basic functionality, theme switching, responsiveness

#### Mobile Testing (Primary Focus)

**iOS Safari (iPhone required):**

- [ ] **Touch interactions:** Tap to send, touch scrolling, pinch zoom, button feedback
- [ ] **Virtual keyboard:** Appearance/dismissal, focus behavior, viewport adjustment, auto-scroll
- [ ] **Layout adaptation:** Portrait/landscape, different screen sizes, responsive headers/messages
- [ ] **Performance:** Scroll performance, animation smoothness, memory usage

**Chrome Mobile (Android required):**

- [ ] **Touch interactions:** Same as iOS Safari
- [ ] **Virtual keyboard:** Same as iOS Safari
- [ ] **Layout adaptation:** Different Android screen sizes/densities
- [ ] **Performance:** Same as iOS Safari

#### Mobile-Specific Features

- [ ] **Accessibility:** Voice input, high contrast mode
- [ ] **Network handling:** Slow connections, offline/online transitions, retry mechanisms
- [ ] **App behavior:** Full-screen mode, background/foreground transitions, session persistence

### Track 4: Human Agent Integration and Accessibility

**Focus:** Test human agent functionality using mockServiceDesk.

#### ServiceDesk Configuration (`window.setChatConfig()`)

- [ ] **Basic integration:** Configure serviceDeskFactory with mockServiceDesk
- [ ] **Factory parameters:** Verify ServiceDeskFactoryParameters passed correctly
- [ ] **Service desk instance:** Verify ServiceDesk instance creation
- [ ] **Multiple configurations:** Test switching between different configs

#### MockServiceDesk Testing

**Connection scenarios (via mockServiceDesk.mockState):**

- [ ] **ConnectInfoType.LINE:** Queue position display (30 → 2 → 1)
- [ ] **ConnectInfoType.MINUTES:** Wait time display (30min → 2min → 1min)
- [ ] **ConnectInfoType.MESSAGE:** Custom message sequence (plane → train → car)
- [ ] **ConnectInfoType.NONE:** No connection info
- [ ] **ConnectInfoType.CONNECTING_ERROR:** Connection error handling
- [ ] **ConnectInfoType.THROW_ERROR:** Error throwing during connection
- [ ] **connectDelayFactor:** Test delay multipliers (0, 1, 2)
- [ ] **agentAvailabilityDelay:** Test availability check delays
- [ ] **agentAvailability:** Test true/false availability states

#### Agent Interaction Testing

Send messages to agents and test responses:

- [ ] **"help"** - Display help menu
- [ ] **"text"** - Standard agent response
- [ ] **"someone else"** - Agent transfer (Shepard → Garrus → Legion → Empty)
- [ ] **"multiple"** - Multiple response items
- [ ] **"leave"** - Agent leaving chat
- [ ] **"markdown"** - Markdown content
- [ ] **"upload"** - File upload capability
  - `packages/ai-chat/src/chat/__tests__/inputActionsUpload.test.tsx`: select a file through compact and expanded actions; check pending state, limits, completion, and removal.
- [ ] **"message throw"** - Message sending errors
- [ ] **"video"** - Video response from agent
- [ ] **"custom"** - Custom user-defined response
- [ ] **"hang"** - Unresponsive message scenario

#### Agent Profiles

- [ ] **Shepard (default):** Standard agent profile
- [ ] **Garrus:** Agent transfer and profile switching
- [ ] **Legion:** Third agent transfer
- [ ] **Empty profile:** Agent with no name/ID

#### File Upload Testing

- [ ] **Upload capabilities:** allowFileUploads, allowMultipleFileUploads, allowedFileUploadTypes
- [ ] **File validation:** .png acceptance, other file rejections
- [ ] **Upload progress:** Status updates
- [ ] **Error handling:** Files starting with "A" errors
- [ ] **Multiple files:** Multiple file selection

#### Advanced Agent Features

- [ ] **Agent typing indicators:** agentTyping() callbacks
- [ ] **Agent read messages:** agentReadMessages() callbacks
- [ ] **Screen sharing:** screenShareRequest() and screenShareStop()
- [ ] **Connection state:** setErrorStatus() for disconnection
- [ ] **Agent suspension:** updateIsSuspended() functionality
- [ ] **Agent availability:** areAnyAgentsOnline() responses
- [ ] **Reconnection:** reconnect() functionality
- [ ] **Chat ending:** agentEndedChat() scenarios

#### Human Agent State Management

Verify using `window.chatInstance.getState().humanAgent`:

- [ ] **Connection states:** isConnecting, isConnected status
- [ ] **Agent information:** Current agent profile details
- [ ] **Service desk info:** Service desk name and configuration
- [ ] **Suspension state:** isSuspended status tracking

#### Service Desk Error Scenarios

- [ ] **No service desk configured:** Test connect_to_agent without serviceDeskFactory
- [ ] **Service desk creation failure:** Test factory throwing errors
- [ ] **Connection timeouts:** Test connection timeout handling
- [ ] **Agent disconnection:** Test unexpected agent disconnection
- [ ] **Message sending failures:** Test message delivery failures

#### Accessibility Testing

**REQUIREMENT: Use IBM Equal Access Accessibility Checker in Chrome**

- [ ] **IBM Equal Access Checker:** Run full scan in various states (open, closed, with messages)
- [ ] **Keyboard navigation:** Tab, Enter, Space, Arrow keys
- [ ] **Focus management:** Proper focus trapping and movement
- [ ] **High contrast mode:** Visibility and usability
- [ ] **ARIA labels:** Verify proper labels and descriptions

### IBM Equal Access Setup

1. Install [IBM Equal Access Accessibility Checker](https://www.ibm.com/able/toolkit/tools/#develop) Chrome extension
2. Open Chrome DevTools (F12) → "IBM Equal Access" tab
3. Run scan on chat interface in various states
4. Document violations with severity levels
