# filing-issues.md: putting a finished draft on GitHub

Load this when the user has asked you to file an issue or epic, link a sub-issue, or record a blocker. The go-ahead rule is in [Before anything is filed](../SKILL.md#before-anything-is-filed).

## Before the first command

- **Resolve the repo.** Every call below takes an explicit `<owner>/<repo>`. Use the user's selection; otherwise inspect `git remote -v` and ask if the destination is ambiguous. Multiple remotes alone do not invalidate a supplied destination.
- **Carry it through.** The examples below use one repository for the related issues. If the request spans repositories, resolve each issue's repository and database ID instead of silently changing its destination.
- **No agent attribution** in the title or body.
- **Confirm the board fields.** Propose the new issue's Status, Role, Effort, and design label, and ask the user to accept or edit them alongside the draft. The defaults and the commands that set them after filing are in [project-fields.md](project-fields.md).

**After you file any issue or epic**, rename the draft to `<N>-<slug>.md`, so the draft and the live issue are findable from either side.

## Filing a sub-issue via `gh`

The sub-issues REST API links by the child's database **id**, not its issue number — the common mistake. The flow:

```bash
# 1. Create the child; note the new issue number N from the output.
gh issue create --repo <owner>/<repo> --title "<title>" --body-file <file>

# 2. Resolve the child's database id (NOT the issue number N).
CHILD_ID=$(gh api repos/<owner>/<repo>/issues/N --jq .id)

# 3. Link it under the parent.
gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id="$CHILD_ID"
```

- The POST response echoes the **parent** issue, not the child — that's expected.
- A `422 "duplicate sub-issue"` just means a prior POST already succeeded; treat it as done.
- A sub-issue may have only **one** parent.

## Verifying the link

```bash
gh api --paginate "repos/<owner>/<repo>/issues/<parent>/sub_issues?per_page=100"
```

Check the children list, and `sub_issues_summary.total` on the parent. The summary count can lag a cached read — trust the paginated list if the two disagree.

## Recording blockers

Record a blocker with the dependencies API. GitHub then banners the blocked issue, lists it in the blocker's sidebar, and clears the banner when the blocker closes — body prose does none of that.

The API mirrors sub-issues, including the gotcha: it keys on the blocker's database **id**, not its issue number.

```bash
# 1. Resolve the BLOCKER's database id (NOT its issue number).
BLOCKER_ID=$(gh api repos/<owner>/<repo>/issues/<blocker> --jq .id)

# 2. Link it: <blocked> is now blocked by <blocker>.
gh api --method POST repos/<owner>/<repo>/issues/<blocked>/dependencies/blocked_by \
  -F issue_id="$BLOCKER_ID"

# 3. Verify from either side.
gh api repos/<owner>/<repo>/issues/<blocked>/dependencies/blocked_by
gh api repos/<owner>/<repo>/issues/<blocker>/dependencies/blocking
```

- Unlink with `DELETE repos/<owner>/<repo>/issues/<blocked>/dependencies/blocked_by/$BLOCKER_ID` — database id again.
- Keep the `Depends on: #N (reason)` prose for the _why_, but never in place of the link.
- Bulk linking in a burst trips secondary rate limits. Pace the calls.

## Labels

Apply labels only when they drive a workflow (triage queue, release notes, a board filter). The issue **type** (`Task`) and the parent-epic link already carry most categorization, so skip decorative labels.

## Related guidance

- [caic-issue](../SKILL.md): drafting the body, and the go-ahead a post needs
- [epic-authoring.md](epic-authoring.md): read when tracking an epic's children
