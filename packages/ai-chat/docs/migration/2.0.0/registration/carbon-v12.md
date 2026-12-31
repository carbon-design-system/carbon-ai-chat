---
title: The chat needs Carbon v12 web components
summary: Upgrade @carbon/web-components to the Carbon v12 release that @carbon/ai-chat names as its peer dependency.
issues: [1882]
items:
  - key: '@carbon/web-components'
    kind: import-path
    change: reshaped
    detection: compile
  - key: CustomMenuOption.href
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Every host. `@carbon/ai-chat` 2.0.0 builds on Carbon v12, so its `@carbon/web-components` peer dependency moves from `>=2.54.0 <3.0.0` to the 3.x range that Carbon v12 ships. npm stops the install while an older version is in your project. Yarn and pnpm warn instead.

If your own code uses Carbon web components, upgrade it to Carbon v12 too. Carbon's v12 release notes cover those changes.

Links in the chat's header menu change too, and nothing warns you. An option with an `href` still opens its address, but it's now a menu item instead of a link. Users can't middle-click it or copy its address, and a test that finds it by the `link` role no longer does.

### What to do

Set `@carbon/web-components` to the range that `@carbon/ai-chat` lists under `peerDependencies`, then reinstall. The range below is an example, so copy the one in your installed version.

### Before (1.x)

```json
{
  "dependencies": {
    "@carbon/ai-chat": "^1.0.0",
    "@carbon/web-components": "^2.54.0"
  }
}
```

### After (2.0)

```json
{
  "dependencies": {
    "@carbon/ai-chat": "^2.0.0",
    "@carbon/web-components": "^3.0.0-beta.14"
  }
}
```
