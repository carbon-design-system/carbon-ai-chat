---
title: The chat needs Carbon v12 web components
summary: Upgrade @carbon/web-components to the Carbon v12 release that @carbon/ai-chat names as its peer dependency.
issues: [1882]
items:
  - key: '@carbon/web-components'
    kind: import-path
    change: reshaped
    detection: compile
---

### Who is affected

Every host. `@carbon/ai-chat` 2.0.0 builds on Carbon v12, so its `@carbon/web-components` peer dependency moves from `>=2.54.0 <3.0.0` to `^3.0.0-alpha.19`. npm stops the install while an older version is in your project. Yarn and pnpm warn instead.

If your own code uses Carbon web components, upgrade it to Carbon v12 too. Carbon's v12 release notes cover those changes.

### What to do

Install the version range that `@carbon/ai-chat` lists under `peerDependencies`, then reinstall.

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
    "@carbon/web-components": "^3.0.0-alpha.19"
  }
}
```
