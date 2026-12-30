---
name: caic-issue
description: Draft or file a GitHub issue with a problem, outcomes, and settled constraints. Use when asked to write up a task, file an issue, or break an epic into sub-issues; implementation and proofs belong in the plan.
---

How to write a good issue in this repo.

**Before drafting any copy**, read [drafting.md](../../../references/copy/drafting.md) and follow its steps. The type is 10, [issue-bodies.md](../../../references/copy/issue-bodies.md). This includes local drafts. Reuse files already loaded, and skip the copy README.

## Read what the task needs

| Task | Read |
| --- | --- |
| Draft an issue | This file |
| Draft an epic, for work that splits into several issues | This file and [epic-authoring.md](references/epic-authoring.md). Shape the epic with [caic-plan](../caic-plan/SKILL.md) first |
| File on GitHub, link a sub-issue, or record a blocker | [filing-issues.md](references/filing-issues.md), before the first `gh` command |
| Amend an agreed outcome, or move an old issue onto the current form | [updating-issues.md](references/updating-issues.md) |

## What an issue is

An issue states a problem, the outcomes that close it, and anything already settled. It does not choose the fix. The developer who picks it up owns the design: they plan against the issue with [caic-plan](../caic-plan/SKILL.md), and that plan holds the acceptance criteria, their proofs, and any API contract.

Work in this order:

1. **Write the issue.** State the problem, the outcomes, and the choices you already made. Read enough code to know the work is possible, then stop.
2. **The team grooms it.** They agree on behavior and scope.
3. **Plan it at pickup**, once someone starts the work.

If you explored or planned first, copy each choice a user or host would notice into [Decisions so far](#where-a-choice-goes). Plan files are git-ignored, so the team never sees a reason left in one.

The issue forms own the sections. This skill owns the procedure. **How the words go is [issue-bodies.md](../../../references/copy/issue-bodies.md)** — type 10 — including the title, the reading-level gate on the draft, and the claim-before-scaffolding rule that bites hardest here.

## Title style

How to word one: [issue-bodies.md](../../../references/copy/issue-bodies.md). The only mechanical rule is the prefix, and there isn't one for `gh`-filed sub-issues — the [DEVELOPMENT_TASK.yaml](../../../.github/ISSUE_TEMPLATE/DEVELOPMENT_TASK.yaml) form prepends `[Task]: ` for scannability in lists, and a `gh`-filed issue goes without.

## Body structure

**The form is the only list of sections.** Open [DEVELOPMENT_TASK.yaml](../../../.github/ISSUE_TEMPLATE/DEVELOPMENT_TASK.yaml), or [EPIC.yaml](../../../.github/ISSUE_TEMPLATE/EPIC.yaml) for an epic, and follow it, so your issue reads like one a teammate files by hand:

1. Write one `### <label>` section per `textarea` field, in file order.
2. Do what the field's `description` says. Its `placeholder` is a sample, not text to copy.
3. Leave out an optional field you have nothing for. Don't write "None."
4. Skip `markdown` and `checkboxes` fields.

The rules below add what the form has no room for.

## Done when

Each box is one outcome that has to hold before the issue closes. The developer's plan turns each into acceptance criteria with proofs — see [caic-plan](../caic-plan/SKILL.md#acceptance-criteria) — so the issue names the outcome and stops.

- **One outcome per box.** If it needs an "and", split it — a half-true box can't be ticked.
- **Observable from outside.** Say what a user, a host developer, the type surface, or the build sees — not which function changes. "A partial config still inherits the default field by field" is an outcome; "route all three sites through the merged config" is a fix.
- **Add an example when the result depends on a starting state, order, timing, or a failure.** Indent one line under the box: "Given <state>, when <action>, then <result>." Add a second only when a failure or a repeat ends differently. Skip it when the box is already plain.
- **No proofs.** An example shows the outcome; it doesn't name a test. Leave out spec paths, test names, commands, and the definition-of-done gate. Choosing the proof is part of planning, and a named test is usually a named fix in disguise.
- **No box answers an open question.** Settle the question first, or name the case the box leaves out.
- **Nothing new here.** Every outcome projects a parent one level up — an epic outcome, or the Goal on a standalone issue. The rule is [the spine](../caic-plan/SKILL.md#the-spine).

## Where a choice goes

| What you have | Section |
| --- | --- |
| A choice about what a user or host sees, or what is in scope, that the team can still change | Decisions so far |
| A rule nobody can change here, such as an accepted ADR | Constraints |
| A way to build it, such as which module or type to change | Possible approaches, with its tradeoff. Don't pick one |
| Something you don't know | Open questions |

An issue may choose an outcome. It never chooses the fix.

Write each entry under Decisions so far in three parts, as the form's sample shows: Chose, Because, Rejected.

- **Record only what a person or a written source decided.** That means the user, a comment, a plan the user approved, or an ADR. Never add a choice, a reason, or a rejected option of your own. If a part is missing, ask the user. If they don't know, write "not recorded" for that part.
- **Skip the entry only when the user says nothing was rejected.** Then it wasn't a choice.
- **A proposed ADR covers it?** Link the ADR and say in one line what it proposes. With no ADR, suggest one if the choice passes the [ADR test](../../../docs/adr/README.md#when-to-write-one).
- **After grooming, keep the entries.** They are the record of why.

## Public API

An issue doesn't lock an API shape. Material, unresolved public behavior takes a contract proposal during planning — see [api-contract.md](../caic-plan/references/api-contract.md). A settled compatibility requirement goes under Constraints. Routine wording fixes need no new proposal.

## Drafting the body

Draft the body into `.github/issue-drafts/<kebab-case-slug>.md` and file it with `--body-file`. That directory is git-ignored, so drafts stay local. Use `###` headings: the form emits `### <label>` per field, so a form-filed issue is `###` by construction and a `gh`-filed one has to match.

Keep the draft in sync with the live issue whenever you edit one — correcting only the GitHub copy means the next edit from the draft silently reverts it.

**When the draft is finished, have it read cold**, even for a draft-only request: run the cold review on it, type 10, per [cold-review.md](../../../references/copy/cold-review.md). The reviewer also explains each entry under Decisions so far back to you. Rewrite any entry it can't explain, because the team won't follow it at grooming either. If the reason is what's missing, ask the user. Leave "not recorded" as it is. Wait for its findings and act on them before you hand back or file. An amendment comment gets one too.

## Before anything is filed

For a draft request, stop at the file. When filing is requested, finish the body and checks before posting. Use authorization already given for that action and destination; ask only about missing scope or a new external action. The same rule covers amendment comments and edits to a live issue.

Then read [filing-issues.md](references/filing-issues.md) before the first `gh` command.

## Internal vs. external

- **Internal work** → the [DEVELOPMENT_TASK.yaml](../../../.github/ISSUE_TEMPLATE/DEVELOPMENT_TASK.yaml) form, or a blank issue following the body structure above.
- **External reporters** → the typed forms ([BUG_REPORT.yaml](../../../.github/ISSUE_TEMPLATE/BUG_REPORT.yaml), [FEATURE_REQUEST_OR_ENHANCEMENT.yaml](../../../.github/ISSUE_TEMPLATE/FEATURE_REQUEST_OR_ENHANCEMENT.yaml), and siblings). Don't route internal tasks through these.

## Related guidance

- [caic-plan](../caic-plan/SKILL.md) — planning against an issue once someone picks it up
- [issue-bodies.md](../../../references/copy/issue-bodies.md) — how to word the body and the title, and the gate before filing
- [tone.md](../../../references/tone.md) — voice and quick rules for the issue body
- [caic-pr](../caic-pr/SKILL.md) — turning a completed issue into a PR description
- [Root AGENTS.md](../../../AGENTS.md) — repo overview and pointer index

Task input from the user, if any: $ARGUMENTS
