/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * The work behind llmsPlugin.js, kept apart so tests can drive it: reads the
 * guides from the rendered project, writes `llms.txt` and the Markdown copies
 * into the output, then logs an error for each link that resolves to nothing,
 * which makes TypeDoc exit non-zero.
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { ReflectionKind } from 'typedoc';

import { extractRecords } from './apiIndexCore.js';
import { findBrokenLinks, serializeLlmsFiles } from './llmsSerializer.js';

const LINK_TAGS = new Set(['@link', '@linkcode', '@linkplain']);

/** The page URL a reflection renders on, walking up to an owner that has one. */
function pageUrl(router, refl) {
  let target = refl;
  while (target && !router.hasUrl(target)) {
    target = target.parent;
  }
  return target ? router.getFullUrl(target) : undefined;
}

/** Where a display part links, resolved the way TypeDoc's own renderer does. */
function hrefFor(part, router, project) {
  if (part.kind === 'inline-tag' && LINK_TAGS.has(part.tag)) {
    if (typeof part.target === 'string') {
      return part.target === '#' ? undefined : part.target;
    }
    return part.target && 'id' in part.target
      ? pageUrl(router, part.target)
      : undefined;
  }
  if (part.kind === 'relative-link' && typeof part.target === 'number') {
    const target = project.files.resolve(part.target, project);
    let url;
    if (typeof target === 'object') {
      url = pageUrl(router, target);
    } else {
      const name = project.files.getName(part.target);
      url = name && `media/${name}`;
    }
    return url && part.targetAnchor ? `${url}#${part.targetAnchor}` : url;
  }
  return undefined;
}

function toGuide(doc, router, project) {
  return {
    title: doc.name,
    url: router.getFullUrl(doc),
    parts: doc.content.map((part) => ({
      ...part,
      href: hrefFor(part, router, project),
    })),
    children: collectGuides(doc.children ?? [], router, project),
  };
}

function collectGuides(docs, router, project) {
  return docs
    .filter((doc) => router.hasUrl(doc))
    .map((doc) => toGuide(doc, router, project));
}

/**
 * Handles `Renderer.EVENT_END`. Must run synchronously: the router is only
 * live until render ends.
 *
 * @param {import("typedoc").Application} app
 * @param {import("typedoc").RendererEvent} event
 * @param {string} version Package version for the llms.txt header.
 */
export function writeLlms(app, event, version) {
  const router = app.renderer.router;
  if (!router) {
    app.logger.warn(
      'llmsPlugin: renderer.router unavailable at EVENT_END; skipping llms.txt.'
    );
    return;
  }

  const { project, outputDirectory } = event;
  // List top-level guides in `projectDocuments` order, Overview first,
  // rather than the navigation's alphabetical order.
  const order = app.options.getValue('projectDocuments').map((p) => resolve(p));
  const rank = (doc) => {
    const path = project.files.getReflectionPath(doc);
    const at = path ? order.indexOf(resolve(path)) : -1;
    return at === -1 ? order.length : at;
  };
  const docs = [...(project.documents ?? [])].sort((a, b) => rank(a) - rank(b));
  const guides = collectGuides(docs, router, project);
  // Documents attached to declarations aren't in the project tree; list
  // them after it so every guide page still gets a copy.
  const listed = new Set();
  const mark = (gs) =>
    gs.forEach((g) => {
      listed.add(g.url);
      mark(g.children);
    });
  mark(guides);
  for (const doc of project.getReflectionsByKind(ReflectionKind.Document)) {
    if (router.hasUrl(doc) && !listed.has(router.getFullUrl(doc))) {
      guides.push({ ...toGuide(doc, router, project), children: [] });
    }
  }

  const records = extractRecords(project, router);
  const files = serializeLlmsFiles(records, guides, {
    version,
    categoryOrder: app.options.getValue('categoryOrder'),
  });
  for (const [path, content] of Object.entries(files)) {
    const file = join(outputDirectory, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }

  for (const { file, href } of findBrokenLinks(files, (path) =>
    existsSync(join(outputDirectory, path))
  )) {
    app.logger.error(`llmsPlugin: ${file} links to missing ${href}`);
  }
  app.logger.info(
    `llmsPlugin: wrote llms.txt and ${Object.keys(files).length - 1} Markdown pages.`
  );
}
