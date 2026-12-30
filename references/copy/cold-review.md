# cold-review.md: have copy you wrote read cold before it ships

Load this when copy you drafted is about to leave the machine, or when a workflow skill sends you here. [caic-copy-reviewer](../../.bob/skills/caic-copy-reviewer/SKILL.md) is the reviewer: a separate agent that reads the copy with only what its reader has, and follows only the links the copy gives. You wrote the copy, so you can't see where it leans on what you know.

**TL;DR:** Save the copy to a neutral file, start the reviewer with three arguments, wait for its findings, check its restatement against your intent, then fix or decline each finding.

## When to call it

| Caller | When | Type |
| --- | --- | --- |
| [caic-pr](../../.bob/skills/caic-pr/SKILL.md) | Before hand-back or submit | 9 |
| [caic-issue](../../.bob/skills/caic-issue/SKILL.md) | When the draft is finished, draft-only requests too; also amendment comments | 10 |
| [caic-adr](../../.bob/skills/caic-adr/SKILL.md) | Review before the PR, beside the adr-review sub-agent | 11 |
| [caic-review](../../.bob/skills/caic-review/SKILL.md), orchestrating | Beside the passes, when the diff changes shipped copy, per [review-passes.md](../../.bob/skills/caic-review/references/review-passes.md#start-the-cold-copy-reviewers) | Each changed type, at most three |
| caic-review, posting | Before an authorized GitHub post, per [reviewing-a-pr.md](../../.bob/skills/caic-review/references/reviewing-a-pr.md#posting-the-review) | 14 |

Not for plans, commit bodies, or conversation replies. A review that isn't posted, such as a self-review hand-back or findings returned in the conversation, keeps the in-context re-read in [review-comments.md](review-comments.md#gate).

## Pass three arguments, and nothing else

1. **The copy**, saved to a scratch file outside the repo with a neutral name, `<scratch>/copy.md`. Never pass the draft's own path: its slug can carry an issue number. For source copy (types 1 and 12), pass one or more `path:start-end` ranges instead, and the reviewer reads each at the ref. When the copy lives in a repo file, put `File: <path>` above it, so the reviewer can resolve its relative links.
2. **The type number** from the [copy-type table](README.md#which-kind-of-copy).
3. **The ref** links resolve against: `main` for an issue or amendment, the PR head SHA for a PR description or a posted review (`<base>...<head>` when the PR's base isn't `main`, such as a stacked layer), and the commit the copy ships in for repo files. Pass `worktree` when the linked files have uncommitted changes.

`caic-review`'s orchestrator adds a fourth, `cold-only`, because its tone & docs pass already runs the rules.

**Withhold everything else**: the conversation, the task request and the plan, the source issue unless the copy links it, your intent, the options you weighed, earlier drafts and reviews, the diff, and any steer such as "check that X is explained". The reader has none of it. The reviewer reads the diff itself for types 8 and 9, whose reader sees one.

## Start the reviewer

| Host | Start it with | Waits for findings |
| --- | --- | --- |
| Claude Code | The `caic-copy-reviewer` skill, with the arguments. Its `context: fork` starts a sub-agent | Yes |
| IBM Bob | A subagent with `fork_context` off and the message "Read `.bob/skills/caic-copy-reviewer/SKILL.md` and follow it as the reviewer. Arguments: …" | Yes |
| Codex, or another host with a sub-agent tool | The same message, naming `.agents/skills/caic-copy-reviewer/SKILL.md` | Per host |

Wait for the findings before you hand back, submit, or post.

**With no usable sub-agent tool**, or when the spawn is refused or the host runs the work itself, use the fallback:

- **Run the reviewer's steps in place**, skipping its role check, and label the output "Same-context review, not cold". Never report a cold review you didn't run.
- **Save the arguments and the copy path** beside the draft in its git-ignored folder, or in the hand-back when there is no draft file.
- **Offer the fresh-session run**: a new session passes the reviewer the same arguments.

A `caic-review` reviewer sub-agent that can't start its own follows [review-passes.md](../../.bob/skills/caic-review/references/review-passes.md#start-the-cold-copy-reviewers) instead.

## Act on the findings

These steps bind the authoring callers: caic-pr, caic-issue, caic-adr, and caic-review when it posts. Inside a caic-review run, the findings merge with the other passes' at synthesis instead, and a self-review follows [self-review.md](../../.bob/skills/caic-review/references/self-review.md).

1. **Compare the restatement, and any decisions explained back, with your intent first.** A mismatch is the top defect, even when no finding names it. Fix the opening, or the decision's own entry.
2. **Fix each finding where the reader stalls**, not with a caveat somewhere else. Or decline it with a reason from context you hold. A decline that says "the reader has X" means the type's "reader arrives with" line was wrong for this case; say so.
3. **Re-run once** when the restatement mismatched or a fix restructured the copy. Two runs at most; then hand back with the open findings listed.
4. **Report one line in the hand-back**: "Cold review: restatement matched; 3 findings, 2 fixed, 1 declined (reason)." Nothing about the review goes into the artifact.

## Related guidance

- [worked-example.md](../../.bob/skills/caic-copy-reviewer/references/worked-example.md): a leaning draft, its review, and the fix
