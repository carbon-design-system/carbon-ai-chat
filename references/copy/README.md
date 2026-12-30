# Copy rules: how the words go, per copy type

This folder owns how the words go, for every surface this repo writes. Before drafting or revising any copy, including local drafts and final artifacts, apply [drafting.md](drafting.md). Then open the rules for your copy type.

**Each type has its own audience, rules, and gate.** Types 1 and 2 carry opposite instructions, so one set of rules can't serve all fourteen. Route before you write.

Voice is the part that does not vary: read [tone.md](../tone.md) once for the mandate, the constant voice, and the quick rules.

## Which kind of copy?

| # | Type | Rules (read before writing) | Lives in | Audience | Gate |
| --- | --- | --- | --- | --- | --- |
| 1 | Public JSDoc | [public-jsdoc.md](public-jsdoc.md) | `packages/ai-chat/src/types/` | Consumer developers, via TypeDoc and the MCP index | TypeDoc build |
| 2 | Internal comments | [internal-comments.md](internal-comments.md) | everything else under `packages/*/src/**`, both packages | Maintainers reading the source | Review |
| 3 | Docs-site pages | [docs-pages.md](docs-pages.md) | `packages/ai-chat/docs/` | Consumer developers | `reading-level`, and registered in `projectDocuments` |
| 4 | Storybook MDX | [storybook-mdx.md](storybook-mdx.md) | `__stories__/` in `packages/ai-chat-components/` | Developers evaluating a component | Clean `addon-a11y` on 6006 and 7007 |
| 5 | Example copy | [example-copy.md](example-copy.md) | READMEs and source comments under `examples/` | A developer copying a starting point | `npm run verify:example-readmes` |
| 6 | End-user UI strings | [ui-strings.md](ui-strings.md) | `packages/ai-chat/src/languages/en.json` | **The person using the chat** | The public-types surface |
| 7 | Agent guidance | [agent-guidance.md](agent-guidance.md) | `AGENTS.md`, `references/`, `.bob/skills/` | Agents | `validate:agents`, `validate:skills` |
| 8 | Commit bodies | [commit-bodies.md](commit-bodies.md) | the commit message | The reviewer walking the branch | Review |
| 9 | PR descriptions | [pr-descriptions.md](pr-descriptions.md) | `.github/pr-drafts/` | The reviewer, then anyone reading post-merge | `reading-level` on the draft |
| 10 | Issue and epic bodies | [issue-bodies.md](issue-bodies.md) | `.github/issue-drafts/` | Anyone deciding whether it concerns them | `reading-level` on the draft |
| 11 | ADR prose | [adr-prose.md](adr-prose.md) | `docs/adr/` | A host developer deciding whether a proposal concerns them, then a maintainer reading it later | `reading-level`, then [adr-review.md](../../.bob/skills/caic-adr/references/adr-review.md) |
| 12 | Error and console strings | [error-strings.md](error-strings.md) | thrown `Error`s and `consoleError` calls in `packages/*/src/**` | A host developer at runtime, in a console | Review |
| 13 | Package and repo READMEs | [readme-copy.md](readme-copy.md) | `README.md`, `packages/*/README.md` | A developer sizing the package up on npm or GitHub | `reading-level` |
| 14 | Review comments | [review-comments.md](review-comments.md) | PR review bodies, line comments, and self-review write-ups | **The author, a day later, with none of the code open** | Re-reading each finding cold |

Each rules file names its **structural owner**: the document that decides which sections exist and what goes in them. Read that too for anything net-new. Types 8 through 11 and type 14 split cleanly: the workflow skill owns the structure and the procedure, and this folder owns the wording.

| Type | Structure and procedure | Wording |
| --- | --- | --- |
| 8 | [conventions.md](../conventions.md#commits) | [commit-bodies.md](commit-bodies.md) |
| 9 | [caic-pr](../../.bob/skills/caic-pr/SKILL.md) | [pr-descriptions.md](pr-descriptions.md) |
| 10 | [caic-issue](../../.bob/skills/caic-issue/SKILL.md) | [issue-bodies.md](issue-bodies.md) |
| 11 | [caic-adr](../../.bob/skills/caic-adr/SKILL.md) | [adr-prose.md](adr-prose.md) |
| 14 | [caic-review](../../.bob/skills/caic-review/SKILL.md) | [review-comments.md](review-comments.md) |

Plan files have no row. [caic-plan](../../.bob/skills/caic-plan/SKILL.md) owns their structure. Apply [drafting.md](drafting.md) and [revision-pass.md](revision-pass.md) to plans and other local working drafts too.

## The loop

Follow [the steps in drafting.md](drafting.md#the-steps): read the rules, draft, measure, revise, gate. Read a type's structural owner too when you create a new artifact or change its structure. Use your row and [definition-of-done.md](../definition-of-done.md) to select checks for what changed. A prose-only internal comment needs a clarity review; it does not require a package build. Preserve any required check for executable behavior or rendered documentation.

**Types 3, 5, 7, 9, 10, 11, and 13 are where the number is trustworthy**, because they are plain markdown. The scorer reads any file you hand it but strips only markdown, so a type-4 MDX file scores its JSX as prose and comes back inflated. Types 1, 2, 6, 8, 12, and 14 are TypeScript, JSON, or not a file at all, so step 3 does not apply and step 4 does the whole job by hand.

## Related guidance

- [revision-pass.md](revision-pass.md): the revision method, staged prose, and word economy that bind all fourteen types
- [tone.md](../tone.md): the voice, quick rules, and grade ceiling that hold for every type
- [definition-of-done.md](../definition-of-done.md): the gates for the area a copy change lands in
- [caic-review](../../.bob/skills/caic-review/SKILL.md): holding a diff's copy to these rules, and the structural owner of type 14
- [caic-copy-reviewer](../../.bob/skills/caic-copy-reviewer/SKILL.md): the cold read before publishing, run by a separate agent that uses these rules files as its rubric
