# project-fields.md: setting a new issue's fields on the project board

Load this when you file a new issue, before you ask the user to confirm the filing.

Every new issue goes on the Carbon for AI board, [project 89](https://github.com/orgs/carbon-design-system/projects/89) in the `carbon-design-system` org.

## Propose, then confirm

Pick these defaults, show them to the user with the draft, and ask whether they're OK. Apply the user's edits before you file.

| Field | Default |
| --- | --- |
| Status | 🪆 Needs Refined |
| Role | Design for design work, Dev for development work, Cross-discipline when it needs both |
| Effort | Your estimate on the team's scale: 1, 2, 3, 5, or 8 |
| Label | `status: design needed` when the Role is Design |

Keep the defaults even when the work looks ready. Team grooming moves an issue on from Needs Refined.

## Set them

The token needs the `project` scope. If a `gh project` call says it's missing, ask the user to run `gh auth refresh -s project`.

```bash
# 1. Add the filed issue to the board and keep its item id.
ITEM=$(gh project item-add 89 --owner carbon-design-system --url <issue-url> --format json --jq .id)

# 2. Look up the project id, the field ids, and the single-select option ids.
PROJECT=$(gh project view 89 --owner carbon-design-system --format json --jq .id)
gh project field-list 89 --owner carbon-design-system --format json \
  --jq '.fields[] | select(.name == "Status" or .name == "Role" or .name == "Effort")'

# 3. Set Status and Role by option id, and Effort as a number.
gh project item-edit --project-id "$PROJECT" --id "$ITEM" --field-id <status-field-id> --single-select-option-id <option-id>
gh project item-edit --project-id "$PROJECT" --id "$ITEM" --field-id <role-field-id> --single-select-option-id <option-id>
gh project item-edit --project-id "$PROJECT" --id "$ITEM" --field-id <effort-field-id> --number <effort>

# 4. Design work only: add the label.
gh issue edit <N> --repo <owner>/<repo> --add-label "status: design needed"
```

Check the result with `gh project item-list 89 --owner carbon-design-system --format json` and find the issue's item.

## Related guidance

- [caic-issue](../SKILL.md): drafting and filing the issue these fields belong to
