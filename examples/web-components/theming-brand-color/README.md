# Theming / Brand color override

Lit web-component integration of `@carbon/ai-chat` on a page that loads no Carbon CSS, with Carbon's blue brand color replaced by purple across every brand token.

## What this example shows

- Starting from Carbon's white theme and merging in overrides, so every token the overrides don't name keeps its white-theme value.
- Moving every blue brand token to the purple step at the same position, so contrast stays the same.
- Putting the button component tokens in the theme map, so primary and tertiary buttons use the brand color.
- Showing the brand color on focus rings, links, buttons, the send icon, and the AI surfaces, with no theme set in the chat config.
- Leaving the blue status, tag, and code-syntax colors alone, since they carry meaning rather than brand.

## When to use this pattern

- Your page doesn't use Carbon, and you want the chat in your brand color instead of Carbon blue.
- You need a full list of the tokens that carry Carbon's brand color, so none stays blue.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `<cds-aichat-custom-element>` | custom element | Hosts the chat UI at the size of its CSS box. |
| `messaging.customSendMessage` | property | Mock backend; `brand` returns a reply with a link and two buttons. |
| `layout.showFrame` | property | Disables the built-in frame. |
| `openChatByDefault` | property | Opens the chat on mount. |
| `MessageResponseTypes.BUTTON` | `@carbon/ai-chat` enum | Adds the primary and tertiary buttons to the brand reply. |
| `CHAT_BUTTON_KIND` | `@carbon/ai-chat` enum | Sets the second button to tertiary. |
| `ButtonItemType` | `@carbon/ai-chat` enum | Makes each button send a message back. |
| `theme.theme()` | `@carbon/styles` Sass mixin | Writes a theme map as `--cds-*` custom properties. |
| `themes.$white` | `@carbon/styles` Sass map | The base the overrides merge into. |
| `colors.$purple-*` | `@carbon/styles` Sass variables | The purple ramp the brand tokens move to. |

## The token layer

`src/styles.scss` is the only Carbon CSS on the page. `src/main.ts` imports it into the document, not into a shadow root, so the tokens land on the page's `:root`. It uses `@carbon/styles/scss/theme`, `@carbon/styles/scss/themes`, and `@carbon/styles/scss/colors`, which write custom properties and nothing else. It merges `$brand-overrides` into `themes.$white` and writes the result on `:root`. The chat, inside its shadow root, inherits every `--cds-*` property from there.

Each blue token moves to the purple step at the same position: blue-60 to purple-60, blue-60-hover to purple-60-hover, and a translucent blue to the same purple at the same alpha. A few AI tints sit between steps, and they move to the nearest purple step.

| Group | Tokens moved to purple |
| --- | --- |
| Interactive and focus | `interactive`, `focus`, `border-interactive`, `icon-interactive`, `background-brand`, `highlight` |
| Links | `link-primary`, `link-primary-hover`, `link-secondary`, `link-inverse`, `link-inverse-hover` |
| Chat | `chat-avatar-user`, `chat-button`, `chat-button-text-hover` |
| AI surfaces | `ai-aura-hover-background`, `ai-aura-hover-start`, `ai-aura-start`, `ai-aura-start-sm`, `ai-border-end`, `ai-border-start`, `ai-border-strong`, `ai-drop-shadow`, `ai-inner-shadow`, `ai-overlay`, `ai-popover-caret-bottom`, `ai-popover-caret-bottom-background`, `ai-popover-caret-bottom-background-actions`, `ai-popover-caret-center`, `ai-popover-shadow-outer-01`, `ai-skeleton-background`, `ai-skeleton-element-background` |
| Buttons | `button-primary`, `button-primary-hover`, `button-primary-active`, `button-tertiary`, `button-tertiary-hover`, `button-tertiary-active` |

These stay blue: `support-info`, `support-info-inverse`, `notification-background-info`, `status-blue`, `tag-background-blue`, `tag-border-blue`, `tag-color-blue`, `tag-hover-blue`, and the twelve `syntax-*` tokens. They are semantic colors, not brand colors: an info status, a tag the author chose to color blue, and code highlighting.

The button tokens are component tokens, outside `themes.$white`, so they go into the map itself. Registering Carbon's button token group with `theme.add-component-tokens()` would undo them: `theme.theme()` writes the registered group after the map, with white-theme blue values, because the merged map no longer matches a Carbon theme.

`link-visited` is already purple in the white theme, so it stays as it is. The chat paints visited links with `link-primary` anyway.

The assistant's default avatar keeps its own colors. It's an illustration, not a token, so no theme changes it.

The tokens sit on `:root`, not on a wrapper around the chat. The chat reads the document root to decide whether the page is light or dark, and picks its illustrations from that.

The page also loads IBM Plex Sans from a stylesheet link. That's a font file, not Carbon CSS. Without it the chat renders in the system font.

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-theming-brand-color
```

Send `brand` to see a reply with a link and two buttons in the brand color.

See [../README.md](../README.md) for the full setup walkthrough.
