/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Renders the 2.0.0 migration guide from one Markdown file per entry under
 * `docs/migration/2.0.0/<topic>/`. [migrationGuideCore.js](./migrationGuideCore.js)
 * validates the entries and writes the Markdown; this file is the TypeDoc
 * wiring.
 *
 * Hooks `Converter.EVENT_CREATE_DOCUMENT`, which fires before `{@link}` tags
 * resolve, so links in the generated text and in entry bodies are checked
 * like any hand-written page. TypeDoc creates a hub before its `children:`,
 * so the hub's event reads every entry and the topic pages' events splice
 * them in. The hub has lost `children` from its front matter by then, so the
 * topic list comes from re-reading the file.
 *
 * Problems go to `logger.error`, which fails the build: a validation warning
 * raised during conversion doesn't count toward
 * `treatValidationWarningsAsErrors` (see
 * [demoteValidationWarningsPlugin.js](./demoteValidationWarningsPlugin.js)).
 * A problem with an entry fails before any site is written. Each entry's
 * predicted anchor is checked against its rendered heading, because TypeDoc
 * only warns on a broken anchor; a mismatch fails the run after rendering.
 *
 * @type {import("typedoc").PluginHost}
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { Converter, MinimalSourceFile, Renderer, Slugger } from 'typedoc';

import {
  anchorMismatches,
  buildModel,
  renderMap,
  topicParts,
  validateEntries,
} from './migrationGuideCore.js';

const HUB = 'Migration-2.0.0.md';
const TOPIC_FILE = /^Migration-2\.0\.0-([a-z0-9-]+)\.md$/;
const ENTRY_DIR = join('migration', '2.0.0');
const PREFIX = 'migrationGuidePlugin:';

/** Everything after a leading front matter block. */
const bodyOf = (text) => text.replace(/^---\n[\s\S]*?\n---\n?/, '');

/** A directory's entries, minus dotfiles such as `.DS_Store`. */
const visible = (dir) =>
  readdirSync(dir, { withFileTypes: true }).filter(
    (entry) => !entry.name.startsWith('.')
  );

/** Every `<topic>/<slug>.md` under `root`, and anything else found there. */
function listEntryFiles(root) {
  const files = [];
  const stray = [];
  const topics = existsSync(root) ? visible(root) : [];
  for (const topic of topics) {
    const folder = join(root, topic.name);
    const children = topic.isDirectory() ? visible(folder) : [];
    if (!topic.isDirectory()) {
      stray.push(folder);
    }
    for (const file of children) {
      const path = join(folder, file.name);
      if (file.isFile() && file.name.endsWith('.md')) {
        files.push({
          topic: topic.name,
          slug: file.name.slice(0, -3),
          file: path,
        });
      } else {
        stray.push(path);
      }
    }
  }
  return { files, stray };
}

/** Parses Markdown the way TypeDoc parses a project document. */
function parse(app, text, path, refl) {
  return app.converter.parseRawComment(
    new MinimalSourceFile(text, path),
    refl.project.files
  );
}

function appendMarkdown(app, refl, markdown, path) {
  const { content } = parse(app, markdown, path, refl);
  refl.content.push({ kind: 'text', text: '\n\n' }, ...content);
}

/**
 * Reads the hub's topic list and every entry, and validates them.
 *
 * @returns {{ topics: string[], entries: object[], problems: string[] }}
 */
function readGuide(app, refl, hubPath) {
  const problems = [];
  const { children } = parse(
    app,
    readFileSync(hubPath, 'utf8'),
    hubPath,
    refl
  ).frontmatter;
  const topics = [];
  const topicTitles = new Map();
  for (const child of Array.isArray(children) ? children : []) {
    const topic = TOPIC_FILE.exec(basename(String(child)))?.[1];
    const page = topic && join(dirname(hubPath), String(child));
    if (topic) {
      topics.push(topic);
      // TypeDoc reports a missing child itself; the map then shows the folder.
      const title = existsSync(page)
        ? parse(app, readFileSync(page, 'utf8'), page, refl).frontmatter.title
        : undefined;
      topicTitles.set(topic, typeof title === 'string' ? title : topic);
    } else {
      problems.push(
        `${hubPath}: children entry ${JSON.stringify(child)} is not a Migration-2.0.0-<topic>.md page.`
      );
    }
  }

  const { files, stray } = listEntryFiles(join(dirname(hubPath), ENTRY_DIR));
  for (const path of stray) {
    problems.push(
      `${path}: only Markdown entry files belong in a topic folder under ${ENTRY_DIR}.`
    );
  }
  const entries = files.map((entry) => {
    app.watchFile(entry.file);
    const text = readFileSync(entry.file, 'utf8').replaceAll('\r\n', '\n');
    const { content, frontmatter } = parse(app, text, entry.file, refl);
    return { ...entry, frontmatter, body: bodyOf(text), content };
  });
  for (const error of validateEntries(entries, topics).errors) {
    problems.push(`${error.file}: ${error.field} ${error.message}`);
  }
  return { topics, topicTitles, entries, problems };
}

/** @param {import("typedoc").Application} app */
export function load(app) {
  let state = null;
  const fail = (message) => app.logger.error(`${PREFIX} ${message}`);

  function onHub(refl, hubPath) {
    const { topics, topicTitles, entries, problems } = readGuide(
      app,
      refl,
      hubPath
    );
    problems.forEach(fail);
    if (problems.length) {
      state = { failed: true };
      return;
    }
    const sluggerOptions = app.options.getValue('sluggerConfiguration');
    const model = buildModel(entries, (text) =>
      new Slugger(sluggerOptions).slug(text)
    );
    state = {
      model,
      contentById: new Map(
        entries.map((e) => [`${e.topic}/${e.slug}`, e.content])
      ),
      topicByPage: new Map(),
      renderedTopics: new Set(),
    };
    appendMarkdown(app, refl, renderMap(model, topicTitles), hubPath);
    app.logger.info(
      `${PREFIX} rendered ${model.entries.length} entries across ${topics.length} topics.`
    );
  }

  function onTopic(refl, path, topic) {
    if (!state) {
      fail(
        `${path}: topic page was created before ${HUB}. List it under the hub's children.`
      );
      return;
    }
    if (state.failed) {
      return;
    }
    state.topicByPage.set(refl, topic);
    for (const part of topicParts(state.model.byTopic.get(topic) ?? [])) {
      if ('markdown' in part) {
        appendMarkdown(app, refl, part.markdown, path);
      } else {
        // Parsed with the entry's own path, so its relative links resolve.
        refl.content.push(
          { kind: 'text', text: '\n\n' },
          ...state.contentById.get(part.entry.id)
        );
      }
    }
  }

  app.converter.on(Converter.EVENT_BEGIN, () => {
    state = null;
  });

  app.converter.on(Converter.EVENT_CREATE_DOCUMENT, (_context, refl) => {
    const path = app.files.getReflectionPath(refl) ?? '';
    const name = basename(path);
    const topic = TOPIC_FILE.exec(name)?.[1];
    if (name === HUB) {
      onHub(refl, path);
    } else if (topic) {
      onTopic(refl, path, topic);
    }
  });

  app.renderer.on(Renderer.EVENT_END_PAGE, (page) => {
    const topic = state?.topicByPage?.get(page.model);
    if (topic) {
      state.renderedTopics.add(topic);
      const headings = page.pageSections.flatMap((section) => section.headings);
      const entries = state.model.byTopic.get(topic) ?? [];
      for (const { entry, link } of anchorMismatches(headings, entries)) {
        fail(
          `${entry.file}: the map links #${entry.anchor}, but the entry's heading renders as ${link ?? 'nothing'}. Another heading on the page has the same text; give the entry a distinct title.`
        );
      }
    }
  });

  app.renderer.on(Renderer.EVENT_END, () => {
    for (const topic of state?.model?.byTopic.keys() ?? []) {
      if (!state.renderedTopics.has(topic)) {
        fail(
          `topic page Migration-2.0.0-${topic}.md has entries but was never rendered.`
        );
      }
    }
  });
}
