/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Checks the public phone stylesheet as it ships in `css/chat-phone-layout.css`.
 * It compiles `src/globals/scss/_chat-phone-layout.scss` the way
 * `tasks/rollup.aichat.js` compiles the public stylesheets, with the same load
 * paths. `@carbon/ai-chat-components/scss` resolves to that package's built
 * `scss/` folder, so a local run needs a fresh components build.
 */

import { resolve } from 'path';
import postcss, { type AtRule, type Rule } from 'postcss';
import * as sass from 'sass';

const PACKAGE_ROOT = resolve(import.meta.dirname, '../..');
const ENTRY = resolve(PACKAGE_ROOT, 'src/globals/scss/_chat-phone-layout.scss');

const SELECTORS = [
  '.cds-aichat-fullscreen',
  '.cds-aichat-float--open.cds-aichat-fullscreen',
  '.cds-aichat-sidebar.cds-aichat-fullscreen',
];

function compile() {
  const { css } = sass.compile(ENTRY, {
    loadPaths: [
      resolve(PACKAGE_ROOT, 'node_modules'),
      resolve(PACKAGE_ROOT, '../../node_modules'),
    ],
    style: 'expanded',
    quietDeps: true,
  });
  return postcss.parse(css);
}

/** The declarations of the rule that lists every phone selector. */
function declarations(rule: Rule): Record<string, string> {
  const found: Record<string, string> = {};
  rule.walkDecls((decl) => {
    found[decl.prop] = decl.value;
  });
  return found;
}

describe('chat-phone-layout stylesheet', () => {
  const root = compile();
  const rules: Rule[] = [];
  root.walkRules((rule) => {
    rules.push(rule);
  });
  const isPhoneRule = (rule: Rule) =>
    SELECTORS.every((selector) => rule.selectors.includes(selector));

  it('sizes the class with 100vw and 100vh, outside any @supports block', () => {
    const base = rules.find(
      (rule) => isPhoneRule(rule) && rule.parent?.type === 'root'
    );
    expect(base).toBeDefined();
    expect(declarations(base)).toMatchObject({
      position: 'fixed',
      'inline-size': 'calc(100vw - 4px)',
      'block-size': 'calc(100vh - 4px)',
      'inset-block-start': '2px',
      'inset-inline-start': '2px',
      'inset-block-end': 'auto',
      'inset-inline-end': 'auto',
      'min-inline-size': '0',
      'min-block-size': '0',
      // Keeps the window's end edge clear of a classic scrollbar.
      'max-inline-size': 'calc(100% - 4px)',
      'max-block-size': 'calc(100% - 4px)',
      'z-index': 'var(--cds-aichat-z-index, 99999)',
    });
  });

  it('overrides the size with 100dvw and 100dvh where the browser supports them', () => {
    const override = rules.find((rule) => {
      const parent = rule.parent as AtRule;
      return (
        isPhoneRule(rule) &&
        parent?.type === 'atrule' &&
        parent.name === 'supports' &&
        parent.params === '(height: 100dvh)'
      );
    });
    expect(override).toBeDefined();
    expect(declarations(override)).toEqual({
      'inline-size': 'calc(100dvw - 4px)',
      'block-size': 'calc(100dvh - 4px)',
    });
  });

  it('writes no public --cds-aichat-* token', () => {
    const written: string[] = [];
    root.walkDecls((decl) => {
      if (decl.prop.startsWith('--cds-aichat-')) {
        written.push(decl.prop);
      }
    });
    expect(written).toEqual([]);
  });
});
