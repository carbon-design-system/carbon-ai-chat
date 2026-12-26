# Release

> How we version and release packages in the Carbon AI Chat monorepo

## Table of Contents

- [Overview](#overview)
- [Release Team](#release-team)
- [Process](#process)
  - [Verify npm publication](#verify-npm-publication)
  - [Prerelease](#prerelease)
  - [Subsequent prerelease](#subsequent-prerelease)
  - [Stable release](#stable-release)
  - [Post release](#post-release)
  - [Patch release](#patch-release)
  - [Major release](#major-release)
  - [Alpha release](#alpha-release)
    - [Why alphas run from the release workflow](#why-alphas-run-from-the-release-workflow)
- [Troubleshooting](#troubleshooting)
  - [Force publish](#force-publish)
  - [Tag already exists](#tag-already-exists)
  - [Branch moved during the release](#branch-moved-during-the-release)
  - [Publish failed after tags were pushed](#publish-failed-after-tags-were-pushed)

## Overview

The team follows a time-based release model where we deliver a stable `minor` update every two weeks. We use a release branching strategy to help maintain code quality and avoid unintended or unfinished features from slipping into releases.

The full schedule for releases is available [here](https://github.com/carbon-design-system/carbon-ai-chat/wiki/Carbon-AI-Chat-Releases).

We publish prereleases before every `minor` release. This prerelease happens a week before the stable release. This offers an integration window where the prerelease can be tested on products before the stable release.

We ship security and bug fixes in `patch` releases. This will be shipped as-needed and do not follow a specific schedule.

## Release Team

The release team is responsible for coordinating the `minor` and `patch` releases in a given sprint. This group is composed of a release lead and sidekick. The release lead is responsible for:

- Managing the release itself, including
  - Testing
  - Publishing
  - Support
- Helping the release sidekick understand and run through the release process, where appropriate

The release sidekick is responsible for:

- Learning how to run the release process if this is your first time on the release team
- Helping out the release lead in the release process, this includes helping with testing, publishing, support, and more

## Process

When going through a release, the release team will go through the following checkpoints:

| Checkpoint | Description |
| :-- | :-- |
| [Prerelease](#prerelease) | Publish a prerelease that will be used to test out the release candidate before becoming stabilized |
| [Subsequent prerelease](#subsequent-prerelease) | Publish a subsequent prerelease with any fixes added to the release branch |
| [Stable release](#stable-release) | Graduate the prerelease into a stable release that is available through packages on NPM |
| [Post release](#post-release) | Support the latest stable release and address any issues that may come up as a result of promoting the release to stable |
| [Patch release](#patch-release) | Publish a patch release with hot fixes to the full release |
| [Major release](#major-release) | Publish a release that holds breaking changes |

### Verify npm publication

Use the npm registry as the primary check after the release job completes:

```sh
npm view @carbon/ai-chat dist-tags --registry=https://registry.npmjs.org
npm view @carbon/ai-chat-components dist-tags --registry=https://registry.npmjs.org
```

Compare each package's tag with the version in the release log:

| Release                               | Tag to check |
| ------------------------------------- | ------------ |
| First or subsequent release candidate | `next`       |
| Stable major, minor, or patch release | `latest`     |
| Alpha release                         | `alpha`      |

The packages have separate version numbers. If the workflow leaves a package unchanged, its tag can still point to the prior version.

As a secondary check, view the versions pages for [@carbon/ai-chat](https://www.npmjs.com/package/@carbon/ai-chat?activeTab=versions) and [@carbon/ai-chat-components](https://www.npmjs.com/package/@carbon/ai-chat-components?activeTab=versions). The website can show stale versions after the registry has updated. If the registry shows the expected versions and tags, publication is confirmed; don't rerun the release just because the website lags.

### Prerelease

The prerelease occurs on the first Monday of a sprint. During this stage, the release team will need to do the following:

- [ ] Initiate code freeze by creating a release branch from `main`
  - This can be done through the GitHub UI
  - Make sure the branch name follows the `release/vx.x.x` format ![Screenshot of manually creating release branch from GitHub UI](https://github.com/user-attachments/assets/d4247f09-b1ab-4903-a504-938ddece03a9)

- [ ] Add branch protections to the release branch by going to 'Settings' in the repository > 'Branches' under 'Code and automation' side panel. Change the branch name pattern from `released/v*` to `release/v*`. (note the released vs. release) ![Screenshot of branch settings page](https://github.com/user-attachments/assets/b333d25f-6b1b-4f5f-b8db-bcd7b1e2b8a3)

- [ ] Run the [minor release workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/release-start.yml) to generate the prerelease versions for the packages
  - [ ] Ensure the release branch is selected
  - [ ] Specify the type of release - in this case we will select `first rc` (rc stands for release candidate)
  - [ ] Ensure the dry run is checked

  ![Screenshot of minor release workflow](https://github.com/user-attachments/assets/8f6c67cd-9284-45e4-ace9-95cab1bc4145)

- [ ] Once the job has completed, which it should have failed, check the action's log. Lerna should have logged what versions it is bumping the packages to. It should bump the packages up by a minor version with the prerelease identifier (ie. `v0.10.0 ---> v0.10.0-rc.0`).
- [ ] If the version bumps are expected, run the workflow again with the same inputs as above, but this time with dry run unchecked.
- [ ] [Verify npm publication](#verify-npm-publication) for both packages under the `next` tag.
- [ ] Run the [create github tag and PR workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/create-release-tag-and-pr.yml). This workflow creates the release tag, generates the release with notes, checks if there's a change in peer dependencies and updates the `peer-dependency-changes.md` file if so, updates the `versions.js` file which is used for our documentation and demo app version selector dropdown, and opens a PR to merge the changelog and version bumps from the release branch to `main`.
  - [ ] Make sure to specify to release branch and the correct release versions. ![Screenshot of create github tag and PR workflow with options selected](https://github.com/user-attachments/assets/05ca42f4-8ec8-449e-8c42-5453e1341574)
    - The `release tag` option is the version that was just published (ie. v0.10.0-rc.0). Fill in the `previous tag` option with the previous full release (ie. v0.9.0).
  - [ ] Merge in the generated PR (the title of the PR should start with `chore(release):` followed by the version).
  - [ ] Check the generated [release](https://github.com/carbon-design-system/carbon-ai-chat/releases) to ensure the release notes are correct.
  - [ ] The create github tag and PR workflow should have dispatched:
    - [ ] The [publish components cdn workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/publish-components-cdn.yml). Once this workflow has completed, check that the components Storybook for the `next` tag (release candidates only) and version has been published at https://chat.carbondesignsystem.com/components/storybook/tag/next/index.html.
    - [ ] The [publish chat cdn workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/publish-chat-cdn.yml). Once this workflow has completed, check that the docs and demo app sites for the staging tag and version has been published.
- [ ] Post a message to the `#carbon-for-ai` Slack channel to announce the new version of `@carbon/ai-chat`.

### Subsequent Prerelease

Once the first prerelease / release candidate has been published, it is available for testing. If there are any issues during the testing period, fixes can be pushed to the release branch. We can then publish subsequent prereleases from the release branch for further testing. To publish subsequent prereleases,

- [ ] Ensure the new fixes that have been pushed to the `main` branch have also been cherry-picked into the release branch.
  - Keep each cherry-pick's commit subject as is, including its `(#1234)` PR number. The release notes match on it to leave a fix out of the next release once this one has shipped it.
- [ ] Run the [minor release workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/release-start.yml) to generate the prerelease versions for the packages ![Screenshot of minor release workflow with subsequent release selected](https://github.com/user-attachments/assets/a09a0edc-62dc-4122-9eec-95918e4021ad)
  - [ ] Ensure the release branch is selected
  - [ ] Specify the type of release - in this case we will select `subsequent rc`
  - [ ] Ensure the dry run is checked
- [ ] Once the job has completed, which it should have failed, check the action's log. Lerna should have logged what versions it is bumping the packages to. It should bump the packages up by the prerelease identifier (ie. `v0.10.0-rc.0 ---> v0.10.0-rc.1`).
- [ ] If the version bumps are expected, run the workflow again with the same inputs as above, but this time with dry run unchecked.
- [ ] [Verify npm publication](#verify-npm-publication) for both packages under the `next` tag.
- [ ] Run the [create github tag and PR workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/create-release-tag-and-pr.yml). This workflow creates the release tag, generates the release with notes, and opens a PR to merge the changelog and version bumps from the release branch to `main`.
  - [ ] Make sure to specify to release branch and the correct release versions. ![Screenshot of create github tag and PR workflow with options selected](https://github.com/user-attachments/assets/4c6ed798-24ed-4095-8802-4e0f3da64dce)
    - The `release tag` option is the version that was just published (ie. v0.10.0-rc.1). Fill in the `previous tag` option with the previous release candidate (ie. v0.10.0-rc.0)
  - [ ] Merge in the generated PR (the title of the PR should start with `chore(release):` followed by the version).
    - If you encounter merge conflicts in this PR, resolve them by merging the main branch into the PR branch (typically named something like `chore/v1.2.0-release`), then push the updated branch to re-run the checks and complete the merge.
  - [ ] Check the generated [release](https://github.com/carbon-design-system/carbon-ai-chat/releases) to ensure the release notes are correct.
  - [ ] The create github tag and PR workflow should have dispatched:
    - [ ] The [publish chat cdn workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/publish-chat-cdn.yml) and the [publish components cdn workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/publish-components-cdn.yml). Once they have completed, check that the CDN for the staging tag and version has been published.
- [ ] Post a message to the `#carbon-for-ai` Slack channel to announce the new version of `@carbon/ai-chat`.
  - For **release candidates**, an example message:

  ```
  :carbon10: :carbon10: :carbon10:

  Hi all! Release candidate v0.5.0-rc.0 of `@carbon/ai-chat` has been created and is ready for testing!

  What is a release candidate? Before releasing a full version (ie. v0.5.0), we publish prerelease versions / release candidates for testing purposes. This helps to prevent any major bugs making their way to our full versions. If you find any issues with this release candidate, you can report any issues here: https://github.com/carbon-design-system/carbon-ai-chat/issues/new/choose.

  Changelog: https://github.com/carbon-design-system/carbon-ai-chat/releases/tag/v0.5.0-rc.0
  Demo (Staging): https://chat.carbondesignsystem.com/tag/next/demo/index.html
  Documentation (Staging): https://chat.carbondesignsystem.com/tag/next/docs/documents/Overview.html

  :carbon10: :carbon10: :carbon10:
  ```

### Stable release

A stable release occurs on the last Monday of the sprint and finishes later in the day. This should occur after the prerelease has been tested and validated. During this stage, the release team will do the following:

- [ ] Run the [minor release workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/release-start.yml) to generate the full minor versions for the packages

  ![Screenshot of minor release workflow with full minor release selected](https://github.com/user-attachments/assets/759070f3-d59e-47f2-9ac5-f538ffc61de9)
  - [ ] Ensure the release branch is selected
  - [ ] Specify the type of release - in this case we will select `full minor release`
  - [ ] Ensure the dry run is checked

- [ ] Once the job has completed, which it should have failed, check the action's log. Lerna should have logged what versions it is bumping the packages to. It should bump the packages up by a minor version (ie. `v0.10.0-rc.1 ---> v0.10.0`).
- [ ] If the version bumps are expected, run the workflow again with the same inputs as above, but this time with dry run unchecked.
- [ ] [Verify npm publication](#verify-npm-publication) for both packages under the `latest` tag.
- [ ] Run the [create github tag and PR workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/create-release-tag-and-pr.yml). This workflow creates the release tag, generates the release with notes, and opens a PR to merge the changelog and version bumps from the release branch to `main`.
  - [ ] Make sure to specify to release branch and the correct release versions. ![Screenshot of create github tag and PR workflow with options selected](https://github.com/user-attachments/assets/33162cc1-e38f-4c86-9bc8-c0b773c86eda)
    - The `release tag` option is the version that was just published (ie. v0.10.0). Fill in the `previous tag` option with the previous full release (ie. v0.9.0)
  - [ ] Merge in the generated PR (the title of the PR should start with `chore(release):` followed by the version).
  - [ ] Check the generated [release](https://github.com/carbon-design-system/carbon-ai-chat/releases) to ensure the release notes are correct.
  - [ ] The create github tag and PR workflow should have dispatched:
    - [ ] The [publish chat cdn workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/publish-chat-cdn.yml). Once it has completed, check that the CDN for the `latest` tag and version has been published.
    - [ ] The [publish components cdn workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/publish-components-cdn.yml). Its last job updates `versions.js`, which feeds the version dropdowns. Once it has passed, check that the components CDN for the `latest` tag and version has been published, that the components Storybook for the `latest` tag is live at https://chat.carbondesignsystem.com/components/storybook/tag/latest/index.html, and that its version dropdown lists the new version.
  - [ ] Edit the generated release, and change the release from `pre-release` to `latest`. ![Screenshot of release label with latest option selected](https://github.com/user-attachments/assets/f3afc692-d691-4c04-b891-73d0406be7b0)

- [ ] Post a message to the `#carbon-for-ai` Slack channel to announce the new version of `@carbon/ai-chat`. This message usually includes a list of features / fixes completed in the release - these can be pulled from the release changelog.
  - For **stable releases**, an example message:

    ```
    :carbon10: :carbon10: :carbon10:

    Hi all! :wave: We wanted to share the release notes for [`v0.5.0`](https://github.com/carbon-design-system/carbon-ai-chat/releases/tag/v0.5.0) :rocket:

    This release includes the following updates that you and your team can use today:

    feat: add optional ability to provide different feedback categories (#321)
    feat: properly stream web components inside streamed markdown (#301)
    feat: Response avatar and message line control (#260)
    chore: use adoptedStylesheets to set application styles to comply with CSP (#320)
    chore: replace inline styles and set them via setProperty (#305)
    chore: ensure watsonx avatar icon complies with CSP (#303)
    * ... and a number of additional bugs squashed! :bug:

    If you want to stay up to date with our release schedule, check out our [Release Radar wiki page](https://github.com/carbon-design-system/carbon-ai-chat/wiki/Carbon-AI-Chat-Releases).

    If there are any issues that come up while using this release, please reach out on GitHub or Slack to let us know!

    Thanks :tada:
    — The Carbon AI Chat team :carbon10:
    ```

- [ ] Remove the branch protections for `release/v.*` by changing the branch name pattern to `released/v*`

- [ ] Update the release in the [Wiki release page](https://github.com/carbon-design-system/carbon-ai-chat/wiki/Carbon-AI-Chat-Releases)

### Post release

After a release has switched packages from `next` to `latest`, it is important to monitor channels on Slack and issues on GitHub in case breaking changes may have occurred in the release.

If issues occur for the specific release, it's important to determine the next best steps based on the type of issue. Typically, issues fall into one of two categories:

- Hotfix: if the issue is self contained and can be addressed quickly, going through a patch release may be the easiest way to resolve the issue
- Revert to previous stable release: this strategy is helpful if the issue that has been identified is not able to be quickly remediated or the timeline is unknown

### Patch release

Occasionally we need to do an off-cycle patch release to fix some broken functionality that was published in a previous release. In such cases, follow these steps (similar to the minor release process) below to ensure a proper patch release:

- [ ] Create a release branch from the previous release tag
  - [ ] Make sure the branch name follows the `release/vx.x.x` format. For example, if the last release was `v0.10.0`, the patch release branch name should be `release/v0.10.1`
  - [ ] This can be done through the GitHub UI. First select the previous release tag from the GitHub branches / tags dropdown. ![Screenshot of GitHub's branch/tag dropdown](https://github.com/user-attachments/assets/63a569b8-a6a4-443a-978f-13cf7835ad08)
  - [ ] Then reopen the dropdown, select the `Branches` tab, and create the release branch off the previously selected tag ![Screenshot of GitHub's branch/tag dropdown with release branch created](https://github.com/user-attachments/assets/8812cd52-b5da-495f-8f72-219367d0541f)
- [ ] Once the patch release branch has been created, open a PR(s) to merge in any fixes / changes needed for the patch release.
- [ ] Follow the same steps as the [prerelease](#prerelease) (skipping the branch creation steps as we have already created the patch release branch from the steps above here), [subsequent prerelease](#subsequent-prerelease), and [stable release](#stable-release) publishes, except instead of selecting `minor` in the type of semver release, select `patch` ![Screenshot of release workflow with patch](https://github.com/user-attachments/assets/1fa292ba-8b7b-4609-9ec1-dac278b98388)

### Major release

A major release ships breaking changes. Follow the [prerelease](#prerelease), [subsequent prerelease](#subsequent-prerelease), and [stable release](#stable-release) steps, with these differences:

- [ ] Create the release branch from the branch that holds the major's changes. That is `next` until it merges into `main`.
- [ ] Check that the release branch keeps one commit per change. The release notes read commit subjects, so a major that was squashed into one commit gets one entry.
- [ ] Check that the release branch has both migration guides: `packages/ai-chat/docs/Migration-<version>.md`, listed under `projectDocuments` in `packages/ai-chat/typedoc.json`, and `packages/ai-chat-components/docs/guides/v<major>-migration.md`. The release notes link them, and leave out the link without a warning when a guide is missing.
- [ ] In the release workflow, select `major` as `semver-type` for both `first rc` and `full release`. `subsequent rc` ignores `semver-type`.
- [ ] In the dry run log, check that both packages move to their next major (for example, `1.26.0 ---> 2.0.0-rc.0`, then `2.0.0-rc.1 ---> 2.0.0`). Lerna applies the same bump to every package it releases, private ones included.
- [ ] Before you merge the generated release PR, confirm that `main` is ready for the major. The workflow always opens that PR into `main`, for release candidates too.
- [ ] In the release notes, check the **Breaking changes** section at the top of each package:
  - It lists commit subjects with `!` before the colon, such as `feat!: remove the old host`. If a breaking change is missing there, edit the release notes.
  - It links the package's migration guide. Open each link once the CDN workflows finish.

### Alpha release

Alpha releases are rare, off-cadence previews of an in-progress feature, cut straight from a feature integration branch (e.g. `feat/prompt-line`) and handed to specific teams for validation. They are independent of the biweekly `next` / `latest` cadence.

An alpha release publishes `@carbon/ai-chat` and `@carbon/ai-chat-components` to npm under the **`alpha`** dist-tag, and publishes the demo, documentation, both Storybooks, and the components bundle under `chat.carbondesignsystem.com/tag/alpha`. It deliberately does **not** create a git tag, GitHub release, changelog, `versions.js` update, or release PR, and it never commits or pushes — the version bumps happen only in the throwaway workflow runner, so the branch it runs from is left untouched.

To publish an alpha:

- [ ] Go to the [release workflow](https://github.com/carbon-design-system/carbon-ai-chat/actions/workflows/release-start.yml) and choose "Run workflow" — the same workflow used for RCs and stable releases, not a separate one. See [Why alphas run from the release workflow](#why-alphas-run-from-the-release-workflow) below.
- [ ] **Select the feature branch** you want to publish from (e.g. `feat/prompt-line`) — the alpha is built from whatever branch you select.
- [ ] Set `type` to `alpha`. The `force publish` option does not apply and is ignored.
- [ ] Leave `dry run` checked for the first run. The workflow computes the alpha versions and builds everything, but publishes nothing. Check the log to confirm the planned versions (e.g. `@carbon/ai-chat -> 1.18.0-alpha.0` and `@carbon/ai-chat-components -> 1.8.0-alpha.0`).
- [ ] Leave `semver-type` as `minor` unless the alpha previews a patch or major release, in which case select `patch` or `major`.
- [ ] If the branch will not land in the next release — say the alpha runs while `1.18.0` is already in flight but the feature ships in `1.19.0` — set the base explicitly instead of relying on `semver-type`. The two packages version independently, so fill in **both** `ai-chat-base` (e.g. `1.19.0`) and `components-base` (e.g. `1.9.0`): filling in only one fails the run, so that an alpha never pairs one package's release with another's. A base that is not ahead of the package's current version also fails.
- [ ] If the versions look right, run the workflow again with `dry run` unchecked to publish to npm and the CDN.
- [ ] Confirm the publish:
  - [ ] [Verify npm publication](#verify-npm-publication) for both packages under the `alpha` tag. Confirm that `latest` and `next` are unchanged.
  - [ ] The sites are live: [demo](https://chat.carbondesignsystem.com/tag/alpha/demo/index.html), [documentation](https://chat.carbondesignsystem.com/tag/alpha/docs/documents/Overview.html), [Web Components Storybook](https://chat.carbondesignsystem.com/components/storybook/tag/alpha/index.html), and [React Storybook](https://chat.carbondesignsystem.com/components/storybook/react/tag/alpha/index.html).

A few things to know:

- Alpha versions auto-increment per package from what is already published on npm — the first alpha of a base version is `alpha.0`, and re-running produces `alpha.1`, `alpha.2`, and so on. There is no git tag or committed bump to keep in sync.
- `@carbon/ai-chat@alpha` pins the exact `@carbon/ai-chat-components` alpha built in the same run, so installers get a self-consistent alpha stack rather than the stable components.
- Alpha is unlisted in the version-selector dropdowns on the stable `latest` / `next` sites by design; the "Alpha" entry only appears when viewing the alpha site itself.

#### Why alphas run from the release workflow

Alphas are dispatched from `release-start.yml` — the same entry point as RCs and stable releases — rather than from their own workflow, and that is load-bearing rather than cosmetic.

We publish to npm with [trusted publishing](https://docs.npmjs.com/trusted-publishers): the runner authenticates over OIDC as GitHub Actions instead of using a long-lived npm token. npm ties that trust to a specific workflow **filename**, and two of its rules constrain the layout:

- A package can only have **one** trusted publisher configured at a time, so `release-alpha.yml` cannot simply be registered alongside the release workflow.
- When a workflow uses `workflow_call`, npm validates the **calling** workflow's filename, not the one that actually runs `npm publish`.

So `release-base.yml` (RC / stable) and `release-alpha.yml` (alpha) are both reusable workflows invoked from `release-start.yml`, letting them share that single trusted identity. Dispatching `release-alpha.yml` directly would build everything and then fail on the publish step with `npm error 404 ... PUT .../@carbon%2fai-chat-components` — npm's way of saying the identity is not authorized to write that package.

The corollary: **if the trusted publisher is ever re-pointed at a different workflow filename, the alpha breaks with it.** Keep the npm setting and this entry point in sync.

## Troubleshooting

### Force publish

If you run into an issue where Lerna detects no changes (usually when bumping from release candidate to full release), you can run with the `force publish` option.

![Screenshot of lerna not updating due to no changes detected](https://github.com/user-attachments/assets/8c43bd62-f440-45c7-be8d-55daca9a9e4f)

Run the workflow again with both `dry run` and `force publish` options set to true so you can confirm the version bump before re-running with `force publish` set to true and `dry run` set to false.

> **Note:** when running the workflow with the `force publish` option, the workflow does not fail so make sure to cancel the workflow once it has completed running through the publish step.

![Screenshot of minor release workflow with force publish option](https://github.com/user-attachments/assets/a1535d5c-058d-4784-a46f-ae65fed3b286)

### Tag already exists

If you run into an error saying a tag already exists, that usually means the a previous job pushed out the git tags, and then failed afterwards. The current job then tries to push git tags that already exist.

![Screenshot of worfklow error due to tag already existing](https://github.com/user-attachments/assets/fc754557-5c06-4356-bad7-aef05769cdb7)

Delete the git tags by going to the [tags page on GitHub](https://github.com/carbon-design-system/carbon-ai-chat/tags) and select the `Delete tag` option in next to all the appropriate tags. Then re-run the workflow.

![Screenshot of tag page on GitHub](https://github.com/user-attachments/assets/c1c58e29-711a-4f14-81cf-9bb752be2b18)

### Branch moved during the release

If the publish step fails with `EBEHIND`, someone pushed to the release branch while the workflow was running. Lerna stops before it publishes anything, so npm and git stay in step. Re-run the workflow; it checks out the new tip.

### Publish failed after tags were pushed

If a publish error occurs after the git tags have already been pushed, it is now retried automatically.

The retry step logs a `warning` annotation on the run, so the first failure is still visible even though the run can end green.

If the retry fails with `Lerna did not push a release commit`, Lerna stopped before the release commit and tags reached the branch. Nothing was released, so re-run the workflow, as in [Branch moved during the release](#branch-moved-during-the-release).

If publishing still fails after all three retries, fix the reported error, then recover the missing versions:

1. Open the **Release start** workflow and select the release branch. Check that its package versions still match the failed release.
2. Set `type` to **retry publish** and `dry-run` to **false**. The `semver-type` and `force-publish` inputs do not affect recovery.
3. Run the workflow. It skips versioning and publishes missing versions with `lerna publish from-package`. RCs use `next`; stable versions use `latest`.

A dry run skips publishing and does not exercise recovery. Do not select **subsequent RC** to recover a full release: it creates a new prerelease and leaves the failed stable version unpublished.

### Checks are stuck on pending

Sometimes when the actions bot runs a workflow that creates a pull request the checks can get stuck in a `pending` state that never seems to resolve. If this happens you can simply push an empty commit to the pull request to manually force the checks to re-run `git commit --allow-empty -m "chore: trigger ci" && git push`.
