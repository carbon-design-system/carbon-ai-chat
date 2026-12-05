# tests.md — `@carbon/ai-chat` testing

Load this when adding, moving, or fixing a test for this package, or when deciding whether a behavior needs a demo Playwright test.

Tests sit beside the code they cover, in `__tests__/<name>.test.ts(x)`. Vitest runs them. The package's `tests/` folder holds only setup and the checks with no module to sit beside.

Write the case by [writing-tests.md](../../../references/writing-tests.md); test accessibility by [accessibility.md](../../../references/accessibility.md#testing-accessibility).

## Where a test goes

Use the cheapest test that can show the behavior. Answer in order, and stop at the first yes.

1. **One module owns the behavior.** Write a unit test in `__tests__/` beside that module. Build only what it needs: a stub, a test store, or one rendered component. Don't mount the chat to reach a service or the store.
2. **Several modules work together.** Write a cross-module test in the `__tests__/` of the entry it drives (table below). Boot the least you need (see [Helpers](#helpers)).
3. **It needs real focus, layout, scrolling, slotting, or a browser API happy-dom lacks.** Name it `<name>.browser.test.ts(x)`, in the folder step 1 or 2 chose. A test that reads `activeElement` or what's tabbable is a browser test too. A test whose stub stands in for the geometry, focus or slotting the behavior depends on, such as a `getClientRects` stub so tabbable sees every element, belongs here without the stub. A unit fed its input stays put: a scroll controller fed element sizes may stub the sizes, and logic that picks a focus target from a fixed list needs no browser. A focus contract test, which runs in `node` or `happy-dom`, asserts what happy-dom can show, such as `requestFocus()`'s return value, and a `.browser.test` beside it checks where focus lands. A real browser alone is no reason to use the demo.
4. **It needs the built demo:** the production build, which a strict-CSP check needs, a demo toggle, the host-compatibility pages, or the demo's response corpus. Only then add a spec to [demo/tests/](../../../demo/tests/), whose `npm test` [builds only the demo](../../../demo/AGENTS.md#build-run-test). Add it only if [no example's spec covers it](../../../examples/references/playwright.md#which-specs-run-against-which-example); examples cover host integrations.

Check one behavior at one level. When a cheaper test shows it, delete the costlier copy, unless the costlier copy is a contract test.

| A cross-module test that drives… | Goes in |
| --- | --- |
| `createChatSDK` or the SDK handle | `src/sdk/__tests__/` |
| the prebuilt chat's `ChatInstance`, through any host | `src/chat/__tests__/` |
| a React wrapper's own behavior | `src/react/__tests__/` |
| the `cds-aichat-*` hosts, or parity across hosts | `src/web-components/__tests__/` |

Tests follow their folder's [import rules](../AGENTS.md#source-boundaries). A test under `src/sdk/` can import a framework's types but never its values: no React, Lit, Testing Library, or `src/chat/`, including through `vi.mock` or `vi.importActual`. If its assertions need them, it's a `chat/` test.

**A test lives with the code that owns the behavior,** not where it shows up. [Components](../../ai-chat-components/references/tests.md) owns rendering, tokens, HTML, keyboard handling, and traversal and focus inside an element. This package owns chat state, config, messaging, their wiring, and which target gets focus after a chat action (open, close, send, a panel), in a cross-module `.browser.test`. If both test an element behavior, keep the components test and one wiring case here. Code copied into both is tested in each. A test here that inspects an element's markup likely belongs there. Use only a components or Carbon element's public properties, attributes, events, and slots. Its shadow root, classes, and `es/**/src` modules are internal, apart from [reading where focus landed](../../../references/accessibility.md#testing-accessibility).

## Prefer public behavior

Aim each behavior test at a public boundary: the `ChatInstance`, a host's props, attributes, slots, and events, or the SDK handle. Calling an internal class's exported methods doesn't make a test external.

Keep an internal-only test when it shows something public tests can't reach cheaply, such as a large input matrix or a structural-sharing check. Say why in a comment: what it protects, why public tests don't cover it, and why it's worth keeping. Reducer tests, today in `src/chat/state/__tests__/`, need no comment: public tests can't cheaply reach their transition logic over many inputs. Nor does a plain unit test beside its own module, even one that imports test helpers. An internal test kept for a matrix public tests can't reach cheaply says so in one line.

To remove a test as a duplicate, show the surviving test covers it. Plant a narrow source break the old test catches, and show the survivor fails on it too.

## Contract tests pin host behavior

For a change a host can observe, add or change a contract test in the same commit. Coverage added for existing behavior a host can observe is a contract test too, with the same rules. Name it `<name>.contract.test.ts(x)`; it runs in `node` or `happy-dom`. No `.contract.browser.test` file yet: the coverage row runs no browser, and code owners match only `*.contract.test.*`. [An architecture test](../tests/architecture/contractTests.test.ts) fails other suffixes and skipped, focused or todo cases. Put it in the folder of the entry it drives (`src/chat/__tests__/<area>/`, `src/sdk/__tests__/`, `src/react/__tests__/hosts/`, `src/web-components/__tests__/`, or `src/__tests__/exports/`). Under `src/chat/__tests__/`, reuse an area folder that fits, such as `serviceDesk/`, before adding one. Shared drivers and fixtures go in `src/chat/__tests__/helpers/contract/`. The SDK's go in `src/sdk/__tests__/helpers/publicContract.ts` and `lifecycleControl.ts`.

Drive the `ChatInstance` handed to a host, public host props or attributes, slots, events, or the handle from `createChatSDK`. Assert returned values, `getState()` snapshots, the handle's `state`, events, and public callbacks such as `customSendMessage` and render props. A store-shape assertion belongs in an internal test.

Import only the public entries (`src/aiChatEntry`, `src/serverEntry`, `src/sdk/index`, `src/web-components/cds-aichat-{container,custom-element}/index`), `src/types/**`, `src/testing/**`, and the contract helpers. `sourceBoundaries` fails any other import, including through a `vi` module helper.

Find DOM through exported test IDs, slots, parts, roles and accessible names. The documented `cds-aichat--hidden` class is also public. Carbon tag names, Carbon classes, other classes, and markup shape are internal details. Prefer names you set through `config.strings` or message content. Use a browser test when happy-dom cannot show the public effect.

**If an existing contract test fails during a refactor, stop and report the failure. Never edit its expectations to make the refactor pass.** A contract test changes only for a deliberate public behavior change. Record that choice in the PR description; CODEOWNERS asks a contract owner to review.

Read [contract-coverage.md](contract-coverage.md) for the `measure` contract row and planted proofs.

## Which project runs a file

| File | Project | Runs in |
| --- | --- | --- |
| `*.browser.test.ts(x)`, under `src/` | `browser` | Chromium. Nightly adds Firefox and WebKit; set `CAIC_ALL_BROWSERS=1` to run them locally |
| `*.phone.browser.test.ts(x)`, under `src/` | `browser`, in its phone instances | Chromium, and Firefox nightly, loaded with a phone's user agent and screen, so the chat detects a phone. WebKit ignores the screen size, so it skips them |
| `src/sdk/**`, `tests/**` | `node` | Node, with no DOM. This shows the engine runs without a view |
| any other file under `src/` | `happy-dom` | happy-dom |

`.contract` in a name doesn't change the project. Write DOM tests for happy-dom. If a test fails there, adapt it first, keeping the same behavior covered and assertions no weaker. Only a test that needs a DOM behavior happy-dom lacks falls back to jsdom: add `// @vitest-environment jsdom` with a one-line comment naming the behavior.

Under `src/sdk/`, add `// @vitest-environment happy-dom` only to prove the SDK leaves a browser API alone, such as storage or cookies, and say so in a comment. Any other test there that needs a DOM belongs in `src/chat/__tests__/`.

## Helpers

| Need | Use | From |
| --- | --- | --- |
| A conversation store, for an SDK unit test | `sdkTestStore()` | `src/sdk/__tests__/helpers/store.ts` |
| The prebuilt chat's `ChatInstance`, no render | `bootChat()`, or `bootChat(config, { attach: true })` for a view | `src/chat/__tests__/helpers/boot.ts` |
| One component with chat context | `TestChatContext`, `makeConfigStore` | `src/chat/__tests__/helpers/` |
| Assertions on the rendered chat | `renderChatAndGetInstance()` | `src/chat/__tests__/helpers/render.ts` |
| A wait on a real event or call | `untilCalled()`, `untilDom()` | `src/chat/__tests__/helpers/waits.ts` |
| Gates, deferreds, and bounded waits, in any test | `gate()`, `deferred()`, `bounded()`, `nextTurn()`, `controlTimeouts()` | `src/sdk/__tests__/helpers/lifecycleControl.ts` |
| An element by role and accessible name | `byRole()`, `allByRole()` | `src/chat/__tests__/helpers/contract/dom.ts` |
| A page that prefers reduced motion, in a browser test | `emulateReducedMotion()` | `src/chat/__tests__/helpers/browserMedia.ts` |

Put a new shared helper in the `__tests__/helpers/` of the folder whose import rules it fits. Call `shutdownBootedChats()`, from `helpers/boot.ts`, after each test that boots. The `browser` project loads the same helpers; browser tests already use `createBaseConfig()`, `setupBeforeEach()`, `setupAfterEach()` and the waits.

`tests/setup/` replaces the `console` methods with shared `vi.fn()` mocks, whose calls build up across a file; `vi.spyOn(console, …)` returns that mock ([cleanup](../../../references/writing-tests.md#cleanup-config-restores-spies-you-restore-the-rest)). Before a check that `console` wasn't called, call `mockClear()` after the mount, or match the case's own message.

## Checks with no module

| Folder | Holds |
| --- | --- |
| `tests/architecture/` | Folder import rules (tests included), the conversation-read gap list, the SDK surface snapshot, and the messaging import scans |
| `tests/types/` | Type tests of the public surface |
| `tests/typedoc/` | Checks for the docs plugins in `docs/typedoc/` |
| `tests/build/` | Checks of the build or its output |
| `tests/setup/` | Vitest setup: `index.ts` for `node` and `happy-dom`, `browser.ts` for `browser` |

Type errors in tests fail `npm run docs`, which type-checks every file in `tsconfig.json`.

## Running tests

From `packages/ai-chat/`:

```bash
npm test                                  # every project
npm test -- src/sdk/services/messaging    # one folder or file
npm test -- -t "name pattern"             # by name
npm test -- --project happy-dom           # one project: node, happy-dom, or browser
npm run test:watch                        # watch mode
```

The `browser` project needs Chromium once per machine: `npx playwright install chromium`.

## Debugging failures

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Failure in `@carbon/ai-chat-components` code that is correct in its source | Tests read that package's built `es/`, and `es/` is stale | Rebuild it first; see the [build preflight](../../../references/commands.md#build-preflight) |
| `vi.spyOn` on an imported module throws in a browser test | Browser mode serves sealed ES modules | `vi.mock('<path>', { spy: true })`, then `vi.mocked(fn)` |
| `sourceBoundaries` fails on a test file | The test imports outside its folder's rules | Move it to the folder of the entry it drives |
| A spy on `Storage.prototype` sees no calls in happy-dom | happy-dom copies Storage methods onto each object on first use | Spy on the window's `sessionStorage` or `localStorage` getter |

## Related guidance

- [services.md](services.md): service archetypes, for test setup background
- [src/sdk/store/AGENTS.md](../src/sdk/store/AGENTS.md): store rules
