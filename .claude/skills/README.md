# Agent skills

This repo's task workflows live here as skills. Each entry point carries its shared procedure and routes to details the task needs. Use them to propose a decision, plan work, draft or file an issue, write a PR description, review changes, or write or review copy.

The one skill that is not a procedure is [caic-copy-writer](caic-copy-writer/SKILL.md). It owns the wording for every surface this repo writes. The others carry structure and procedure, and point there for the words.

Skills exist because always-on guidance and task guidance need different delivery. A convention has to be loadable at any moment, so it stays in [references/](../../references/) and the root [AGENTS.md](../../AGENTS.md) routes to it. A task procedure is only needed while doing that task, and a skill matches that shape: its `description` is always in context so it can trigger itself, while its body loads only when invoked.

## The skills

| Skill                               | Use it when                                                                        | Also carries                          |
| ----------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------- |
| [caic-adr](caic-adr/SKILL.md)       | proposing a decision consumers will feel, for feedback, and keeping it as the record | the ADR-review rubric it closes with  |
| [caic-plan](caic-plan/SKILL.md)     | planning against an issue you've picked up, or shaping a big effort into an epic   | the plan-review rubric it closes with, and the API contract locks |
| [caic-issue](caic-issue/SKILL.md)   | filing an issue that states a problem and the outcomes that close it               | epic authoring, for umbrella work     |
| [caic-pr](caic-pr/SKILL.md)         | drafting a PR description                                                          | the architecture diagram rules        |
| [caic-review](caic-review/SKILL.md) | reviewing a diff, including self-review before marking a task done                 | PR posting, and large-diff triage     |
| [caic-copy-writer](caic-copy-writer/SKILL.md) | writing any copy this repo ships — JSDoc, docs pages, READMEs, UI strings, thrown errors, review findings, and the bodies of commits, PRs, issues, and ADRs | a rules file per copy type, the revision pass under all of them, and the steps for starting a cold review |
| [caic-copy-reviewer](caic-copy-reviewer/SKILL.md) | reading copy cold before it's published: a PR description, issue, ADR, posted review, or the copy in a diff under review. It runs as a separate agent with no conversation | a worked example. Its rubric is caic-copy-writer's rules files, so a change there changes both skills |
| [caic-write-example-test](caic-write-example-test/SKILL.md) | adding or changing the Playwright test for an example: target, spec, run, coverage | a pitfalls file for assertions that pass without proving anything, and a prompt to hand to a new agent session |

`carbon-builder` also lives here. It is a vendored Carbon Design System skill from upstream, not a repo workflow — the sync and mirror rules below apply to it, but its content is not ours to edit.

## Three copies, one source of truth

Each assistant looks for skills in its own directory: IBM Bob reads `.bob/skills/`, Claude Code reads `.claude/skills/`, Codex reads `.agents/skills/`, and Copilot reads the last two. None of them reads a shared location, so the tree is stored three times — and **this one is canonical**, since most contributors here work in Bob. The other two are generated from it:

```bash
npm run sync:skills      # regenerate the mirrors from here
npm run validate:skills  # check the mirrors, frontmatter, and links
```

All three are committed, because an assistant has to find its skills in a fresh clone. They sit at the same directory depth, so relative links inside a skill resolve identically in any of them.

Edit this copy and sync — never edit a mirror, it gets overwritten. `validate:skills` runs in `ci-check` and in CI, and fails on drift between the trees, a `SKILL.md` whose frontmatter `name` doesn't match its directory, a frontmatter value YAML would silently truncate, or a broken link inside a `caic-*` skill.

Bob and Claude Code expose each skill as a slash command — `/caic-adr`, `/caic-plan`, `/caic-issue`, `/caic-pr`, `/caic-review`, `/caic-copy-writer`, `/caic-copy-reviewer`, `/caic-write-example-test`. Codex lists the same eight under `$`.

## Authoring

Conventions for adding or changing a skill — naming, frontmatter, what belongs in a skill versus in `references/` — are in [authoring-agents-md.md](../../references/authoring-agents-md.md).
