/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Everything an SDK host can reach is tagged `@category SDK`, so one docs page holds the whole
 * surface (ADR-0002). A shared type keeps its other categories and gains this one. Reads source, so
 * it needs no docs build.
 */

import ts from 'typescript';
import { surfaceReport } from '../architecture/helpers/sdkSurface';
import {
  ENTRIES,
  SDK_ROOTS,
  categories,
  entryProgram,
  exportsOf,
  packageRoot,
  sdkSurface,
} from './helpers/sdkSurface';

const surface = sdkSurface();
const names = new Set(surface.map(({ name }) => name));

it('starts from every SDK root', () => {
  for (const root of SDK_ROOTS) {
    expect(names.has(root)).toBe(true);
  }
});

it('stops at the conversation, without reaching the prebuilt chat', () => {
  for (const name of [
    'ChatUIInstance',
    'ChatUIInstanceMessaging',
    'ChatUIState',
    'ChatUIConfig',
    'ChatUIMessagingConfig',
    'ChatUIErrorData',
    'ChatUIUploadConfig',
    'ChatUILifecycleConfig',
  ]) {
    expect(names.has(name)).toBe(false);
  }
});

it('tags every reachable exported type with @category SDK', () => {
  const missing = surface
    .filter(({ pairedType }) => !pairedType)
    .filter(({ node }) => !categories(node).includes('SDK'))
    .map(({ name, file }) => `${name} (${file})`);
  expect([...new Set(missing)].sort()).toEqual([]);
});

describe('ChatSDK names', () => {
  const program = entryProgram([ENTRIES.client, ENTRIES.server, ENTRIES.sdk]);

  /** The `ChatSDK…` names a report of what `entry` reaches lists. */
  const reached = (entry: string) =>
    [
      ...surfaceReport(program, entry, packageRoot).matchAll(
        /^\w+ (ChatSDK\w*)/gm
      ),
    ]
      .map(([, name]) => name)
      .sort();

  it('marks every ChatSDK declaration @experimental', () => {
    const declarations = [...exportsOf(program, ENTRIES.sdk)]
      .filter(([name]) => name.startsWith('ChatSDK'))
      .flatMap(([, symbol]) => symbol.declarations ?? []);
    expect(declarations.length).toBeGreaterThan(0);
    const unmarked = declarations
      .filter(
        (node) =>
          !ts
            .getJSDocTags(node)
            .some(({ tagName }) => tagName.text === 'experimental')
      )
      .map((node) => (node as ts.NamedDeclaration).name!.getText());
    expect(unmarked).toEqual([]);
  });

  it('reaches every ChatSDK name only from the SDK entry', () => {
    expect(reached(ENTRIES.sdk)).toContain('ChatSDKConfig');
    expect(reached(ENTRIES.client)).toEqual([]);
    expect(reached(ENTRIES.server)).toEqual([]);
  });
});
