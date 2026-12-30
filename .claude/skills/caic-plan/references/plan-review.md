# plan-review.md — reviewing a plan before execution

How to review a plan before any code is written. The planning-phase analog of [code review](../../caic-review/SKILL.md).

Load this when closing out a planning session (the `caic-plan` skill ends here), or when the user asks you to "review the plan", "look over PLAN.md", "check the design", or "give feedback before I start".

## Choose the review mode

- **Feedback only:** a standalone review request returns findings and leaves plan files unchanged. Include unresolved decisions in the review; do not start a revision or interview unless requested.
- **Review and revise:** when the user asks for edits, or you are reviewing a plan you just authored, incorporate verified corrections. Preserve approved scope and choices.

Use the user's wording and prior instructions to choose. Ask only when the distinction remains unclear and affects the next action. Sub-agents assigned to review return findings unless their brief also authorizes edits.

## Which level are you reviewing?

A plan is two documents with different jobs. Establish the level first:

| Level | Document | What a review is looking for |
| ----- | -------- | ----------------------------- |
| Shaping | `PLAN.md`, or an epic draft | Boundaries, traceability, and whether the work is carved right |
| Implementation | `PLAN-{N}-*.md` | Whether every claim about the codebase holds |
| Both | A single-step `PLAN.md` | The shaping questions, then Phases 1–3 on its implementation sections |

Phases 1–3 below are written at implementation depth. **For a shaping plan, use [the shaping pass](shaping-review.md#reviewing-a-shaping-plan)** instead. Phases 4 and 5 apply only in revision mode and only when a decision or edit remains.

Reviewing an ADR is a third thing again, with its own rubric: [adr-review.md](../../caic-adr/references/adr-review.md).

Don't ask a shaping plan for file-and-line proof. At that level, "we will extend the existing config merge" is a direction, not yet a claim, and the step may not survive the review.

## The core principle

**Every claim in the plan is a hypothesis.** "The codebase already has X" or "function Z does W" may not match the code today. Verify it before commenting. Two failures are common:

1. **Believing the plan.** Reviewing a plan against itself always approves it.
2. **Contradicting the plan from a partial read.** If you skim a file and the plan looks wrong, read the rest before you call it a blocker. False blockers cost as much as missed ones.

## Phase 1 — Read the plan

- Read the overview and the plan files in the requested review scope, including dependencies that affect them. For a whole-plan review, read every step.
- List the **load-bearing claims**: what the plan says about existing code and depends on, such as "field X already exists with shape Y" or "component A integrates with B through C".
- Distinguish **design judgments** from source facts. Evaluate choices such as API shape or error semantics against the outcomes and constraints. For a material, unresolved decision, an [ADR](../../caic-adr/SKILL.md) may help; the developer decides. Cite existing decisions for settled behavior. Preserve useful rationale in the eventual PR or documentation before requested plan cleanup.
- Check **behavior gaps** relevant to the change: for example, what produces a new public state or how overlapping calls behave. Flag an omission when it leaves a material choice to the executor. Routine copy corrections do not need a new API contract or an unrelated edge-case matrix.

  Check that every criterion a host can notice is labeled, and that a breaking one names its migration entry. Propose a relevant criterion and proof for each material gap. In revision mode, incorporate agreed corrections in [Phase 5](#phase-5--update-the-plan-files). In feedback mode, the finding is the deliverable.

## Phase 2 — Verify the load-bearing claims

For each load-bearing claim, read the cited code and enough surrounding context to verify it. Use sub-agents for independent investigations when available and useful. Distinguish these results:

- **Verified.** Cite the source.
- **Partly verified.** Identify the unchecked detail or correction.
- **Contradicted.** State what the source shows and how the plan should change. Lead with these.

**For an integration with a component, library, or framework, read enough to know its actual contract.** A search for a class name isn't enough. For a complex one, such as an editor, a routing layer, or an event bus, read its render, lifecycle, and event paths in full.

If you're still not sure, say so: "60% sure this is wrong; needs deeper read".

## Phase 3 — Write the review

For a substantial review, use the sections below. Omit empty sections and combine them for a small plan.

### 1. General API/design feedback (terse)

≤ 6 bullets covering the design-judgment items from Phase 1. Naming, API shape, deprecation behavior, error policies, abstraction boundaries. Anything that would change the public surface or the mental model. The author reads this section first, so keep verification detail out of it.

Check the spine too — questions 1 and 7 of [the shaping pass](shaping-review.md#reviewing-a-shaping-plan) apply at this level as well.

### 2. Verified vs. contradicted claims

Lead with contradicted claims. Cite file paths and line numbers using clickable links. Identify the plan's claim, then state what the code actually does. Summarize successful verification rather than repeating the plan.

Each defect should propose a concrete fix.

### 3. Per-PR adjustments (or per-section)

For each PR / section / phase the plan defines, list the specific changes in scope or approach based on what verification surfaced. Keep these terse — bullets, not paragraphs.

### 4. Execution readiness

For an implementation plan, read the implementation sections as their executor would, using [the checklist](writing-plans-well.md#ready-for-a-cold-executor). Note what you had to discover that the plan didn't say. Mark a miss **Blocking** when the executor must make a consequential choice, must pick between several files, symbols, or commands that a search wouldn't settle, could satisfy a criterion two ways, or has no Stop and report section. Mark everything else **Optional**, extra detail included. A Blocking miss is a remaining blocker at hand-back. If you reviewed in the context that wrote the plan, say so: that read isn't cold. Skip this section for a shaping plan.

### 5. Open questions for the user

List only unresolved decisions that affect scope, correctness, or execution. Give concrete options where useful. Reuse decisions already supplied, and resolve factual questions from the source.

## Phase 4 — Resolve decisions

**In feedback mode, stop after the review.** Open questions can remain listed for the author.

In revision mode, ask only for decisions you cannot resolve from the request, prior answers, or source. Group independent questions; ask dependent ones in sequence. Update settled parts while an answer is pending, leaving dependent changes unresolved. Record answers in the plan when editing is authorized.

## Phase 5 — Update the plan files

**This phase applies only in revision mode.** Once the relevant decisions are settled:

- Update each plan file to bake in the resolved decisions.
- Replace contradicted claims with verified facts.
- Tighten ambiguous sections.
- Add cross-references where decisions in one PR affect another.

Return the updated plan links, remaining blockers, and review evidence. The revised files should stand on their own. Do not imply that the review authorized implementation or publication.

## Style

- Terse. Plan authors read for action items.
- File-and-line citations beat long quotes. The user can click through.
- Calibrate confidence. "Verified" / "Slightly off" / "60% sure" / "Speculative" mean different things; mark each finding accordingly.
- Apply the ambiguity test to every criterion: if two competent readers could satisfy it differently, it is not a criterion yet. This needs no code open.
- Flag a criterion that restates the implementation. "Returns the merged config" is the code the plan already asked for, so it can't fail on its own; "a partial config inherits the default field by field" can. [writing-plans-well.md](writing-plans-well.md#acceptance-criteria) draws the same line.

## When the plan is small

Collapse the phases: read, verify the one claim, comment. The core principle still holds.

## Related guidance

- [shaping-review.md](shaping-review.md) — read instead of Phases 1–3 when the plan under review is a shaping plan
- [caic-plan](../SKILL.md) — the authoring rubric this review closes out
- [writing-plans-well.md](writing-plans-well.md) — read when a finding is about how a criterion or a section is worded
- [caic-review](../../caic-review/SKILL.md) — the same discipline applied to a diff
- [Root AGENTS.md](../../../../AGENTS.md) — repo overview and pointer index
