#!/usr/bin/env node

/**
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const child = require('child_process');
const fs = require('fs');
const path = require('path');
const { Command } = require('commander');

const program = new Command();

program
  .option('-f, --tagFrom <git tag from>', 'Git tag range from')
  .option('-t, --tagTo <git tag to>', 'Git tag range from');

program.parse(process.argv);

/**
 * Stores the arguments
 *
 * @type {commander.Command}
 */
const args = program.opts();

/**
 * Tag From (-f)
 *
 * @type {string}
 */
const { tagFrom } = args;

/**
 * Tag To (-t)
 *
 * @type {string}
 */
const { tagTo } = args;

const toTag = tagTo !== undefined ? tagTo : 'HEAD';

/**
 * Uses a delimiter for splitting the comments into an array
 *
 * @type {string}
 */
const delimiter = '----DELIMITER----';

// We keep a list of commits that are process-oriented that we never want to
// show up in generated changelogs
const denyList = [
  'chore(release): publish [skip ci]',
  'chore(release): v',
  'chore(docs): update API symbol index',
];

// A `!` before the colon marks a breaking change, whatever the type
const breakingPattern = /^\w+(\([^)]*\))?!:/;

/**
 * Returns the key two copies of the same change share: the trailing PR number,
 * or the whole subject when there is none
 *
 * @param {string} subject Commit subject
 * @returns {string} Commit key
 */
function getCommitKey(subject) {
  const match = subject.match(/\(#(\d+)\)$/);
  return match ? match[1] : subject;
}

/**
 * Returns the keys of commits the previous tag already shipped but the new tag
 * cannot reach. Fixes are cherry-picked from `main` onto the release branch and
 * the release PR is squash-merged back, so the `main` copy of a shipped fix is
 * never an ancestor of the previous tag and `git log` alone lists it again.
 *
 * @returns {Set<string>} Shipped commit keys
 */
function getShippedKeys() {
  const output = child
    .execSync(`git log ${toTag}..${tagFrom} --pretty=format:"%s"`)
    .toString('utf-8');

  return new Set(output.split('\n').filter(Boolean).map(getCommitKey));
}

const shippedKeys = getShippedKeys();

/**
 * Returns back the commits in an array
 *
 * @param {string} folder Folder to get commit log for
 * @returns {string[]} Commits array of objects
 */
function getCommits(folder) {
  // Gets the git output between the two tags
  const output = child
    .execSync(
      `git log ${tagFrom}..${toTag} --pretty=format:"%s"${delimiter} -- ${folder}`
    )
    .toString('utf-8');

  // Generates the array of commit comments
  return output.split(`${delimiter}\n`);
}

/**
 * Returns the docs site address of the `@carbon/ai-chat` migration guide.
 * TypeDoc names the page after the guide's title, with `_` for each character
 * it does not allow in a URL. The versioned folder keeps serving this release's
 * guide after later majors ship. A missing page redirects to a general 404, so
 * a release without a guide of its own gets no link.
 *
 * @param {string} folder Package folder
 * @param {string} version Package version, prerelease suffix included
 * @returns {string | undefined} Guide address
 */
function getChatGuideUrl(folder, version) {
  const guide = path.join(folder, `docs/Migration-${version.split('-')[0]}.md`);
  if (!fs.existsSync(guide)) {
    return undefined;
  }
  const title = fs
    .readFileSync(guide, 'utf8')
    .match(/^title: (['"]?)(.+)\1$/m)?.[2];
  if (!title) {
    return undefined;
  }
  const page = title.replace(/[^\w().,+-]/g, '_');
  return `https://chat.carbondesignsystem.com/version/v${version}/docs/documents/${page}.html`;
}

/**
 * Returns the GitHub address of the `@carbon/ai-chat-components` migration
 * guide, which no site publishes. The release tag keeps the link on the guide
 * as it shipped. Only an `x.0.0` release has one.
 *
 * @param {string} folder Package folder
 * @param {string} version Package version, prerelease suffix included
 * @returns {string | undefined} Guide address
 */
function getComponentsGuideUrl(folder, version) {
  const [major, minor, patch] = version.split('-')[0].split('.');
  const guide = path.posix.join(folder, `docs/guides/v${major}-migration.md`);
  if (minor !== '0' || patch !== '0' || !fs.existsSync(guide)) {
    return undefined;
  }
  return `https://github.com/carbon-design-system/carbon-ai-chat/blob/${toTag}/${guide}`;
}

/**
 * Renders the breaking changes section
 *
 * @param {string[]} breaking Breaking commit subjects
 * @param {string} version Package version
 * @param {string | undefined} guideUrl Migration guide address
 * @returns {string} Section content, empty without breaking changes
 */
function getBreakingSection(breaking, version, guideUrl) {
  if (breaking.length === 0) {
    return '';
  }
  const link = guideUrl
    ? `See the [${version.split('-')[0]} migration guide](${guideUrl}).\n\n`
    : '';
  const list = breaking.map((commit) => `- ${commit}\n`).join('');
  return `### Breaking changes :boom:\n${link}${list}\n`;
}

/**
 * Gets the changelog content
 *
 * @param {string} pkgName Package name
 * @param {string} folder Folder for git log
 * @param {(folder: string, version: string) => string | undefined} getGuideUrl Finds the package's migration guide
 * @returns {string} Changelog content
 */
function getChangelog(pkgName, folder, getGuideUrl) {
  const packageJson = require(`.${folder}/package.json`);
  // Stores the changelog
  let changelog = `## \`${pkgName}@${packageJson.version}\`\n`;

  // Stores the list of breaking changes
  const breaking = [];

  // Stores the list of features
  const features = [];

  // Stores the list of fixes
  const fixes = [];

  // Stores the list of chores
  const chores = [];

  const commitsInFolder = getCommits(folder);

  const commitsArray = commitsInFolder.filter((commit) => {
    for (const deny of denyList) {
      if (commit.includes(deny)) {
        return false;
      }
    }
    return !shippedKeys.has(getCommitKey(commit.replace(delimiter, '')));
  });

  commitsArray.forEach((commit) => {
    const commitParse = commit.replace(delimiter, '');
    if (breakingPattern.test(commit)) {
      breaking.push(commitParse);
      return;
    }

    if (commit.startsWith('feat')) {
      features.push(commitParse);
    }

    if (commit.startsWith('fix')) {
      fixes.push(commitParse);
    }

    if (
      commit.startsWith('build') ||
      commit.startsWith('ci') ||
      commit.startsWith('chore') ||
      commit.startsWith('docs') ||
      commit.startsWith('perf') ||
      commit.startsWith('refactor') ||
      commit.startsWith('revert') ||
      commit.startsWith('style') ||
      commit.startsWith('test')
    ) {
      chores.push(commitParse);
    }
  });

  changelog += getBreakingSection(
    breaking,
    packageJson.version,
    getGuideUrl(folder, packageJson.version)
  );

  if (features.length !== 0) {
    changelog += `### Features :rocket:\n`;
    features.map((feature) => {
      changelog += `- ${feature}\n`;
    });
    changelog += '\n';
  }

  if (fixes.length !== 0) {
    changelog += `### Bug fixes :bug:\n`;
    fixes.map((fix) => {
      changelog += `- ${fix}\n`;
    });
    changelog += '\n';
  }

  if (chores.length !== 0) {
    changelog += `### Housekeeping :house:\n`;
    chores.map((chore) => {
      changelog += `- ${chore}\n`;
    });
    changelog += '\n';
  }

  if (
    breaking.length === 0 &&
    features.length === 0 &&
    fixes.length === 0 &&
    chores.length === 0
  ) {
    changelog = '';
  }

  return changelog;
}

/**
 * Renders the log
 */
function generateLog() {
  let log = '';

  /**
   * if you have multiple packages, you can add them here to the `log` variable
   * and they will be formated into separate sections in the release notes
   *
   * ie:
   * log += getChangelog("@carbon/monorepo-template", "./packages/ai-chat");
   * log += getChangelog('@carbon/monorepo-template-styles','./packages/styles');
   *
   */
  log += getChangelog('@carbon/ai-chat', './packages/ai-chat', getChatGuideUrl);
  log += getChangelog(
    '@carbon/ai-chat-components',
    './packages/ai-chat-components',
    getComponentsGuideUrl
  );

  console.log(log);

  return log;
}

generateLog();
