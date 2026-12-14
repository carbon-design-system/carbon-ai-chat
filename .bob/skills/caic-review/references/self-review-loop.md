# self-review-loop.md: review your own diff in rounds

Load this when you review work you wrote in the current task, before you call it done.

**If a brief sent you here to review one round, you are the reviewer.** Run one `caic-review` round, return its findings, edit nothing, and start no round. The rest of this file is for the author.

**TL;DR:** Each round, a new reviewer reads the whole diff. You fix what you can, decline the rest in writing, and rerun the gates the fixes touched. Repeat until a [stop rule](#stop-at-the-first-rule-that-holds) holds, three rounds at most, then report every round.

## When the loop runs

| Review | Rounds |
| --- | --- |
| A diff you wrote in this task: a local diff, a branch, or your own PR. A user's "review your changes" mid-task counts | The loop |
| Work you didn't write in this task, such as a teammate's PR | One |
| The round you were briefed to run as a reviewer | One |
| A plan or ADR review | One, per `caic-plan` or `caic-adr` |

Posting to GitHub still needs the user's authorization.

## Run a round

- **Start a new reviewer** with the brief in [review-passes.md](review-passes.md#hand-a-self-review-to-fresh-eyes). Each round gets the same brief, with the gate results brought up to the current head. Never send a follow-up to an earlier reviewer.
- **Review the whole task diff**, fixes included, from the same base as round 1. Never just the fix delta.
- **Run every pass the changed paths call for**, every round. Later rounds don't narrow to the fixes: a second full read finds what the first one missed.
- **Keep the round record in your conversation.** Write no findings to a file the reviewer can read. A fix commit describes the change, not the finding.
- **Check your commit bodies yourself.** The reviewer doesn't read commit messages, so hold them to [type 8](../../caic-copy-writer/references/commit-bodies.md) before the hand-back.

## Act on each finding

- **Check each fix against earlier rounds before you apply it.** If it would revert an earlier fix or restore code an earlier finding flagged, don't apply it: that's [S1](#stop-at-the-first-rule-that-holds).
- **Blocker: fix it.** If you can't, hold it for the user with the reason: it's outside the task's scope, it has no clear fix, or you can name the path that shows it's wrong. Never decline a Blocker.
- **Important: fix it when the fix is clear and inside the task's scope.** Otherwise decline it in one line: out of scope (name what it would touch), no clear fix (name the choice it needs), or not a defect (name the path that refutes it).
- **Rerun the gates the fixes touched**, by the [definition-of-done](../../../../references/definition-of-done.md#minimum-gate-by-area-edited) row for each area a fix edited. A guidance-only fix reruns the guidance gate, not package builds. A build follows the [build preflight](../../../../references/commands.md#build-preflight) and the watcher rule. Fix a failing gate before the next round.
- **Record each fix**: the finding it answers and the gate result.
- **Nits never extend the loop.** Only Blockers and Importants count below.

## Match findings across rounds

Two findings match when they name the same root cause, not merely the same line. You judge the match, and the hand-back shows it.

| A Blocker or Important that… | Is | You |
| --- | --- | --- |
| Matches nothing earlier | New | Act on it |
| Matches a declined Important or a held Blocker | A re-raise | Don't act again. List it for the user |
| Matches a fixed finding | New: the fix didn't hold | Act on it, unless that fix would undo an earlier fix (S1) |

A declined Important that comes back as a Blocker is a Blocker, not a re-raise. Fix it or hold it; a held one goes in **For you** with the other held Blockers.

## Stop at the first rule that holds

After you act on a round, check these in order. The first that holds is the stop reason. If none holds, start the next round.

| # | Stop when | Then | Stop reason |
| --- | --- | --- | --- |
| S1 | A fix would undo an earlier round's fix: it reverts that change in whole or part, or restores code an earlier finding flagged | Don't apply it; keep the earlier fix. Fix the round's other findings, rerun gates, and stop. Send both findings to the user | A fix would undo an earlier fix |
| S2 | The round had Blockers or Importants, and every one is a re-raise | Send the re-raises to the user | Round N only re-raised earlier findings |
| S3 | The round had new findings and you fixed none of them: each was declined or held | Send the declines and holds to the user | Round N fixed nothing |
| S4 | The round had no Blocker or Important | Done | Round N was clean |
| S5 | Round 3 is done | Fix its findings as above, rerun gates, and stop | Three rounds done |

- **A mixed round continues once you fix something.** If a round has new findings and re-raises, act on the new ones. When at least one gets fixed, start the next round and carry the re-raises to the hand-back.
- **A held Blocker doesn't stop the loop** when the same round fixed something else.
- **A fix in the stopping round was seen by no reviewer** (S1, S5). The hand-back's **For you** says so.

A round costs one reviewer, plus a sub-agent per pass, one to refute, and up to three [cold copy reviewers](../../caic-copy-reviewer/SKILL.md) when the reviewer can start them. Three rounds bound the cost; a clean diff stops after one.

## With no sub-agent tool

Run the round in place: the passes in sequence, then refute and synthesize. The loop and its stop rules still hold.

- **Label each such round "Same-context review"** in the hand-back. You can't withhold earlier rounds from yourself, so later rounds are anchored.
- **Offer a fresh-session round** in the hand-back: a new session gets the same brief and the diff.

A reviewer sub-agent with no sub-agent tool of its own runs its passes in sequence. It's still fresh to you, so its round needs no label. A cold copy review run in place, by that reviewer or by you, is labeled "Same-context review, not cold" under the round's **Checked** ([review-passes.md](review-passes.md#start-the-cold-copy-reviewers)); a fresh round stays `fresh` in the Reviewer column.

## Report every round in the hand-back

Put this beside the gate report that [definition-of-done.md](../../../../references/definition-of-done.md) sets. Each bullet uses the one-line [summary form](../SKILL.md#output-expectations): severity, place, defect, and what you did. A gate line shows the command and what its output said, and names the build for a test that reads built output.

```markdown
**Self-review: 2 rounds. Stopped: round 2 only re-raised earlier findings.**

| Round | Reviewer | Blocker | Important | Fixed | Declined or held | Re-raised |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | fresh | 1 | 2 | 1 B, 1 I | 1 I | 0 |
| 2 | fresh | 0 | 1 | 0 | 0 | 1 |

Round 1
- Blocker, `chat/foo.ts:42`: the listener leaks on every close. Fixed.
- Important, `chat/bar.ts:10`: `items` holds only the visible rows. Fixed: renamed to `visibleItems`.
- Important, `types/Config.ts:88`: the JSDoc omits the default. Declined: the type is public, and this task changes no public type.
- Gates after the fixes: `npm run build:docs --workspace=@carbon/ai-chat`: exit 0. `npm run test --workspace=@carbon/ai-chat`: 0 failed, against `packages/ai-chat-components/es/` from `npm run aiChat:build` in this worktree, run after the last components change, exit 0.

Round 2
- Important, `types/Config.ts:88`: the JSDoc omits the default. Re-raises the round 1 decline.

**For you:** the JSDoc default on `types/Config.ts:88`, declined in round 1 and raised again in round 2.
```

- **The heading** gives the round count and the stop reason from the table above.
- **The Reviewer column** says `fresh` or `Same-context review`.
- **For you** lists what the user decides: re-raises from any round, flip-flops (S1), declines and holds from a round that fixed nothing (S3), held Blockers, and fixes no reviewer saw (S1, S5). Drop it when it's empty.
- **Keep the rounds out of the PR body.** [caic-pr](../../caic-pr/SKILL.md) leaves out how you did the work.

## Related guidance

- [repo-checks.md](repo-checks.md): read when choosing the gates a fix reruns, or reusing results at the current head
- [review-comments.md](../../caic-copy-writer/references/review-comments.md): read when wording the hand-back's findings (type 14)
