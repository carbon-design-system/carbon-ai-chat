# Frameworks / Angular (prefixed build)

Runs the float chat in an Angular 22 app beside `carbon-components-angular`, from a copy of the chat whose tags use the `acme` prefix.

## What this example shows

- An Angular component that renders `<acme-aichat>` from a prefixed copy of the chat, and opens it from its own `<acme-aichat-launcher>`.
- A `carbon-components-angular` checkbox on the same page that stays an Angular component, because no `cds-checkbox` web component is defined.
- An npm script that regenerates the prefixed copy in `vendor/` before each start and build, with `vendor/` in `.gitignore`.
- Types and values, such as `MessageResponseTypes`, imported from the generated `aiChatEntry.js` instead of `@carbon/ai-chat`.

## When to use this pattern

- Your Angular app uses `carbon-components-angular` and you want to add the chat.
- You need the chat under a tag prefix of your own, because another library already uses Carbon's `cds-*` tag names.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `create-ai-chat-prefixed-build` | command | Writes the `acme` copy of the chat to `vendor/ai-chat-acme/`. |
| `<acme-aichat>` | custom element | Mounts the float chat under the `acme` prefix, placed by `chat-float-layout.css`. |
| `<acme-aichat-launcher>` | custom element | The component's own launcher, placed by `chat-launcher-layout.css`. |
| `instance.changeView` | method | Opens the chat from the launcher. |
| `messaging.customSendMessage` | property | Mock backend that answers each message. |
| `instance.messaging.addMessage` | method | Adds the welcome message and each reply. |
| `CUSTOM_ELEMENTS_SCHEMA` | Angular schema | Lets the template use the chat's custom element. |
| `<cds-checkbox>` | `carbon-components-angular` component | Shows that Angular keeps its own `cds-*` tags. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server fails with missing-module errors. The `prefixed-build` script copies that built output, so rebuild and restart after you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-frameworks-angular
```

The example runs the command from `prestart` and `prebuild`, not `postinstall`, because this repository builds the chat packages after `npm install`. In your own app, run it from `postinstall`, or commit `vendor/` and run it again after each upgrade.

The example builds with Vite and Analog's Angular plugin. In an Angular CLI app, the component, the `package.json` scripts, and the `.gitignore` line work the same way.

See [../README.md](../README.md) for the full setup walkthrough.
