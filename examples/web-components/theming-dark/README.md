# Theming / Dark theme

Lit web-component integration of `@carbon/ai-chat` on a page that loads no Carbon CSS, themed dark by writing Carbon's g100 tokens on `:root`.

## What this example shows

- Writing Carbon's g100 theme as `--cds-*` custom properties on `:root`, with no Carbon component CSS, reset, grid, or type styles on the page.
- Registering Carbon's button, notification, and tag token groups, so those pieces of the chat use dark values too.
- Rendering a dark chat with no theme set in the chat config.
- Styling the host page's body and header from the same tokens, so the page and the chat match.

## When to use this pattern

- Your page doesn't use Carbon, and you want the chat in a dark Carbon theme.
- You want your own page chrome to share the chat's background, text, and border colors.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `<cds-aichat-custom-element>` | custom element | Hosts the chat UI at the size of its CSS box. |
| `messaging.customSendMessage` | property | Mock backend. |
| `layout.showFrame` | property | Disables the built-in frame. |
| `openChatByDefault` | property | Opens the chat on mount. |
| `theme.theme()` | `@carbon/styles` Sass mixin | Writes a theme map as `--cds-*` custom properties. |
| `themes.$g100` | `@carbon/styles` Sass map | The dark theme's tokens. |
| `theme.add-component-tokens()` | `@carbon/styles` Sass mixin | Registers a component token group, so `theme.theme()` writes it for the active theme. |
| `$button-tokens`, `$notification-tokens`, `$tag-tokens` | `@carbon/styles` Sass maps | The button, notification, and tag token groups. |

## The token layer

`src/styles.scss` is the only Carbon CSS on the page. `src/main.ts` imports it into the document, not into a shadow root, so the tokens land on the page's `:root`. It uses `@carbon/styles/scss/theme` and `@carbon/styles/scss/themes`, which write custom properties and nothing else, and it writes `themes.$g100` on `:root`. The chat, inside its shadow root, inherits every `--cds-*` property from there.

The g100 map holds the base tokens. Buttons, notifications, and tags read component tokens that live outside it, in `$button-tokens`, `$notification-tokens`, and `$tag-tokens`. Registering each group with `theme.add-component-tokens()` before calling `theme.theme()` writes their g100 values too. Without that, a tertiary button in the chat keeps its white-theme blue.

The tokens sit on `:root`, not on a wrapper around the chat. The chat reads the document root to decide whether the page is light or dark, and picks its illustrations from that. Dark tokens on a wrapper would leave it on light.

The host page reads the same tokens: the body uses `--cds-background` and `--cds-text-primary`, and the header in `<my-app>`'s shadow root uses `--cds-chat-shell-background` and `--cds-border-subtle-01`, the same tokens the chat's own header uses.

The page also loads IBM Plex Sans from a stylesheet link. That's a font file, not Carbon CSS. Without it the chat renders in the system font.

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-theming-dark
```

See [../README.md](../README.md) for the full setup walkthrough.
