# contract-coverage.md — checking which `@carbon/ai-chat` contract tests run your code

Load this when `npm run measure` reports a `contract` row, or when you need to prove which contract test covers a new runtime branch. What a contract test covers, and the stop rule when one fails, are in [tests.md](tests.md#contract-tests-pin-host-behavior).

## Check contract execution

Run `npm run measure -- --changed <base>`. Its advisory `contract` row lists changed runtime source lines no contract test executes, from Vitest's V8 coverage of the `*.contract.test.*` files. The selected `--source worktree|index|head` must match the source on disk. To reuse a report, set `CONTRACT_COVERAGE_REPORT` to its absolute path; its `.meta.json` fingerprint must match. Keep reports uncommitted.

Executed lines do not prove assertions. For each new runtime branch, name the contract test that fails on a narrow source break. Plant it in a scratch copy, then show a clean pass, the failure, and a restored pass. Give a specific reason for a branch with no public effect.
