# self-review.md: review your own diff before you call it done

Load this when the [definition of done](../../../../references/definition-of-done.md) calls for a self-review: you wrote the diff in this task and are about to hand it back.

**If a brief sent you here to review, you are the reviewer.** Run one `caic-review` review, return its findings, edit nothing, and start no further review. The rest of this file is for the author.

**The author is the caller.** `caic-review` returns one set of findings and a verdict, and stops there. You decide what to fix or decline, make the fixes, rerun the gates, and hand back.

**TL;DR:** A new reviewer reads the whole diff once. You fix what you can, decline the rest in writing, rerun the gates the fixes touched, and hand back with an offer to re-review. You never start a second review on your own.

## When it runs

Only before you declare your own task done. Every other review is one `caic-review` run that ends with its findings: a teammate's PR, a diff the user asks you to review, a plan or ADR review per `caic-plan` or `caic-adr`. Those get no fixes from the reviewer and no re-review offer.

Posting to GitHub still needs the user's authorization.

## Run the review

- **Start a new reviewer** with the brief in [review-passes.md](review-passes.md#hand-a-self-review-to-fresh-eyes).
- **Review the whole task diff** from the task's base.
- **Run every pass the changed paths call for.**
- **Keep the findings in your conversation.** Write none to a file a later reviewer could read. A fix commit describes the change, not the finding.
- **Check your commit bodies yourself.** The reviewer doesn't read commit messages, so hold them to [type 8](../../../../references/copy/commit-bodies.md) before the hand-back.

## Act on each finding

- **Blocker: fix it.** If you can't, hold it for the reader of the hand-back with the reason: it's outside the task's scope, it has no clear fix, or you can name the path that shows it's wrong. Never decline a Blocker.
- **Important: fix it when the fix is clear and inside the task's scope.** Otherwise decline it in one line: out of scope (name what it would touch), no clear fix (name the choice it needs), or not a defect (name the path that refutes it).
- **Nit: your call.** Fix it if it's cheap; it never needs a decline.
- **Rerun the gates the fixes touched**, by the [definition-of-done](../../../../references/definition-of-done.md#minimum-gate-by-area-edited) row for each area a fix edited. A guidance-only fix reruns the guidance gate, not package builds. A build follows the [build preflight](../../../../references/commands.md#build-preflight) and the watcher rule. Fix a failing gate before you hand back.
- **Record each fix**: the finding it answers and the gate result.

## Offer a re-review, don't start one

No reviewer has seen your fixes. Say so in the hand-back and offer a re-review; whoever reads it decides. That may be the user, an orchestrating agent that started you, or the user returning to an unattended run. Don't block on the answer: finish and hand back.

- **Recommend one** when you fixed a Blocker, or a fix went past a small local edit: new logic, a moved or renamed symbol, or a change to a file the reviewer didn't flag.
- **Otherwise offer it** without a recommendation.

When a re-review is asked for, it runs like the first: a new reviewer with the same brief, the gate results brought up to the current head, and the whole task diff, fixes included. Never send a follow-up to the earlier reviewer, and don't tell the new one what came before. A reviewer told "check the fixes" reads only the fixes, and one that remembers its findings tends to approve its own suggestions.

A new reviewer may raise a finding you already declined or held. Don't act on it again; mark it in the hand-back as raised again, with the earlier decline. A declined Important that comes back as a Blocker is a Blocker: fix it or hold it.

## With no sub-agent tool

Run the review in place: the passes in sequence, then refute and synthesize. Finish the findings before you edit anything, so the review stays a review. Then act on them as the caller.

- **Label it "Same-context review"** in the hand-back. You wrote the diff, so the read is anchored.
- **Offer a fresh-session review** in the hand-back: a new session gets the same brief and the diff.

A reviewer sub-agent with no sub-agent tool of its own runs its passes in sequence. It's still fresh to you, so its review needs no label. A cold copy review run in place, by that reviewer or by you, is labeled "Same-context review, not cold" under **Checked** ([review-passes.md](review-passes.md#start-the-cold-copy-reviewers)).

## Report the review in the hand-back

Put this beside the gate report that [definition-of-done.md](../../../../references/definition-of-done.md) sets. Each bullet uses the one-line [summary form](../SKILL.md#output-expectations): severity, place, defect, and what you did. A gate line shows the command and what its output said, and names the build for a test that reads built output.

```markdown
**Self-review: fresh reviewer, 1 Blocker, 2 Important.**

- Blocker, `chat/foo.ts:42`: the listener leaks on every close. Fixed.
- Important, `chat/bar.ts:10`: `items` holds only the visible rows. Fixed: renamed to `visibleItems`.
- Important, `types/Config.ts:88`: the JSDoc omits the default. Declined: the type is public, and this task changes no public type.
- Gates after the fixes: `npm run build:docs --workspace=@carbon/ai-chat`: exit 0. `npm run test --workspace=@carbon/ai-chat`: 0 failed, against `packages/ai-chat-components/es/` from `npm run aiChat:build` in this worktree, run after the last components change, exit 0.

**Re-review recommended:** no reviewer has seen the Blocker fix in `chat/foo.ts` or the rename in `chat/bar.ts`. Want one?
```

- **The heading** says `fresh reviewer` or `Same-context review`, and counts the Blockers and Importants.
- **The re-review line** names the fixes no reviewer has seen, and says "recommended" or not per the rule above. Add held Blockers and raised-again findings here, since the reader decides those too.
- **After a re-review**, add a second block under the first in the same form, headed `Re-review`.
- **Keep the review out of the PR body.** [caic-pr](../../caic-pr/SKILL.md) leaves out how you did the work.

## Related guidance

- [repo-checks.md](repo-checks.md): read when choosing the gates a fix reruns, or reusing results at the current head
- [review-comments.md](../../../../references/copy/review-comments.md): read when wording the hand-back's findings (type 14)
