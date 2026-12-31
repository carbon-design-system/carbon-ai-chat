---
title: The debug option is gone, and the console follows your build
summary: Remove debug from your config and elements, and run a development build to see the chat's warnings.
issues: [2902]
items:
  - key: debug
    kind: config
    change: removed
    detection: silent
  - key: debug
    kind: attribute
    element: cds-aichat-container
    change: removed
    detection: silent
  - key: debug
    kind: attribute
    element: cds-aichat-custom-element
    change: removed
    detection: silent
---

### Who is affected

Hosts that set `debug` in the config, on `ChatContainer` or `ChatCustomElement`, or as the `debug` attribute or property on either web component. A TypeScript config literal with `debug` fails to compile. An attribute or a JavaScript config does nothing, and nothing warns.

Every host also sees less in the console. In 1.x the chat printed warnings in every build. In 2.0 a production build prints errors only.

Five messages that 1.x printed as errors are now warnings, so a production build no longer shows them:

- `upload.isOn` is set without `onFileUpload`, so file upload stays off.
- The chat doesn't support the `locale` you asked for and uses English.
- The date picker doesn't support a message's locale and uses English.
- An agent message names an agent who never joined.
- A color has a format that the chat can't read.

If you watch `console.error` in production for any of these, check for it in a development build instead.

### What to do

Remove `debug`. To see the chat's warnings, run a development build:

- **With a bundler,** such as Vite, webpack, or Next.js, the dev server is a development build. The bundler sets `process.env.NODE_ENV`, and any value but `production` counts.
- **Without a bundler,** such as a page that loads the chat as raw ES modules, there's no `process`, so the chat prints errors only.
- **Test runners** such as Jest and Vitest set `NODE_ENV` to `test`, so your tests show warnings too.

Errors start with `[Chat]` and print in every build, even when you also handle them in `onError` or a rejected promise. Development lines start with `[Chat dev]`: warnings, deprecations, and a few notes, such as when the chat is ready or the view changes. A line that would repeat, such as one per render or per stream chunk, prints once per chat.

### Before (1.x)

```tsx
<ChatContainer debug {...config} />
```

### After (2.0)

```tsx
<ChatContainer {...config} />
```
