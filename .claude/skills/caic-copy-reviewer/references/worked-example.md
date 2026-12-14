# worked-example.md: one cold review, start to finish

Load this when you are unsure what a finding or a non-finding looks like. It is a hypothetical PR description (type 9), not a real PR: the class name and the bug are made up.

## The draft

```markdown
Follow-up to Thursday's sync. Moves the greeting into `LauncherController` per option B, so the double announce is gone.

#### Testing / Reviewing

- Run the screen-reader check we agreed on.
```

The reader arrives with the PR page: the title, this description, the diff, and any linked issues. The diff adds the `LauncherController` class.

## The review

```markdown
### Copy review: type 9

**Rewrite the opening.** 1 Blocker, 2 Important.

**Restatement, from the copy alone:** Can't form one. The copy says the greeting moved into `LauncherController`, but not what was wrong, who noticed, or what the reader should check.
**After following links:** unchanged; the copy has no links.

**Blocker** at Testing / Reviewing: "Run the screen-reader check we agreed on." The reviewer can't run a check nobody wrote down here, so the PR's one proof goes unrun. No link or note gives the steps. Write them: "With VoiceOver on, open the chat. The greeting is read once."

**Important** at line 1: "per option B". The reader never saw the options, so the phrase reads as a decision they missed, and the diff doesn't name them. State the choice instead: the greeting moved from the panel, which mounts again on every open, to the launcher, which mounts once.

**Important** at line 1: "the double announce is gone". The reader doesn't know a double announce existed, or who heard it. Say it: "Screen readers announced the greeting twice when the chat opened."

**Links followed**
- The copy has no links. "Thursday's sync" names a meeting with no notes the reader can reach; the Important on "option B" covers it.

**Not verified**
- Whether the greeting now plays once. That is the PR's proof, not the copy's.
```

Two lines in the draft drew nothing, on purpose:

- `LauncherController` is in the diff, so the reader can open it. The copy doesn't lean on what it does.
- "Follow-up to Thursday's sync" costs the reader a few words and no action. The fix to "option B" removes the only claim that depended on the sync.

## The fixed draft

```markdown
Screen readers announced the greeting twice when the chat opened, because the panel that sent it mounts again on every open. The greeting now comes from `LauncherController`, which mounts once.

#### Testing / Reviewing

- With VoiceOver on, open the chat. The greeting is read once.
```

The caller re-runs the review once, because the fix rewrote the opening. The second run should restate the problem and the check, and return **Publish.**

## Related guidance

- [pr-descriptions.md](../../caic-copy-writer/references/pr-descriptions.md): the type 9 rules a rules pass would add to this review
