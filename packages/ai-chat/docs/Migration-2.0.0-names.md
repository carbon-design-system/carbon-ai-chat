---
title: Renamed APIs
---

## Overview

Config fields, types, IDs, and values that keep their job under a new name in 2.0.0. Each entry gives the 1.x name and its 2.0.0 name.

## Run the type-rename codemod first

Most of the type renames on this page are mechanical, and a codemod makes them for you. Run it once, on your 1.x code, before any other 2.0.0 codemod and before you rename anything by hand.

Preview the changes, then write them:

```bash
npx @carbon/ai-chat-upgrade migrate type-renames src
npx @carbon/ai-chat-upgrade migrate type-renames src --write
```

Pass the folders that hold your code in place of `src`.

### Run it only once

Four names stay in 2.0.0 for a different, smaller type: `ChatInstance`, `ChatInstanceMessaging`, `UploadConfig`, and `LifecycleConfig`. `ErrorType` stays too, for a different enum. The codemod reads every name as its 1.x meaning, so a second run renames code that's already correct. Run it on a clean working tree, so you can review its diff and revert it if you need to.

### What it changes and what it leaves alone

The codemod renames only names that come from an import of `@carbon/ai-chat`, `@carbon/ai-chat/server`, or a deeper path in the package. It renames named and namespace imports with every place your code uses them, `import('@carbon/ai-chat')` type queries, re-exports, and the enum members you read from a renamed enum. Where you import a type under another name, it renames only the import. It also renames the JavaScript and TypeScript code blocks in your `.md` and `.mdx` files.

It leaves these alone:

- Your own types with the same names.
- Comments and strings.
- Files that import a type from your own module that re-exports it. The codemod renames the re-export, and your type check finds the rest.
- Files that already import a name only 2.0.0 has, such as `ChatUIInstance`. The codemod skips them with a warning.

After it runs, search your code for the 1.x names in the entries below, then run your type check.
