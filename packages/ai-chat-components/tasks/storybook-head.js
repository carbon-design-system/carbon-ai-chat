/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createRequire } from 'node:module';

// Keeps RC and alpha Storybooks out of search results. Both Storybook
// configs pass their `managerHead` and `previewHead` through `withNoindex`,
// which adds a robots meta when either package version has a prerelease
// part. Either, because lerna versions the packages independently: an RC can
// leave the components at a full version while their Storybook still syncs
// to `tag/next`. `DOCS_RELEASE_VERSION` replaces both versions, so a local
// build can take the prerelease path. The chat docs make the same check in
// packages/ai-chat/docs/typedoc/releaseSitePlugin.js.

export const NOINDEX = '<meta name="robots" content="noindex" />';

/**
 * True when any version has a prerelease part (`2.0.0-rc.1`). Build metadata
 * after `+` can hold a hyphen, so only the part before it counts.
 */
export function isPrerelease(versions, override) {
  return (override ? [override] : versions).some((v) =>
    v.split('+')[0].includes('-')
  );
}

/** The components and chat package versions. */
export function packageVersions() {
  const require = createRequire(import.meta.url);
  return [
    require('../package.json').version,
    require('@carbon/ai-chat/package.json').version,
  ];
}

/**
 * `head` with the noindex meta appended on a prerelease, unchanged
 * otherwise. Storybook passes in the head built so far, which includes the
 * matching `*-head.html` file's content.
 */
export function withNoindex(
  head = '',
  versions = packageVersions(),
  override = process.env.DOCS_RELEASE_VERSION
) {
  return isPrerelease(versions, override) ? `${head}\n${NOINDEX}\n` : head;
}
