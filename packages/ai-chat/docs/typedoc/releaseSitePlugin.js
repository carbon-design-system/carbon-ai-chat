/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Points search engines at the `tag/latest` copy of a full release. The CDN
 * syncs one build to both `tag/latest/docs/` and `version/v<version>/docs/`,
 * so a full-release build sets `hostedBaseUrl`, which makes TypeDoc write
 * `sitemap.xml`, and gives every page a canonical link to its `tag/latest`
 * URL. RC and alpha builds get neither; instead every page carries a
 * noindex robots meta, so their `tag/next` and `tag/alpha` copies stay out
 * of search results.
 *
 * A build counts as a prerelease when either package version has a
 * prerelease part: lerna versions the packages independently, so an RC can
 * leave the components at a full version. `DOCS_RELEASE_VERSION` replaces
 * both versions, so a local build can take the prerelease path.
 *
 * @type {import("typedoc").PluginHost}
 */

import { createRequire } from 'node:module';

import { Converter, JSX } from 'typedoc';

export const HOSTED_BASE_URL =
  'https://chat.carbondesignsystem.com/tag/latest/docs/';

/**
 * True when no version has a prerelease part (`2.0.0-rc.1`,
 * `2.0.0-alpha.3`). Build metadata after `+` can hold a hyphen, so only
 * the part before it counts. A non-empty `override` stands in for both
 * versions.
 *
 * @param {string} chatVersion
 * @param {string} componentsVersion
 * @param {string} [override] `DOCS_RELEASE_VERSION`.
 */
export function isFullRelease(chatVersion, componentsVersion, override) {
  const versions = override ? [override] : [chatVersion, componentsVersion];
  return versions.every((version) => !version.split('+')[0].includes('-'));
}

/**
 * The URL a page's canonical link names, built the way TypeDoc builds each
 * sitemap `<loc>`, so the two always match.
 *
 * @param {string} pageUrl Output-relative page URL ("interfaces/Foo.html").
 * @param {string} baseUrl
 */
export function canonicalUrl(pageUrl, baseUrl) {
  return new URL(pageUrl, baseUrl).toString();
}

/**
 * Both package versions. Resolved from TypeDoc's absolute entry point rather
 * than `import.meta.url`, which doesn't survive the CommonJS transform the
 * specs run under.
 */
function packageVersions(app) {
  const [entryPoint] = app.options.getValue('entryPoints');
  const require = createRequire(entryPoint);
  return [
    require('../package.json').version,
    require('@carbon/ai-chat-components/package.json').version,
  ];
}

export function load(app) {
  // Starts on the noindex side, so a build that skips Converter begin can't
  // publish an indexable prerelease.
  let fullRelease = false;

  // Set on Converter begin, not in load: bootstrap resets the options after
  // plugins load, and TypeDoc's sitemap reads the value at render begin.
  app.converter.on(Converter.EVENT_BEGIN, () => {
    const [chat, components] = packageVersions(app);
    fullRelease = isFullRelease(
      chat,
      components,
      process.env.DOCS_RELEASE_VERSION
    );
    if (fullRelease) {
      app.options.setValue('hostedBaseUrl', HOSTED_BASE_URL);
    }
  });

  app.renderer.hooks.on('head.begin', (context) => {
    if (!fullRelease) {
      return JSX.createElement('meta', { name: 'robots', content: 'noindex' });
    }
    const baseUrl = context.options.getValue('hostedBaseUrl');
    // TypeDoc already gives index.html a canonical to the base URL itself.
    if (!baseUrl || context.page.url === 'index.html') {
      return JSX.createElement(JSX.Fragment, null);
    }
    return JSX.createElement('link', {
      rel: 'canonical',
      href: canonicalUrl(context.page.url, baseUrl),
    });
  });
}
