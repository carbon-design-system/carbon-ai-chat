# pr-reviewability.md — keep each PR easy to review

Read this when sizing a change, splitting work, or choosing between separate PRs and a stack.

Each PR has one coherent purpose and leaves the project working when merged. Keep related tests and necessary docs with the implementation. Split substantial refactoring from behavior changes when a useful boundary exists.

## Use size to find useful boundaries

| Counted changed lines | Action |
| --- | --- |
| Up to 200 | Preferred target. |
| 201–400 | Warn and consider a useful split. |
| Over 400 | Split by default, or explain why the change stays together. |

These are practical policy thresholds, not proven limits for review quality. A justified exception is the reviewer's decision. Do not make arbitrary chunks, ship incomplete work, or defer tests just to lower the count.

Two kinds of change stay in one PR whatever the count:

- **Removals.** A PR that mostly deletes code, such as a deprecated API or dead code, is quick to review. Don't split it or justify its size. Split it only when part of it waits on other work.
- **Mechanical moves.** A large move or rename, including a test-layout change, goes in one PR, not a stack. The reviewer checks that things moved sensibly and the tests pass, so give them parity evidence in the description: test names, assertion counts, no new skips, and how any removals were found and verified. Commit granularity doesn't matter here. Gate the final head instead of proving each commit green, an exception to [commit sequencing](conventions.md#commit-sequencing).

## Measure against the intended PR base

Fetch first; local `main` can lag:

```bash
git fetch upstream
npm run measure -- --changed upstream/main
```

The default `worktree` source suits work in progress. At submission, run `npm run measure -- --changed <PR base> --source head` for the committed scope. For a stacked layer, use its parent branch as `<PR base>`.

[measuring.md](measuring.md#measuring-pr-size) defines counted lines, exclusions, moves, and source selection. Excluded work still needs review. Treat size, file spread, affected areas, complexity, and coupling as separate signals; there is no combined score.

## Split by purpose and dependency

Decompose early, then order commits so they can form PRs along the same boundaries; follow [commit sequencing](conventions.md#commit-sequencing).

Useful seams include a behavior-preserving refactor before a feature, or a shared API before each consumer's changes. Keep each layer working, with its related tests and docs. A new API, its validation, and its implementation often belong together. Moving only its tests into a later PR leaves an incomplete layer.

Independent changes use separate PRs. For dependent changes, prefer a native stack hosted upstream when the contributor has write access. Fork contributors use sequential PRs or maintainer help, as described below.

When a stack moves ownership or data flow in stages, use the PR skill's [diagram rules](../.bob/skills/caic-pr/references/diagrams.md).

## Choose a stack path that fits your access

### Native stacks need upstream-hosted branches

For a native stack targeting this repository, every branch must live in `carbon-design-system/carbon-ai-chat`. GitHub requires all branches in one repository; cross-fork stacks and GitHub Desktop are unsupported. Check upstream write access with `gh api repos/carbon-design-system/carbon-ai-chat --jq .permissions.push`.

Branching locally from `upstream/main` does not choose where the branch is hosted. The push remote does: `git push upstream <branch>` selects the upstream repository. This is hosting guidance for the person managing the stack; the authorization requirements below still apply.

Use the website or the `gh stack` extension, following GitHub's [stack management procedure](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/managing-stacked-pull-requests). Agents cannot run `gh stack modify`: it opens an interactive terminal UI.

For native stacks, required checks and Actions run as if every PR targets the stack base. [ci.yml](../.github/workflows/ci.yml) runs `ci-check` on pull requests to any base branch, so every layer gets it. See GitHub's [CI guide for stacks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/optimizing-ci-for-stacked-pull-requests).

### Fork contributors use sequential PRs or maintainer help

Open the first PR, wait for it to merge, then prepare the next against the updated upstream base. Or ask a maintainer with write access to host the dependent branches upstream. A local branch based on `upstream/main` is still fork-hosted if pushed to the fork.

### Update a stack by merging up

- **Fix a layer with a new commit.** Review follow-ups go on top of the layer's branch. Never amend or rebase a pushed layer.
- **Put a fix in the layer that owns the code.** That's the layer that introduced it, or the lowest layer where the fix makes sense. Find it with `gh api repos/<owner>/<repo>/stacks/<N>` and `git log -S`. Add a new layer only when no existing one fits.
- **Carry it up by merging.** Merge each parent into its child, in order: `chore: merge updated <parent> into <child>`. Push each layer as a fast-forward and confirm the remote head with `git ls-remote`.
- **Let CI check each layer.** Don't run a full local gate at every layer. Test locally only the files you resolved by hand. Fix a red layer with a new commit and carry it up.
- **Rebase only when asked**, under the permission rule below. Then cherry-pick each child's own commits onto its new parent and push with `--force-with-lease=<branch>:<old sha>`.

A PR whose test merge fails gets no `pull_request` run, so check `gh pr view <N> --json mergeable` before you rely on CI. Only `pull_request_target` checks such as DCO still run.

When a stack already has a layer that moves hundreds of files, that layer can show conflicting even though it contains its base. A move that stands alone still goes in one PR, as above. GitHub builds each layer's test merge on the one below, down to current `main`. On a diff that large it skips inexact rename detection, so a `main` edit to a moved file reads as a modify/delete conflict. Merging `main` into that layer alone doesn't help. Merge `main` into the stack's bottom layer and carry it up. To avoid the conflict, move the files `main` still edits in a small layer of their own.

### Get permission for stack pushes and rebases

Before pushing or rebasing a stack, obtain explicit user permission for that stack and destination. Permission must cover any required force-pushes. Reuse permission already granted for those operations; do not ask again within that scope.

`gh stack push` uses `--force-with-lease`, and the website's Rebase stack action force-pushes each rebased branch. The [PR submission rule](../.bob/skills/caic-pr/references/submitting.md) requires explicit permission for force-pushes. Without that permission, finish local preparation and provide the publishing or rebase handoff.

GitHub's [stack reference](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests) says server rebases produce signed commits; its management how-to says they do not. This repository checks a DCO sign-off, rather than commit signatures, so that disagreement appears unrelated to the check. It remains unresolved in the source docs.

## Why these starting bands

The [Cisco case study](https://static0.smartbear.co/support/media/resources/cc/book/code-review-cisco-case-study.pdf) recommends reviewing fewer than 200 lines and no more than 400. It studied a specific review setting; it does not establish this repository's counting rules as universal limits.

[Google's small-change guidance](https://google.github.io/eng-practices/review/developer/small-cls.html) favors one self-contained change with related tests and a working system after check-in. It rejects a hard line-count rule and leaves judgment to reviewers.

## Related guidance

- [definition-of-done.md](definition-of-done.md) — measurement and gates; PR content follows caic-pr
