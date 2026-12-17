# definition-of-done.md — gates before shipping

Load this to pick the minimum verification gate for what you changed, before marking a task done or opening a PR.

**Choose the gate by what changed.** Guidance-only edits use the first row below, even when the file lives inside a package. Package builds are not part of that row.

For executable changes, **run the [build preflight](commands.md#build-preflight) before any test in a gate below.** Those tests read built artifacts (`es/`, `dist/es/`), not TS sources, and a test command does not rebuild the chat packages. Stale artifacts cause false failures and hide changes.

Coordinate builds under the [watcher rule](commands.md#with-a-watcher-running).

## Minimum gate by area edited

| Area edited | Minimum gate before shipping |
| --- | --- |
| Agent guidance only (`AGENTS.md`, agent `references/`, skills) | `npm run validate:agents` + `npm run validate:skills` + `npm run format`; check changed commands against their scripts and review the instructions. Sync skills first if canonical files changed. |
| Cross-cutting / multiple packages | `npm run build && npm run ci-check` |
| `packages/ai-chat/` | `npm run build:docs --workspace=@carbon/ai-chat` + `npm run test --workspace=@carbon/ai-chat`; host-visible changes include a contract test in the same commit. |
| `packages/ai-chat-components/` | `npm run build --workspace=@carbon/ai-chat-components` + `npm run test --workspace=@carbon/ai-chat-components` (runs web-components + react suites) |
| `demo/` | `npm run build --workspace=@carbon/ai-chat-examples-demo` + `npm run test --workspace=@carbon/ai-chat-examples-demo` (Playwright) |
| `examples/**` | `npm run build --workspace=<example>` + visual smoke via `npm run start --workspace=<example>` (load in browser, open chat, send one message, confirm no console errors) |
| SCSS only | `npm run lint:styles && npm run format` |
| `scripts/` or `tools/` | `npm run measure -- --changed <base>`, plus the three tools on the files you changed — no new row at the default `--report` floor |

Any code change also runs `npm run measure -- --changed <base>` on the working tree mid-change. At submission, run `npm run measure -- --changed <PR base> --source head`; use the parent branch for a stacked layer. In the PR, report size and flagged rows only by exception, per [caic-pr](../.bob/skills/caic-pr/SKILL.md). A clean run proves shape, not correctness — see [measuring.md](measuring.md).

For each new runtime branch, name the contract test that fails when it breaks. In isolated scratch, show a clean pass, a narrow source break that fails the test, and a restored pass. Use the advisory contract coverage row to find gaps; executed lines alone do not prove assertions. Record a specific no-public-effect reason where a branch has none. Follow the [contract stop rule and manifest workflow](../packages/ai-chat/references/tests.md#contract-tests-pin-host-behavior).

Always run `npm run lint` + `npm run lint:license` before opening a PR if you touched more than one file.

If you deleted a file, dropped an `export`, or removed the last caller of one, also run `npm run lint:dead` — knip fails on source files nothing imports and on exports nothing reads. Nothing runs it for you: it is deliberately outside `ci-check` and CI, so an orphan you leave behind lands quietly unless you run it here.

**Run the gate against the current base tip.** CI tests the PR merged with its current base, so a gate run on an old base can pass locally and fail there. Fetch the base, then merge it or confirm it is an ancestor of `HEAD` (`git merge-base --is-ancestor origin/<base> HEAD`). Then run the gate. A local gate against a stale base doesn't count.

**When `packages/ai-chat/` code or contract tests changed, make `npm run contract:manifest:check` your last command before hand-back.** Run it after the final commit's changes. Any later edit, even a test rename, can leave the manifest stale. To fix a stale manifest, follow the [manifest workflow](../packages/ai-chat/references/tests.md#guard-contract-edits-with-the-manifest).

Report a gate in your hand-back to the developer by showing it: the command you ran and what its output said. PR content follows [caic-pr](../.bob/skills/caic-pr/SKILL.md), which leaves out checks CI runs. "Tests pass" is a claim about the gate, not the gate — and a gate that goes green because an assertion was loosened, a case was deleted, a case was skipped, or a snapshot was regenerated to match current output is not the gate passing either. If you had to change a proof to get green, say which one and why; that is a finding, not a step. The result of a test that reads built output also names the build it ran against, or says that build freshness is unknown → [report the build with the test](commands.md#report-the-build-with-the-test).

Before declaring a task done, self-review the diff against this repo's review rubric — the `caic-review` skill carries it. Prefer a sub-agent for independence and to keep the main conversation lean. Act on **Blocker** findings before handing back; surface **Important** findings to the user.

**After you push, read the PR's first CI run before you call the task done** → [reading a pushed PR's CI](commands.md#reading-a-pushed-prs-ci). A red run means not done, even when the failure came in through the base. Fix it, or report it in your hand-back.

## Related guidance

- [Root AGENTS.md](../AGENTS.md) — repo router
- [code-patterns.md](code-patterns.md) — the code-authoring discipline a review checks against
- [conventions.md](conventions.md) — commits, branches, license headers, hooks
