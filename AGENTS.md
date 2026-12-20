This file provides guidance to agents when working with code in this repository.

It is a **router**: find your package and your task below, then read the linked file. Detail lives in [references/](references/) and in each package's own `AGENTS.md` — this file points, it does not restate.

## Always-on rules

A few things hold everywhere, regardless of what you touch:

- **`next` is the branch for the chat's next major version; `main` is the current release line.** When you find a bug on `next`, ask the user before you look for it on `main`. If `main` has it too, decide with the user whether to fix it there as well.
- **Tests and workspace deps read built output** (`dist/es/`, `es/`), not TS sources. A fresh checkout or worktree needs `npm install && npm run aiChat:build`. Before a test that reads built output, show the build is current; existing output or an earlier exit 0 is not proof → [build preflight](references/commands.md#build-preflight). Guidance-only edits need no build.
- **Ask before you start a build or watcher the user didn't request.** Most developers keep `npm run aiChat:start` running, and a parallel build races it.
- **Edit source, not generated output**: `dist/`, `es/`, `storybook-static/`, `storybook-react-static/`, `node_modules/`, `packages/ai-chat-components/custom-elements.json`, `packages/ai-chat/custom-elements.json`, `telemetry.yml`, and the release-owned `packages/ai-chat/docs/api/markdown/` and `packages/ai-chat/docs/api/symbol-index.json` → [docs guidance](packages/ai-chat/docs/AGENTS.md). Skip them in discovery and regenerate them with the documented commands. When a check needs them, inspect only a changed component's regenerated manifest entry or a changed symbol's locally rendered TypeDoc page.
- **Lint, format, and test through the npm scripts**, never the underlying binary. `npx prettier`, bare `eslint`, and `stylelint` drop the scripts' ignore globs and reformat generated output → [commands.md](references/commands.md).
- **A deny list blocks some actions for Claude Code, Codex, and Bob**: bare linters and test runners, `gh pr merge`, destructive git commands, and edits to generated output or agent setup. It lives in `tools/agent-denylist.json` and loads only when the agent starts at the repo root. It matches text, so CI is the real check. Agents can't edit the list; a person edits it, then runs `npm run sync:agent-config`.
- **UI changes meet WCAG 2.1 AA** → [accessibility.md](references/accessibility.md) (checklist, live-region patterns, announcer utilities). With browser automation available, also check the change visually.
- **Use sub-agents, when available, for independent reviews and parallel discovery.** A sub-agent sees none of this conversation, so its brief carries the goal, the constraints, and any approval it relies on, such as a build the user allowed. Do small lookups yourself.
- **Each GitHub write needs the user's permission for that action**, such as opening a PR, filing or editing an issue, or posting a review. Merge only when the user asks, and only through the merge queue → [conventions.md](references/conventions.md#merging).
- **Never force-push, push a stack, or rebase one without the user's permission** for that stack and destination. Once given, it covers later pushes of that stack to the same place → [pr-reviewability.md](references/pr-reviewability.md#get-permission-for-stack-pushes-and-rebases).
- **An agent never lists itself as author or co-author**: no `Co-Authored-By` trailer for a tool, no "Generated with" footer → [conventions.md](references/conventions.md#commits).
- **Edit skills in `.bob/skills/`.** The `.claude/skills/` and `.agents/skills/` trees are generated copies; refresh them with `npm run sync:skills` → [skills README](.bob/skills/README.md).

## Repository layout

- `examples/react/*` and `examples/web-components/*` — Vite examples; default port 3000 (override with `PORT=`). Exceptions that are not Vite: `frameworks-next/` (Next.js), `tests-jest-*` (Jest only).
- `docs/` — developer handbook, peer-dep history, architecture decision records. Not the consumer-facing site (that lives in `packages/ai-chat/docs/`).

## Which package am I editing?

Read that package's `AGENTS.md` before your first edit. Each one routes onward to its own topic references (architecture, services, tests, types…) with "read when" triggers — so this table stops at the package boundary.

| Editing… | Read |
| --- | --- |
| `packages/ai-chat/` | [packages/ai-chat/AGENTS.md](packages/ai-chat/AGENTS.md) |
| `packages/ai-chat-components/` | [packages/ai-chat-components/AGENTS.md](packages/ai-chat-components/AGENTS.md) |
| `packages/typedoc-theme/` | [packages/typedoc-theme/AGENTS.md](packages/typedoc-theme/AGENTS.md) |
| `demo/` | [demo/AGENTS.md](demo/AGENTS.md) |
| `examples/**` | [examples/AGENTS.md](examples/AGENTS.md) (+ [react](examples/react/AGENTS.md) / [web-components](examples/web-components/AGENTS.md) deltas) |

## What am I doing?

| Topic | Read |
| --- | --- |
| Writing or changing code, including Carbon flavor | [code-patterns.md](references/code-patterns.md) |
| Understanding why a public-API decision went the way it did | [docs/adr/README.md](docs/adr/README.md) |
| Commits, sign-off, branches, PR titles, merging, license headers | [conventions.md](references/conventions.md) |
| Building, testing, linting, or using prettier | [commands.md](references/commands.md) |
| Reading a pushed PR's CI | [pr-ci.md](references/pr-ci.md) |
| Adding a root-level Node script (`scripts/` vs `tools/`) | [commands.md](references/commands.md#scripts-vs-tools) |
| Choosing a gate before shipping, and reporting its result | [definition-of-done.md](references/definition-of-done.md) |
| Measuring a diff before review (PR size, complexity, coupling, smells, size vs precedent) | [measuring.md](references/measuring.md) |
| Writing copy of any kind: JSDoc, comments, docs, UI strings, errors, and commit, PR, issue, or ADR bodies | [references/copy/README.md](references/copy/README.md) for the rules per copy type; [tone.md](references/tone.md) for voice |
| Sizing a change, splitting it into PRs or a stack, or updating a stack | [pr-reviewability.md](references/pr-reviewability.md) |
| Editing an `AGENTS.md`, `references/`, or skill file | [authoring-agents-md.md](references/authoring-agents-md.md) |

Working drafts are git-ignored and never committed: plans in `.github/plan-drafts/{name}/`, PR descriptions in `.github/pr-drafts/`, issue bodies in `.github/issue-drafts/`, ADR drafts in `.github/adr-drafts/`. An ADR draft is the one that graduates — it moves into [docs/adr/](docs/adr/README.md) and is committed.
