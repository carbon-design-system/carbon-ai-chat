---
title: Other types with new names
summary: Rename the custom panel, test ID, streaming, home screen, and service desk factory types to the names in the table, or run the type-rename codemod once to rename them for you.
issues: [2938]
items:
  - key: DefaultCustomPanelConfigOptions
    kind: symbol
    change: renamed
    detection: compile
    replacement: [DefaultCustomPanelOpenOptions]
  - key: WorkspaceCustomPanelConfigOptions
    kind: symbol
    change: renamed
    detection: compile
    replacement: [WorkspaceCustomPanelOpenOptions]
  - key: PageObjectId
    kind: symbol
    change: renamed
    detection: runtime
    replacement: [PageObjectID]
  - key: TestId
    kind: symbol
    change: renamed
    detection: compile
    replacement: [TestID]
  - key: PartialItemChunkWithId
    kind: symbol
    change: renamed
    detection: compile
    replacement: [PartialItemChunkWithID]
  - key: HomeScreenStarterButtons
    kind: symbol
    change: renamed
    detection: compile
    replacement: [HomeScreenStartersConfig]
  - key: CustomPanels
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ChatUIInstanceCustomPanels]
  - key: ServiceDeskFactoryParameters
    kind: symbol
    change: renamed
    detection: compile
    replacement: [ServiceDeskFactoryOptions]
---

### Who is affected

TypeScript hosts that name these types, and tests that find the chat's elements through `PageObjectId`. Type names now spell `ID` in capitals, end in their role, such as `Options` or `Config`, and start with `ChatUI` where only the prebuilt chat has them. Nothing about the values changes: {@link PageObjectID.INPUT} is still `input_field`.

`PageObjectId` is a value. In JavaScript, a test that imports it fails when it loads. The other names are types, and only a type check sees them.

### What to do

Run the type-rename codemod once, on your 1.x code, before any other 2.0.0 codemod:

```bash
npx @carbon/ai-chat-upgrade migrate type-renames src --write
```

Run it only once. To rename by hand, replace each 1.x name with its 2.0 name from the table.

### Before (1.x)

```ts
import { PageObjectId } from '@carbon/ai-chat';

export const inputTestID: string = PageObjectId.INPUT;
```

### After (2.0)

```ts
import { PageObjectID } from '@carbon/ai-chat';

export const inputTestID: string = PageObjectID.INPUT;
```
