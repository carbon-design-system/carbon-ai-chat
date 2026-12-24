---
title: Config types with new names
summary: Rename the config types to the names in the table, or run the type-rename codemod once to rename them for you.
issues: [2938]
items:
  - key: PublicConfig
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIConfig]
  - key: PublicConfigMessaging
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIMessagingConfig]
  - key: UploadConfig
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIUploadConfig]
  - key: LifecycleConfig
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUILifecycleConfig]
  - key: OnErrorData
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIErrorData]
  - key: ServiceDeskPublicConfig
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ServiceDeskConfig]
  - key: DisclaimerPublicConfig
    kind: symbol
    change: renamed
    detection: compile
    replacement: [DisclaimerConfig]
  - key: PublicConfigMarkdown
    kind: symbol
    change: renamed
    detection: compile
    replacement: [MarkdownConfig]
  - key: ChatContainerPropsMarkdown
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatMarkdownProps]
---

### Who is affected

TypeScript hosts that name config types. A config type that adds prebuilt-only settings to a shared type now starts with `ChatUI`, and extends the shared type that a conversation with no interface also uses. Other config types drop `Public`, and `ChatContainerPropsMarkdown` drops `Container` and puts its role last, as `ChatMarkdownProps`.

`UploadConfig` and `LifecycleConfig` keep their names for the smaller shared types. {@link UploadConfig} has no `isOn`, and {@link LifecycleConfig} has only `releaseGraceMs`. A config typed with an old name fails to compile where it sets `isOn`, `reuseInstance`, or `onUnmount`. Nothing changes at run time.

### What to do

Run the type-rename codemod once, on your 1.x code, before any other 2.0.0 codemod:

```bash
npx @carbon/ai-chat-upgrade migrate type-renames src --write
```

Run it only once: a second run renames a correct 2.0.0 `UploadConfig` too. To rename by hand, replace each 1.x name with its 2.0 name from the table.

### Before (1.x)

```ts
import type { PublicConfig, UploadConfig } from '@carbon/ai-chat';

const upload: UploadConfig = { isOn: true, maxFiles: 3 };

export const config: PublicConfig = { upload };
```

### After (2.0)

```ts
import type { ChatUIConfig, ChatUIUploadConfig } from '@carbon/ai-chat';

const upload: ChatUIUploadConfig = { isOn: true, maxFiles: 3 };

export const config: ChatUIConfig = { upload };
```
