# epic-authoring.md — authoring and running epics

When to group work under an umbrella epic, how to structure one, and how to track its children.

Load this when the user asks to "open an epic" or "plan out a big effort", when deciding whether a chunk of work is one issue or many, or when a plan's per-step breakdown needs projecting onto GitHub. Sub-issue commands are in [filing-issues.md](filing-issues.md).

## Epic vs. plain issue

An epic must pass a **two-part test** — it is _both_:

1. **Too big for one issue** — the work splits into multiple child issues, often interdependent or sequenced.
2. **Bounded and finishable** — it has a fixed scope and a describable done-state, so it can be closed.

Fail either test and it is **not** an epic:

- Fits in one PR → a plain issue.
- Open-ended feature area that never completes ("Prompt line development") → a **label or project**, not an epic. An epic-as-label keeps accreting children, so `percent_completed` is meaningless and the issue never closes. Avoid this shape.

## Structuring an epic

Fill in the [EPIC.yaml](../../../../.github/ISSUE_TEMPLATE/EPIC.yaml) form's sections the way [Body structure](../SKILL.md#body-structure) says. Three of them take more than the form can say:

- **Expected outcomes**: if a plan shaped the epic, carry over its Done when items without rewriting them — see [caic-plan](../../caic-plan/SKILL.md#the-spine). Every child's Done when traces back to one.
- **Decisions so far**: carry over each `D<n>` in the shaping plan that a user or host would notice, with its reason and what it rejected. Link accepted ADRs here too, since the epic form has no Constraints. Plan files are git-ignored, so this is the only copy the team sees. When the epic removes an API, reverses a default, or drops a behavior, suggest an [ADR](../../caic-adr/SKILL.md) and let the developer decide. Other fixed limits, and ways to build it, go under Details.
- **Out of scope**: name real exclusions. This boundary keeps an epic from drifting into a feature-area bucket.

If you can't write a crisp "out of scope" and a concrete done-state, the work is probably a label, not an epic — see the test above. An epic nobody has started may leave Out of scope empty until grooming. It still needs one outcome that could close it.

## Writing the Details section

**Never restate the children as a bullet list.** GitHub renders every child with its live title and state; a hand-kept copy is stale the first time one moves, closes, or gets regrouped. Point at the list instead, then spend the section on what the sidebar can't show.

When children group into sub-epics, give the grouping as a table — one row per sub-epic, one column for the surface it owns:

```markdown
Parent epic: #1486. The sub-issue list on this epic is the child record, so it is not restated here.

Children that share a surface get a sub-epic. The rest stay flat.

| Sub-epic | Surface                     |
| -------- | --------------------------- |
| #1930    | The writeable-element enum  |
| #1931    | Event bus and send pipeline |
```

Keep the prose that carries judgment: sequencing and known risks. That's the reason the section exists. Blockers between children are dependency links, not prose — see [Recording blockers](filing-issues.md#recording-blockers).

## Adding children

- Sub-issue creation and the database-**id** linking gotcha: see [filing-issues.md](filing-issues.md).
- A sub-issue may have only **one** parent — a child can't belong to two epics at once.
- Each child should be independently closeable and map to one PR's worth of work.

## Tracking progress

The parent's `sub_issues_summary` reports `total`, `completed`, and `percent_completed`. Read it with:

```bash
gh api repos/<owner>/<repo>/issues/<parent> --jq .sub_issues_summary
```

For the actual child list, paginate:

```bash
gh api --paginate "repos/<owner>/<repo>/issues/<parent>/sub_issues?per_page=100"
```

The summary count can lag a cached read; when the summary and the paginated list disagree, trust the list.

## Grouping and ordering

- Keep related children together and order them roughly in the sequence they'll be tackled, so the epic reads as a plan.
- Ordering is intent; a hard blocker is a dependency link. Record it with the `blocked_by` API — see [Recording blockers](filing-issues.md#recording-blockers) — and keep the epic body for the reason, not `Blocked by: #N` in place of the link.
- When a child grows its own multi-issue scope, spin it into its **own** epic and link the two — don't nest sub-issues arbitrarily deep or overload one epic past its bounded scope.

## Related guidance

- [caic-issue](../SKILL.md) — writing the child issues
- [caic-plan](../../caic-plan/SKILL.md) — shaping the effort into a plan first; the epic is projected from it
- [issue-bodies.md](../../../../references/copy/issue-bodies.md) — how to word an epic body, and the gate before filing
- [tone.md](../../../../references/tone.md) — voice and quick rules for the epic body
- [Root AGENTS.md](../../../../AGENTS.md) — repo overview and pointer index
