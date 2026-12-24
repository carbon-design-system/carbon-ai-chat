# @carbon/ai-chat-upgrade

Codemods that move a Carbon AI Chat host's code from one major version to the next. The package is private for now, so you run it from a clone of this repo.

## Rename the 1.x types: `type-renames`

**Run it once, on 1.x code, before any other 2.0.0 codemod.** Four names mean something else in 2.0, and a second run would rename correct 2.0 code:

| 1.x name | 2.0 name | What 2.0 uses the old name for |
| --- | --- | --- |
| `ChatInstance` | `ChatUIInstance` | The smaller instance the chat and the SDK share |
| `ChatInstanceMessaging` | `ChatUIInstanceMessaging` | The shared messaging surface |
| `UploadConfig` | `ChatUIUploadConfig` | The shared upload config |
| `ErrorType` | `ServiceDeskErrorType` | The enum `onError` reports, which 1.x called `OnErrorType` |

`LifecycleConfig` works the same way once a 1.x release exports it. The full table is in [transforms/2.0.0-type-renames.map.json](transforms/2.0.0-type-renames.map.json).

Each name is read once, from its original spelling, so one run renames `ErrorType` to `ServiceDeskErrorType` and `OnErrorType` to `ErrorType` without turning the second into the first.

```bash
# Print the changes as a diff. Nothing is written.
npm run migrate --workspace=@carbon/ai-chat-upgrade -- type-renames /path/to/your/app/src

# Apply them.
npm run migrate --workspace=@carbon/ai-chat-upgrade -- type-renames /path/to/your/app/src --write
```

Relative paths resolve from the folder you run the command in. Once the package is published, the command is `npx @carbon/ai-chat-upgrade migrate type-renames <paths>`.

### What it renames

Only names bound to an import from `@carbon/ai-chat`, `@carbon/ai-chat/server`, or a deeper path under the package:

- named imports, `import type`, and inline `type` specifiers, with every reference to them;
- aliased imports, where only the imported name changes (`import { ChatInstance as CI }` keeps `CI`);
- namespace imports (`AIChat.ChatInstance`) and `import('@carbon/ai-chat').ChatInstance` type queries;
- re-exports (`export { ChatInstance } from '@carbon/ai-chat'`) and enum members (`PageObjectId.MAIN_PANEL`).

It reads `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, and `.cts` files, and the JavaScript and TypeScript code blocks in `.md` and `.mdx` files. It skips `node_modules`, `dist`, `build`, and other output folders. Inside a git repository it skips git-ignored files instead, and reads every tracked file, whatever its folder is named.

### What it leaves alone

- **Your own types with the same names.** A `ChatInstance` you declare or import from your own module stays as it is.
- **Comments and strings.** `// see ChatInstance` keeps the old name.
- **Files that import from your own barrel.** If `src/chat.ts` re-exports `ChatInstance` from `@carbon/ai-chat`, the codemod renames that file, but not the files that import from it. Fix those from the type errors.
- **Code blocks that don't parse.** They stay as written.
- **Files that already use 2.0 names.** A file that imports a name only 2.0 has, such as `ChatUIInstance`, is skipped with a warning. `--force` renames it anyway, and also renames a correct 2.0 `ChatInstance` in it to `ChatUIInstance`. A file that imports only `ChatInstance` can't be told apart, which is why you run the codemod once.

### Options

| Option | Does |
| --- | --- |
| `--write` | Writes the changes. Without it, the command prints a diff. |
| `--only <names>` | Applies only the rows for these 1.x names, separated by commas. |
| `--force` | Renames files that already import 2.0 names. |
| `--repo` | For this repo's own tree. See below. |

## In this repo: `--repo`

`--repo` also renames what a host never sees: the declarations in our source, relative imports of the declaring and re-exporting modules (the map's `repo.files`), `{@link}` and `{@inheritDoc}` targets in comments, and the unreleased `ChatSDK*` and internal names that the 2.0 names replace. It never skips a file. In Markdown, it renames whole words in every code block and code span, and `{@link}` targets in the prose. In a migration entry it leaves the 1.x side as written: `key`, `aliases`, prose code spans, and every code block not under an "After" heading.

```bash
npm run migrate --workspace=@carbon/ai-chat-upgrade -- type-renames --repo --write <paths>
npm run format:write
```

It skips changelogs, ADRs, the git-ignored draft folders, the release-owned API docs, the components package's Markdown, which names that package's own `PageObjectId`, and this package, whose README and fixtures name the 1.x types on purpose. Each PR applies only its own rows with `--only`. When a module in `repo.files` moves, update the map.
