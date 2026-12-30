# updating-issues.md: changing an issue that already exists

Load this when an agreed outcome turns out wrong, or when the user wants an older issue or epic on the current form's sections.

## Amending an outcome

When a developer finds an outcome wrong, missing, or open to two readings, they say so in a **comment** on the issue — what should change, and why. The issue author or a lead agrees in the thread before the PR relies on the change. Never reword a groomed outcome; the original has to stay readable beside the correction. Moving its text to the current form, by the steps below, is fine. Before grooming, the author edits the body directly. An agent drafts the comment into `.github/issue-drafts/<N>-amendment.md` and posts it only under the gate in [Before anything is filed](../SKILL.md#before-anything-is-filed), with `gh issue comment <N> --repo <owner>/<repo> --body-file <file>`.

## Moving an issue onto the current form

**Move the words, keep the meaning.** Nobody who agreed to this issue should find that they now agreed to something else.

### Pick what to do by state

| State | Do this |
| --- | --- |
| Closed, or someone has started it | Leave the body alone. Use [an amendment comment](#amending-an-outcome) if something is wrong |
| Groomed, not started | Follow the steps below. Move text under the new headings, and keep every outcome's wording, even if the cold review suggests a change |
| Not groomed | Follow the steps below. You may reword anything |

The board's Status shows it: Needs Refined means not groomed. If you can't read the board, ask the user.

### Steps

1. **Save the original.** Run `gh issue view <N> --repo <owner>/<repo> --json title,body,state,comments`. Save the body to `.github/issue-drafts/<N>-before.md`.
2. **Read every comment, and each ADR and PR it links.** Agreed changes and reasons often live there and nowhere in the body. A later comment beats the body, and an ADR's own status beats both. In a groomed issue, link an agreed comment beside the outcome and leave the outcome's words alone. As for ADRs, a proposed ADR isn't decided, whatever the issue says.
3. **Draft the new body** in `.github/issue-drafts/<N>-<slug>.md`, following [Body structure](../SKILL.md#body-structure). Keep ticked boxes ticked.
4. **Give every line of the old body a home.** Put an inventory, table, or timeline that fits no section under Details in an epic, or Related in a task. List anything you cut in the hand-back.
5. **Take reasons only from what is written.** Link the comment that holds one. When nobody wrote down a decision's reason or what it rejected, keep the entry, write "not recorded" for that part, and ask the user.
6. **Have it read cold**, as for a new draft.
7. **Before you post, read the live body again.** If it no longer matches your saved copy, stop and merge the change first. Post with `gh issue edit <N> --repo <owner>/<repo> --body-file <file>`, under the gate in [Before anything is filed](../SKILL.md#before-anything-is-filed).

Change only the body. Keep the number, title, labels, assignees, sub-issues, blockers, and comments. A new issue would lose them. Don't post a comment about a move that changed no meaning.

For several issues, do one, show it to the user, then continue.

### When little is known yet

An epic nobody has started can be short. That's honest, and it's ready for grooming when the team can discuss it.

- **Fill the required sections** with what you know. One real outcome is enough.
- **An outcome you can't state yet is an open question.** Don't write a box you'd have to guess.
- **Leave out the other optional sections**, Out of scope included. Don't write "TBD".

## Related guidance

- [caic-issue](../SKILL.md): the sections, the rules for each, and filing
- [epic-authoring.md](epic-authoring.md): read when the issue is an epic
