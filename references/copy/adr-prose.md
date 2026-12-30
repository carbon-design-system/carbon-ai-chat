# adr-prose.md: ADR prose (type 11)

Load this before writing the body of a numbered ADR under `docs/adr/`. Structural owner: [caic-adr](../../.bob/skills/caic-adr/SKILL.md) and [docs/adr/template.md](../../docs/adr/template.md), which own the sections and what each settles.

**An ADR has two readers.** First, a host developer deciding from one screen whether a proposal concerns them. Later, a maintainer holding a diff up against what was decided. The top of the page is for the first reader and the Reference is for the second.

- **Open the Summary and Motivation with the problem, in plain language.** Say who is affected and what goes wrong before any type name, file path, or internal term. Write it for a developer who uses the chat but has never read its source.
- **State the proposal as a claim, not a history.** "The SDK ships as an entry point in `@carbon/ai-chat`," not "after considering several packaging options…". What was considered belongs in Alternatives, or in the discussion when the record leaves that section out.
- **Claim before scaffolding.** Summary and Proposal carry the ask. Together they stay larger than Motivation and the optional sections behind Proposal.
- **Show code before prose in Proposal, and in Consumer impact when a record has one.** A sample of what a host writes carries a surface faster than a paragraph about it. Words carry only what the code can't show.
- **Make Reference precise enough to review a diff against.** State defaults, failure paths, and timing as facts. A hedge here reads as two allowed behaviors.
- **Use the contract's native form in Reference**, per [caic-adr](../../.bob/skills/caic-adr/SKILL.md): commented types for APIs, CSS and markup for styling, tables for policy. Read code comments for plainness; `reading-level` cannot score them.
- **Describe costs as what a host experiences.** "Your build fails with a missing-module error," not "the peer dependency is no longer auto-installed." Evidence from the source goes in your hand-back to the developer, never as file:line citations in the ADR or the PR description.
- **Gloss an internal name on first use**, and in the clause that links another ADR, epic, or issue, say what it decided. Years later, half of those links are closed.
- **Address the reader as "you."** Per [tone.md](../tone.md), write "this proposal", not "we propose".

Apply [the shared skim-reading rule](drafting.md#write-for-readers-who-skip-to-code) before drafting. Keep the decision and its limits in the main text; put supporting research in an appendix per [caic-adr](../../.bob/skills/caic-adr/SKILL.md#write-reference-in-the-contracts-native-form).

## Gate

1. **`npm run reading-level -- docs/adr/<file>.md` at grade 10 or below.**
2. **Read the Summary alone, then skim headings, tables, and code.** Both paths must give a truthful picture. The score is blind to buried constraints and repeated examples.
3. **Review against [adr-review.md](../../.bob/skills/caic-adr/references/adr-review.md).**

**The reader arrives with:** The ADR and its links, arriving from the RFC discussion.

## Related guidance

- [drafting.md](drafting.md): the draft, measure, revise steps
- [README.md](README.md): the routing table
- [caic-adr](../../.bob/skills/caic-adr/SKILL.md): the sections, the review, and opening the discussion
- [revision-pass.md](revision-pass.md): the tightening pass, and the claim-before-scaffolding rule
- [issue-bodies.md](issue-bodies.md): the same plain-language opening, for issues
