# architecture.md — `@carbon/ai-chat` React/Lit boundary

Load this when working across the React/Lit boundary (custom-element host, shadow DOM, slot projection). Routine React or store work doesn't need it.

## The boundary

Pages mount `cds-aichat`, which React's `Chat` also renders. It renders `cds-aichat-container` in its shadow root, and the container renders the React app.

```
Chat (React) ─── renders ───→ cds-aichat (Lit)   ← host sizes it; float classes go here
                                light DOM: host content (slots, callback output)
                                    ↓ shadow root
                              cds-aichat-container (Lit)
                                light DOM: one forwarding <slot> per slot name
                                    ↓ shadow root
                              .cds-aichat--react-app  ← ChatAppEntry renders here
                                beside the app's own <slot> elements
```

`ChatContainer` and a page-level `cds-aichat-container` are the deprecated float pair: the container is outermost, its shell takes the float classes, and host content stays in its own light DOM. `cds-aichat-custom-element` aliases `cds-aichat`.

## How it works

1. **Tag names**: write tags as lowercase literals. For a `tagName` comparison, derive the uppercase form with `.toUpperCase()`. The build-time prefix commands replace lowercase `cds` text.
2. **Elements**: [cds-aichat.ts](../src/web-components/cds-aichat/cds-aichat.ts) passes the container its config, callbacks, renderer, `element` (itself), and `hostPlacement`, and owns the view-change props and the `cds-aichat--hidden` default. [cds-aichat-container.ts](../src/web-components/cds-aichat-container/cds-aichat-container.ts) adds writeable elements and bus handlers, then calls `onBeforeRender`. Private `register.ts` files register each class for the React entry without the standalone renderer, which imports `react-dom/client` (absent in React 17); each public `index.ts` registers and installs it.
3. **Startup**: the container owns it. It starts services, connects extension collectors, runs `onBeforeRender`, opens the render gate, and applies the initial view. Only then does it schedule `onAfterRender`. It also owns config updates, the resize and visibility listeners, and the live regions in its shadow root. React separately acknowledges the initial view commit before after-render can run. **Put new startup work here, not in React.**
4. **Renderer seam**: [react-renderer.ts](../src/web-components/shared/react-renderer.ts) defines `mount(target)` → `render(App, inputs)` / `unmount()`. The container loads `App` (`ChatAppEntry`) with the services, so startup logs a failed chunk load on every surface. The container uses the renderer it was given, else the installed default. With neither, it waits for the default. A mount keeps its renderer.
5. **Two renderers**: the public [index.ts](../src/web-components/cds-aichat/index.ts) installs one `createRoot` renderer for plain web-component hosts. **Import `react-dom/client` in [react-dom-renderer.ts](../src/web-components/shared/react-dom-renderer.ts) only**, and that module from web-component entries only. React [Chat](../src/react/Chat.tsx) and `ChatContainer` share [useChatHostElement](../src/react/useChatHostElement.tsx), which portals `ChatAppEntry` from the host's own root, keyed by mount. It sets the element's properties itself, not through `@lit/react`, whose server build sets none, so host context, events, and error boundaries reach the chat.
6. **Extension content**: portal hosts and writeable elements land in the outermost element's light DOM, where page CSS reaches them. The container places them through `hostPlacement`; `cds-aichat` adds a forwarding `<slot>` in the container per slot name, so the app's slots project them. **Append extension nodes through the placement, not to the inner container.** A slot whose host is gone shows its fallback again. The plain host service [extensionHosts.ts](../src/chat/services/extensionHosts.ts) owns these hosts for responses, both footer kinds, input nodes, and editor light-DOM content, along with their records and listeners. It connects [lightDomHosts.ts](../src/chat/services/lightDomHosts.ts), which owns the editor's light-DOM hosts and their observer. It keeps one host per slot and attaches it only while the chat is connected, the kind has a callback, and the view reported content.
7. **Slot callbacks**: the host service and its portal adapters serve both surfaces. The container creates and connects `ExtensionHosts` before before-render. `ChatAppEntry` receives that owner. The React wrapper supplies its request-footer flag before startup; web-component callbacks are checked live. The container adapts each web-component callback into a React render prop; its `HTMLElement` result goes into the slot host as is (`SlotHostPortal`). The adapters only render content and report it from layout effects. **Fix slot behavior in the host service, not in the adapters or Lit.**

## Mount cleanup

- **Invalidate the mount first.** A retired mount's `onBeforeRender` and `onAfterRender` calls are dropped: every `await` in startup rechecks that its mount is still the current one.
- **Release outer-host state on detach and on a new mount's before-render.** `cds-aichat` and the container remove their bus handlers from the old instance and clear slot state. The container also removes nodes it created. Caller-owned children stay.
- **Then shut down.** Release calls `ServiceManager.shutdown()`; a same-task move keeps the chat.

## When to work in each layer

Private native views in `src/chat/components/` render in light DOM inside the existing container shadow root. `NativeChatView` selects store and view-state values. It releases subscriptions on detach and sends render errors to the existing callback. Native owners now cover the home screen, header, launcher, input, and panels. React still wraps retained content. Consumer content stays in its existing tree.

`NativePanels` composes panel frames and their direct slots in light DOM, as the shell's direct `slot="panels"` child. The existing `PanelManager` owns rank, reactivation, and opener focus. Built-in loading, hydration, disclaimer, iframe, error, and confirmation bodies are native. Messages, response bodies and footers, citations, configured markdown, inline errors, and consumer content stay in the existing React tree through stable portal targets.

The existing `ExtensionHosts` owner keeps panel targets separate from its page-light-DOM extension hosts. Native views place panel targets inside the container's shadow root before React mounts their content. Later frame transitions wait for the matching retained content's layout commit; each frame preserves its initial open value and synchronous transition callbacks. The native views add no shadow root. Plain owners manage loading delays, iframe source lifetimes, and the disclaimer's read flag. Same-task moves preserve DOM and retained state; actual detach releases pending work.

Native targets can arrive after the first React commit. Retained content adapters hold the first commit signal in `ChatMountState` until content effects finish or an empty fallback commits. `ChatAppEntry` then reports the commit to the container. Keep this passive effect separate from panel layout commits and the container's listener-ready gate. React does not start services.

The native input owner keeps values, the editor handle, lazy extensions, drafts, pending Stop state, uploads, and controls in private `ChatInput`. It renders in the existing shadow root as the shell's direct `slot="input"` child. `AppShell` retains React normalization and messages. `ShellLifecycle` supplies input callbacks. The private Stop command owns Stop effects. Each chat has one `ExtensionHosts.autocompleteContent` owner. `AutocompleteContentAdapter` keeps custom lists in the consumer React tree through stable targets. Content adapters use the existing root and provider. Startup, the listener-ready gate, and React's commit acknowledgment stay separate.

| Owner | Remaining responsibility |
| --- | --- |
| Container and renderer seam | Registration, shadow DOM, slots, startup, listener gate, renderer choice, cleanup, live regions |
| `ChatShell` / `ShellLifecycle` | Native state, DOM callbacks, focus, sizing, subscriptions, resource cleanup |
| `NativePanels` and native panel bodies | Native frames, slots, hydration, loading, disclaimer, iframe, error, confirmation |
| `AppShell` / `AppShellPanels` and `ChatAppEntry` | React content, messages, response bodies and footers, citations, markdown, inline errors, portals, commit signal |
| `Chat`, deprecated `ChatContainer`, `useChatHostElement` | Public props, host context, events, consumer React root |

This package still requires React. React 17, 18, and 19 remain supported. A future React-optional milestone must replace the message renderer and configured Markdown, citation, error, and consumer content paths. It also needs a host contract for content that does not use React. This milestone keeps SDK exports, host names, and service shutdown unchanged.

## Panel content handshake

```mermaid
sequenceDiagram
  participant P as AppShellPanels (React)
  participant V as ChatMountState
  participant S as ChatShell, NativePanels
  participant H as ExtensionHosts
  participant E as ChatAppEntry
  P->>V: holdInitialReactCommit()
  P->>S: onRevision(parts) sets contentRevision
  S->>H: preparePanelContent, then markPanelContentPlaced
  H-->>P: snapshot of requests
  P->>H: portal content, then commitPanelContent
  H-->>S: frames open once all commit
  P->>V: release once native panels commit
  V-->>E: whenInitialReactCommitReady
  E->>E: onInitialViewCommitted (after-render may run)
```

The revision is React's `parts` object; a request counts only for it, while its targets stay connected. `AppShell` and `CatastrophicErrorPanel` also hold the initial commit.

## Lifetime guards

| Guard | Owner | Protects |
| --- | --- | --- |
| `current` / `isCurrent()` | `cds-aichat-container` | `boot()` awaits and host callbacks |
| Microtask release on disconnect | Container, `cds-aichat`, `ChatShell` | The chat through a same-task move |
| `generation` | `NativeChatView` | Deferred work and error reports |
| `lifetime` | `ChatShell` | `whenReady()` waits |
| `targetGeneration` | `ChatShell` | Message commits for old layout targets |
| `generation` | `ShellLifecycle` | Queued ready focus and frame callbacks |
| Current request per panel | `ExtensionHosts` | Stale placement and commits |
| `lifetime`, `draftGeneration` | `ChatInput` | Handle and draft work |
| `initialReactGeneration` | `ChatMountState` | The queued initial-commit check |

## The view attach

`boot()` creates the chat, then [`attachMountView`](../src/chat/utils/attachMountView.ts) adds what lives only while a view is mounted: `ChatMountState` (with the host element), the theme watcher, view ports, `ExtensionHosts`, window listeners, and the announcer region. `detach` removes them in release's order. Services hold no DOM; `ChatInstance` holds the writeable elements. `ShellLifecycle` publishes the shell's handles (`mainWindow`, `appWindow`, `ariaAnnouncer`, the input) to `ChatMountState`; the ports read them on each call.

## Debugging across the boundary

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Web component never renders | No renderer: the page loaded the React entry but not the web-component entry | Import `@carbon/ai-chat/es/web-components/cds-aichat/index.js`; waiting hosts wake when it loads |
| Slot content not projecting | Host appended to the wrong element, or the app renders no slot by that name | Append to `cds-aichat` (a page-level container: the container) and check the host's `assignedSlot` |
| Fallback text hidden | A host node is still assigned to the slot | Remove the host node; the slot falls back to its own children |

## Related guidance

- [packages/ai-chat/AGENTS.md](../AGENTS.md) — package overview
- [services.md](services.md) — service lifecycle and shutdown
- [packages/ai-chat-components/AGENTS.md](../../ai-chat-components/AGENTS.md) — Lit component authoring
