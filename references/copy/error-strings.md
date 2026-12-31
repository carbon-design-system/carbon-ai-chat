# error-strings.md: thrown errors and console messages (type 12)

Load this before writing the text of a `throw new Error(...)` or a console message anywhere under `packages/*/src/**`.

**The only copy a consumer reads without opening the docs or the source.** A host developer hits it at runtime, in a console, next to a stack trace and nothing else. It carries no page around it, no signature above it, and no chance to ask a follow-up.

- **Name what the caller did, not what the code found.** "Input is not currently rendered" tells them the state; "Call `requestInputFocus` after the chat mounts" tells them the fix. Say both, fix last.
- **Public names in the message, internal names never.** The symbol a host can act on belongs in the text; a private field, a reducer, or a file path names something they cannot reach.
- **One sentence, no period-less fragments.** This is not [ui-strings.md](ui-strings.md): the reader is a developer mid-debug, and a full sentence reads faster in a console than a label does.
- **The helpers own the prefix and the build rule.** In `@carbon/ai-chat`, the helpers in [miscUtils.ts](../../packages/ai-chat/src/sdk/utils/miscUtils.ts) prepend the prefix, so never write it into the message and never reach for bare `console.*`. `consoleError` prints `[Chat]` in every build. `consoleWarn` and `consoleInfo` print `[Chat dev]` only in a development build, which `isDevelopmentBuild()` decides from the host bundler's `process.env.NODE_ENV`. `@carbon/ai-chat-components` has the same rule in [console.ts](../../packages/ai-chat-components/src/globals/internal/console.ts), adds no prefix, and prefixes per module, so match the file you are editing.
- **A line that can repeat prints once.** On a render, stream, or poll path, use `errorOnce` or `warnOnce` with an owner (the chat's service manager, or the narrowest object that lives as long as the cause) and a key for the cause.
- **Say what the chat did next.** Whether it recovered, dropped the message, or fell back decides whether the reader has a bug to chase.

**A thrown message is closer to [public-jsdoc.md](public-jsdoc.md) than to [internal-comments.md](internal-comments.md).** Both sit in the source; only one is read by someone who cannot see it.

## Before and after

- Before: `throw new Error('Input is not currently rendered')`
- After: `throw new Error('The input is not rendered yet. Call this after the chat has mounted.')`

- Before: `consoleError('Error calling onError')`
- After: `consoleError('The onError handler threw, so the chat swallowed it and continued.')`

## Gate

Review, plus the `packages/ai-chat/` rows in [definition-of-done.md](../definition-of-done.md). Nothing enforces this text. It is TypeScript, so `reading-level` does not apply and [revision-pass.md](revision-pass.md) does the whole job by hand.

**The reader arrives with:** A console line, and the public docs it names.

## Related guidance

- [README.md](README.md): the routing table and the draft-measure-revise loop
- [code-patterns.md](../code-patterns.md): error handling is one of the things never traded for fewer lines
- [ui-strings.md](ui-strings.md): the other runtime-visible copy, written for a person instead
