# naming.md — naming a public type

Load this before you name, rename, or re-qualify a type that [../../aiChatEntry.tsx](../../aiChatEntry.tsx), [../../serverEntry.ts](../../serverEntry.ts), or [../../sdk/index.ts](../../sdk/index.ts) exports.

## The rule

A type name is `[Qualifier] Subject [Role]`, in PascalCase. [ADR-0008](../../../../../docs/adr/0008-chat-stores-nothing-in-the-browser.md) decides this rule.

1. **Subject:** what the type is about, as a noun phrase. For a section of the config or the instance, use the property name: `config.header` → `Header`.
2. **Role:** a type that describes something _about_ its subject ends in a role from the list below. A type that _is_ the thing takes no role: `ServiceDesk`, `LanguagePack`, `MessageRequest`, a component such as `ChatContainer`.
3. **Qualifier:** a prefix that says which area owns the type. See [Qualifiers](#qualifiers).

## Roles

The list is closed. If none fits, the type probably _is_ the thing and takes no role.

| Role | Use for | Example |
| --- | --- | --- |
| `Config` | A section of the config object the host passes in | `HeaderConfig` |
| `State` | A read-only snapshot, or part of one | `ViewState` |
| `Options` | Arguments to a function or method | `SendOptions` |
| `Props` / `Attributes` | React props / custom-element attributes | `ChatContainerProps` |
| `Data` / `Info` | A payload handed to a host callback | `ErrorData`, `EndChatInfo` |
| `Args` / `Result` / `Detail` | Renderer-callback input / return / event detail | `MarkdownRendererLinkArgs` |
| `Item` / `Chunk` | Message content and stream pieces (wire format) | `TextItem`, `StreamChunk` |
| `Type` / `Kind` / `Status` / `Reason` / `Source` | Enums and closed unions | `ViewType`, `ConversationStatus` |

## Qualifiers

| Qualifier | Use for | Example |
| --- | --- | --- |
| `Chat` | The shared conversation contract that both the prebuilt chat and the SDK use: the top-level config, instance, and state, and the types named from them | `ChatConfig`, `ChatInstance`, `ChatState` |
| `ChatUI` | The prebuilt chat's extension of a shared type, adding its view members | `ChatUIConfig`, `ChatUIInstance`, `ChatUIState` |
| `ChatSDK` | A type only the headless SDK uses. Always `@experimental`, and exported only from [../../sdk/index.ts](../../sdk/index.ts) | `ChatSDKConfig`, `ChatSDKHandle` |
| none | A section type with no pair, whether shared or prebuilt-only | `UploadConfig` (shared), `HeaderConfig` (prebuilt only) |

- **A qualified type with a shared pair extends it.** The pair is the name without the qualifier, or with `Chat` in its place: `ChatUIUploadConfig extends UploadConfig`, `ChatUIConfig extends ChatConfig`. A type alias that can't extend, such as `ChatUIState`, must accept every `ChatState` value and keep every key.
- **Never `Omit` from the pair,** directly or through a type it extends. A field only one area has lives on that area's type, not on the shared one.
- **Don't put `Chat` on a type that isn't shared.** A prebuilt-only section takes no qualifier.

So the prebuilt chat's extension of a shared `ReconnectConfig` is `ChatUIReconnectConfig extends ReconnectConfig`.

## Families

These keep their own pattern instead of ending in a role:

- **Event payloads:** `BusEvent` plus the `BusEventType` member: `BusEventViewChange`.
- **Renderer callbacks:** `Render…`: `RenderUserDefinedResponse`.
- **Web-component callbacks:** `WC…`: `WCRenderCustomMessageFooter`.
- **Markdown renderer types:** `Markdown…`: `MarkdownRendererLinkArgs`.
- **Instance surface:** an instance property's type is its root type's name plus the property: `ChatInstance.messaging` is a `ChatInstanceMessaging`, and `ChatUIInstance.input` is a `ChatUIInstanceInput`.

## Bans

- No `Public`. `Publication` is a different word, so it passes.
- No `I` prefix. `IFrame…` is a word, not a prefix.
- No `Base` prefix or suffix, and no `Impl`, in new names. `BaseGenericItem`, `BaseMessageInput`, and `BaseSuggestionConfig` are kept from 1.x.
- `ID`, not `Id`, in type names and field names: `PageObjectID`, `messageID`. The plural is `IDs`, not `Ids`. Snake-case wire fields such as `response_id` keep their spelling.

## Where the checks live

| Check | Where | Covers |
| --- | --- | --- |
| The bans on type names | The `naming-convention` block in [eslint.config.mjs](../../../../../eslint.config.mjs) | Exported types in `src/types/` and `src/testing/`. Other folders export internal names, such as `PublicStateService`, that no entry reaches |
| Roles, families, pairs, a `ChatUI` name only where a shared pair exists, `Omit`, the bans, and no `ChatSDK` export from either package entry | [publicTypeNames.test.ts](../../../tests/types/publicTypeNames.test.ts) | Every type the entries export, wherever it's declared |
| `ChatSDK` names are `@experimental` and reached only from the SDK entry | [sdkCategory.test.ts](../../../tests/types/sdkCategory.test.ts) | The SDK entry and both package entries |
| `ID` in field names | Review | Lint checks type names only |

A new export that fits no role or family fails `publicTypeNames.test.ts`. Rename it to fit. If it is the thing and takes no role, add it to the test's `EXCEPTIONS` list with its reason. Run `npm run test --workspace=@carbon/ai-chat -- publicTypeNames sdkCategory` after adding or renaming an export.
