# review-passes.md: one dimension per pass, and how the passes merge

Load this once the review is scoped and before you read the diff for findings: it carries the check that runs on every review, picks the rest of the passes from the changed paths, briefs them, and merges what they return.

## The check that runs every time

Run this pass whatever the diff touches. It scores the change against what it had to satisfy, which no per-path checklist can see.

- **Open the issue the work closes** (for a self-review, the issue or ask the task came from) and read its comments too. Walk its Done when and Constraints against the diff. An outcome the diff misses, or a constraint it breaks, is a **Blocker** until an agreed amendment on the issue says otherwise. A diff that ships what Decisions so far rejected is **Important**.
- **List what a user or host will notice in the diff**, such as a new default or a dropped event. Find each one in the PR's Public API changes or Changelog. In a self-review, find it in the brief's labeled criteria, and skip this check when the work had no plan. A missing one is **Important**, never a Blocker on its own.
- **Walk the proofs next**: the plan's acceptance criteria for a self-review, the PR's Testing / Reviewing steps for someone else's PR. A proof the diff doesn't satisfy is a **Blocker**.
- **Compare the shipped shape against any API proposal comment** on the issue. A difference with no follow-up in the thread is **Important**, and the fix may be a comment rather than a code change.
- **Read any ADR the issue or its epic cites**, both its Proposal and its Decision, and walk the diff against them too. A diff that contradicts an accepted ADR is a **Blocker** until a new ADR supersedes it; an implementation PR is not where a recorded decision gets reversed.

## Hand a self-review to fresh eyes

The author runs a self-review per [self-review.md](self-review.md). This section is the brief for its reviewer, and for any re-review the reader of the hand-back asks for.

- **Hand the diff to a new sub-agent each time when you have one.** The context that wrote the diff already justified every choice in it, and re-reading it there replays those justifications instead of testing them. Never continue an earlier reviewer, and never use a sub-agent that starts with a copy of your conversation.
- **Pass the requirement, withhold the defense.** The sub-agent gets the diff, this rubric, and what the work had to satisfy: the issue (its Done when, its Constraints, its Decisions so far, and any amendment or API proposal in its comments) or the user's ask, any ADR it cites, and your plan's acceptance criteria and contract. It does not get your design notes, the options you ruled out, or the plan's own Decisions and commentary. The requirement is what the review scores against; your reasoning is the bias you're trying to escape. A concern you already resolved comes back cheap. Answer it in a line, and if the answer was worth having, it belonged in a comment or an ADR.
- **Pass the facts it can reuse.** Give the gates already run at the current head, each as its command and result, and any build approval the user gave.
- **Withhold any earlier review.** On a re-review, don't pass its findings, which ones you fixed, or your declines and reasons, and don't say it's a re-review. A reviewer told "check the fixes" reads only the fixes.
- **Paste this into the brief as written:** "You are reviewing a self-review. Return findings; edit nothing; start no further review. List every Blocker and Important; the caps on how many to list don't apply. Read the diff, the files it touches, the guidance the rubric sends you to, and what this brief names. Don't read `.github/plan-drafts/` or commit messages. List the passes you ran under **Checked**."

## Pick the passes from the changed paths

One pass over every check spends its attention on the first dimension and skims the rest. Split the review into independent passes, each holding the whole diff and one job. Pick the passes from the changed paths. A docs-only diff gets two of them, not the whole table:

| Changed | Passes |
| --- | --- |
| Any code | correctness & security, simplicity & scope creep, test coverage |
| `*.scss`, or any component | accessibility, prefix & SCSS, component placement & trapped logic |
| `AGENTS.md`, `**/references/**`, `.bob/skills/**`, `.github/copilot-instructions.md` | spec conformance, tone & docs |
| Any other `*.md`, or JSDoc on public types | tone & docs |
| `package.json` | dependencies |
| Always | Done when, constraints, proofs & ADRs |

Markdown that tells an agent what to do is a specification, not copy. The spec-conformance pass asks whether an agent following the changed text does the right thing, and holds it to [authoring-agents-md.md](../../../../references/authoring-agents-md.md): the line budget, one topic per file, a "read when" trigger on every reference link, and the Related guidance footer.

Skip the split when a single reading holds the whole diff in view. Splitting a handful of lines across five passes is ceremony.

When the diff changes copy that ships, also start the [cold copy reviewers](#start-the-cold-copy-reviewers).

## Start the cold copy reviewers

The tone & docs pass holds the diff's copy to its type rules, but it reads with the diff and the requirement open. A cold copy reviewer, [caic-copy-reviewer](../../caic-copy-reviewer/SKILL.md), reads the copy as its reader meets it. You, the orchestrator, start them beside the passes; a pass never does. Prepare the arguments per [cold-review.md](../../../../references/copy/cold-review.md).

- **One reviewer per changed copy type, at most three.** Group a type's changed surfaces into one argument: a copy file with a `File: <path>` line above each surface, or for types 1 and 12, a list of `path:start-end` ranges. Past three types, take the three with the most changed copy and list the rest under **Not verified**.
- **Skip types 2 and 7.** The code and spec-conformance passes already read internal comments and agent guidance with their readers' surroundings.
- **Pass `cold-only`**, so the reviewer skips the rules pass that tone & docs already runs. Pass the copy, never the diff.
- **They run one at a time in Claude Code.** Each holds your turn until its findings return.
- **Merge their findings at synthesis.** They join the passes' findings at refute and synthesis, merged by the same root-cause test, so a tone & docs finding on the same words is a duplicate. The review returns them as its own, and the author acts on them like any pass's. The caller steps in cold-review.md don't apply here: no restatement check, no re-run, no hand-back line. In a self-review, a re-review is the re-run.
- **A re-review starts them again**, with arguments rebuilt from the current diff. Nothing from the earlier copy review reaches them.
- **If you can't start them**, because the host has no nested spawn or you are a self-review reviewer at the depth limit, run the reviewer's steps in place with `cold-only`. List each under **Checked** as "Cold copy review, type N: Same-context review, not cold". You hold the diff and the requirement, so that read is never cold.

## Brief every pass the same way

Dispatch them in parallel when the harness gives you sub-agents (see [AGENTS.md](../../../../AGENTS.md)); run them as separate sequential passes when it doesn't. Either way, every pass gets the same brief: the diff, this rubric by path, its one dimension, and the `AGENTS.md` files governing the paths it holds ([repo-checks.md](repo-checks.md)). The finding shape and [What isn't a finding](writing-findings.md#what-isnt-a-finding) travel with the rubric. A pass told only to find things will manufacture findings to justify itself.

A pass returns its findings, plus one line on what it couldn't verify and which gates it ran, for the summary's **Not verified** and **Checked**. It returns no verdict, no cap, and no ranking. It can't rank what it can't see.

## Refute before you synthesize

The caps cut volume, never falsity: a wrong Blocker is unique, top-ranked, and never dropped, so it survives every other step. Take each finding and argue the other side. Name the code path that makes it wrong. A finding you can't refute ships; one you can, dies silently. Hand this to a sub-agent with the diff and the findings, not the passes' reasoning, when the harness has one; run it as your own last pass when it doesn't.

## Synthesize before you write anything

Merge the passes, then read them against each other before you rank. Two findings are duplicates when they name the same root cause, not merely the same line. On a merge, keep the higher severity and union the fixes. Where two passes cite the same file or symbol for different reasons, decide whether you hold two findings or one larger defect neither pass could see alone. A finding you create here is new, so refute it before it ships. Surviving refutation twice says nothing about the claim that joins them. Then rank by severity, apply the caps, and write the verdict per [Output expectations](../SKILL.md#output-expectations). Skip this and you ship N reviews stapled together.

## Related guidance

- [caic-review](../SKILL.md): the rubric every pass is briefed with
- [evaluating-changes.md](evaluating-changes.md): read when a pass needs its checklist: docs and text, code, or test coverage
- [repo-checks.md](repo-checks.md): read when briefing a pass: the `AGENTS.md` chain governing its paths, and the gates that already ran
- [writing-findings.md](writing-findings.md): read when a pass writes its findings: worked examples, and what isn't a finding
- [large-diffs.md](large-diffs.md): read when the diff is too big to read evenly: rank the files before the passes start
