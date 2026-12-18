# contract-tests.md — `@carbon/ai-chat` contract tests

Load this when a change is one a host can observe, or when a contract test fails during a refactor. Where other tests go, and which project runs a file, are in [tests.md](tests.md).

## Contract tests pin host behavior

For a change a host can observe, add or change a contract test in the same commit. Coverage added for existing behavior a host can observe is a contract test too, with the same rules. Name it `<name>.contract.test.ts(x)`; it runs in `node` or `happy-dom`. No `.contract.browser.test` file yet: the coverage row runs no browser, and code owners match only `*.contract.test.*`. [An architecture test](../tests/architecture/contractTests.test.ts) fails other suffixes and skipped, focused or todo cases. Put it in the folder of the entry it drives (`src/chat/__tests__/<area>/`, `src/sdk/__tests__/`, `src/react/__tests__/hosts/`, `src/web-components/__tests__/`, or `src/__tests__/exports/`). Under `src/chat/__tests__/`, reuse an area folder that fits, such as `serviceDesk/`, before adding one. Shared drivers and fixtures go in `src/chat/__tests__/helpers/contract/`. The SDK's go in `src/sdk/__tests__/helpers/publicContract.ts` and `lifecycleControl.ts`.

Drive the `ChatUIInstance` handed to a host, public host props or attributes, slots, events, or the handle from `createChatSDK`. Assert returned values, `getState()` snapshots, the handle's `state`, events, and public callbacks such as `customSendMessage` and render props. A store-shape assertion belongs in an internal test.

Import only the public entries (`src/aiChatEntry`, `src/serverEntry`, `src/sdk/index`, `src/web-components/cds-aichat-{container,custom-element}/index`), `src/types/**`, `src/testing/**`, and the contract helpers. `sourceBoundaries` fails any other import, including through a `vi` module helper.

Find DOM through exported test IDs, slots, parts, roles and accessible names. The documented `cds-aichat--hidden` class is also public. Carbon tag names, Carbon classes, other classes, and markup shape are internal details. Prefer names you set through `config.strings` or message content. Use a browser test when happy-dom cannot show the public effect.

**If an existing contract test fails during a refactor, stop and report the failure. Never edit its expectations to make the refactor pass.** A contract test changes only for a deliberate public behavior change. Record that choice in the PR description; CODEOWNERS asks a contract owner to review.

Read [contract-coverage.md](contract-coverage.md) for the `measure` contract row and planted proofs.
