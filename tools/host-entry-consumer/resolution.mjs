/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as sass from 'sass';
import ts from 'typescript';

const trees = ['es'];
const source = `
import type { CSSResult } from 'lit';
import { createElement, type ComponentType } from 'react';
import { ChatContainer, ChatCustomElement } from '@carbon/ai-chat';
import ContainerHost from '@carbon/ai-chat/es/web-components/cds-aichat-container/index.js';
import CustomElementHost from '@carbon/ai-chat/es/web-components/cds-aichat-custom-element/index.js';
import ChatElementHost from '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
import PureChatElement from '@carbon/ai-chat/es/web-components/cds-aichat/cds-aichat.js';
import PureCustomElement from '@carbon/ai-chat/es/web-components/cds-aichat-custom-element/cds-aichat-custom-element.js';
import type { CdsAiChatAttributes, CdsAiChatCustomElementAttributes } from '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
import type { ChatInstance, PublicConfig } from '@carbon/ai-chat/es/web-components/cds-aichat-container/index.js';
import type { ChatInstance as OuterInstance, PublicConfig as OuterConfig } from '@carbon/ai-chat/es/web-components/cds-aichat-custom-element/index.js';
import { inlineMarkdownStyles } from '@carbon/ai-chat-components/es/components/markdown/index.js';
const containerConstructor: CustomElementConstructor = ContainerHost;
const outerConstructor: CustomElementConstructor = CustomElementHost;
// The deprecated entry and pure class module name the same class as cds-aichat.
const sameHost: typeof ChatElementHost = CustomElementHost;
const samePure: typeof PureChatElement = PureCustomElement;
const attributesAlias: CdsAiChatCustomElementAttributes = {} as CdsAiChatAttributes;
const attributes: CdsAiChatAttributes = {} as CdsAiChatCustomElementAttributes;
const container = new ContainerHost();
const outer = new CustomElementHost();
container.aiEnabled = true;
container.openChatByDefault = true;
container.header = { title: 'Packed host' };
outer.aiEnabled = true;
outer.openChatByDefault = true;
outer.header = { title: 'Packed host' };
createElement(ChatContainer, { openChatByDefault: true });
createElement(ChatCustomElement, { className: 'packed-host', openChatByDefault: true });
// @ts-expect-error Hosts are HTMLElement constructors rather than React components.
const containerAsReact: ComponentType<any> = ContainerHost;
// @ts-expect-error Hosts are HTMLElement constructors rather than React components.
const outerAsReact: ComponentType<any> = CustomElementHost;
// @ts-expect-error A React wrapper is not the browser host constructor.
const reactAsHost: typeof ContainerHost = ChatContainer;
// @ts-expect-error Inherited config fields retain their Boolean types.
container.aiEnabled = 'yes';
// @ts-expect-error Both hosts retain their config field types.
outer.openChatByDefault = 'yes';
// Host paths still publish the root types they resolved to before.
const hostConfig: PublicConfig = { openChatByDefault: true };
const outerConfig: OuterConfig = hostConfig;
type HostInstances = [ChatInstance, OuterInstance];
// The package publishes inline Markdown styles as a resolvable CSSResult.
const regularStyles: CSSResult = inlineMarkdownStyles;
type IsAny<T> = 0 extends 1 & T ? true : false;
const regularIsAny: IsAny<typeof inlineMarkdownStyles> = false;
// @ts-expect-error The regular style value is not a number.
const regularNumber: number = inlineMarkdownStyles;
export { containerConstructor, outerConstructor, container, outer, outerConfig };
export { sameHost, samePure, attributesAlias, attributes };
export { regularStyles, regularIsAny };
export type { HostInstances };
`;

// Match a whole '..' segment so a name like '..foo' stays inside.
// A cross-drive Windows path is absolute rather than starting with '..'.
function inside(root, path) {
  const local = relative(root, path);
  return local !== '..' && !local.startsWith(`..${sep}`) && !isAbsolute(local);
}

async function declaredPackages(root) {
  const manifest = JSON.parse(
    await readFile(join(root, 'package.json'), 'utf8')
  );
  return new Set([
    manifest.name,
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
  ]);
}

// Strict installs resolve only declared packages from published declarations.
function assertDeclaredImport(name, declared, specifier, from) {
  const packageName = specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');
  assert.ok(
    declared.has(packageName),
    `${name}: ${from} imports undeclared ${packageName}.`
  );
}

async function assertLocalDeclarations(consumer, name, program, options) {
  const chatRoot = await realpath(
    join(consumer, 'node_modules/@carbon/ai-chat')
  );
  const declared = await declaredPackages(chatRoot);
  for (const declaration of program.getSourceFiles()) {
    if (
      !declaration.isDeclarationFile ||
      !inside(chatRoot, declaration.fileName)
    ) {
      continue;
    }
    for (const imported of ts.preProcessFile(declaration.text).importedFiles) {
      if (!imported.fileName.startsWith('.')) {
        assertDeclaredImport(
          name,
          declared,
          imported.fileName,
          declaration.fileName
        );
        continue;
      }
      const resolved = ts.resolveModuleName(
        imported.fileName,
        declaration.fileName,
        options,
        ts.sys
      ).resolvedModule;
      assert.ok(
        resolved,
        `${name}: missing published declaration dependency ${imported.fileName} from ${declaration.fileName}.`
      );
      assert.ok(
        inside(chatRoot, await realpath(resolved.resolvedFileName)),
        'Local declaration references must stay inside the packed chat package.'
      );
    }
  }
}

async function assertTypePaths(consumer, name, program, fixture, options) {
  const installed = await realpath(join(consumer, 'node_modules'));
  for (const statement of program.getSourceFile(fixture).statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !statement.moduleSpecifier.text.startsWith('@carbon/')
    ) {
      continue;
    }
    const specifier = statement.moduleSpecifier.text;
    const resolved = ts.resolveModuleName(
      specifier,
      fixture,
      options,
      ts.sys,
      undefined,
      undefined,
      ts.ModuleKind.ESNext
    ).resolvedModule;
    assert.ok(resolved, `${name}: unresolved import ${specifier}.`);
    assert.ok(
      inside(installed, await realpath(resolved.resolvedFileName)),
      `${specifier} must resolve inside the packed consumer.`
    );
  }
  await assertLocalDeclarations(consumer, name, program, options);
}

async function assertInlineStyleDeclarations(
  consumer,
  name,
  program,
  fixture,
  options
) {
  const root = await realpath(
    join(consumer, 'node_modules/@carbon/ai-chat-components')
  );
  const declared = await declaredPackages(root);
  const resolve = (specifier, from) =>
    ts.resolveModuleName(specifier, from, options, ts.sys).resolvedModule
      ?.resolvedFileName;
  // The program keeps a symlink inside a package under the path TypeScript
  // resolved, so the walk keys files by that path. Real paths only check
  // containment.
  const pending = [];
  for (const tree of trees) {
    const specifier = `@carbon/ai-chat-components/${tree}/components/markdown/index.js`;
    const index = resolve(specifier, fixture);
    assert.ok(index, `${name}: unresolved style import ${specifier}.`);
    assert.equal(
      await realpath(index),
      join(root, tree, 'components/markdown/index.d.ts'),
      `${name}: style imports must resolve to the installed packed declarations.`
    );
    // The legacy path forwards to the component folder, which owns the
    // style declarations.
    const styles = resolve('../aichat-markdown/inline-markdown.js', index);
    assert.ok(styles, `${name}: unresolved inline Markdown styles in ${tree}.`);
    pending.push(styles);
  }
  const visited = new Set();
  while (pending.length) {
    const path = pending.pop();
    if (visited.has(path)) {
      continue;
    }
    visited.add(path);
    // A sibling .ts source wins resolution, and consumers would type-check it.
    assert.match(path, /\.d\.[cm]?ts$/);
    const declaration = program.getSourceFile(path);
    assert.ok(declaration, `${name}: missing style declaration ${path}.`);
    for (const imported of ts.preProcessFile(declaration.text).importedFiles) {
      if (!imported.fileName.startsWith('.')) {
        assertDeclaredImport(name, declared, imported.fileName, path);
        continue;
      }
      const dependency = resolve(imported.fileName, declaration.fileName);
      assert.ok(
        dependency,
        `${name}: missing published declaration dependency ${imported.fileName} from ${path}.`
      );
      assert.ok(
        inside(root, await realpath(dependency)),
        `${name}: local style declaration dependencies must stay inside the packed components package.`
      );
      pending.push(dependency);
    }
  }
}

function assertRootExportParity(name, program, fixture, options) {
  const checker = program.getTypeChecker();
  const exportsOf = (specifier) => {
    const resolved = ts.resolveModuleName(
      specifier,
      fixture,
      options,
      ts.sys
    ).resolvedModule;
    assert.ok(resolved, `${name}: unresolved ${specifier}.`);
    const source = program.getSourceFile(resolved.resolvedFileName);
    assert.ok(source, `${name}: ${specifier} is not in the program.`);
    return new Map(
      checker
        .getExportsOfModule(checker.getSymbolAtLocation(source))
        .map((symbol) => [
          symbol.name,
          symbol.flags & ts.SymbolFlags.Alias
            ? checker.getAliasedSymbol(symbol)
            : symbol,
        ])
    );
  };
  const root = exportsOf('@carbon/ai-chat');
  assert.ok(root.size > 0, `${name}: the root entry exports nothing.`);
  for (const specifier of [
    '@carbon/ai-chat/es/web-components/cds-aichat-container/index.js',
    '@carbon/ai-chat/es/web-components/cds-aichat/index.js',
    '@carbon/ai-chat/es/web-components/cds-aichat-custom-element/index.js',
  ]) {
    const host = specifier.split('/').at(-2);
    const exported = exportsOf(specifier);
    for (const [exportName, symbol] of root) {
      // Main resolved these paths to the root types, so each name must stay.
      // Compare identity only: inspecting a checker symbol walks the whole program.
      assert.ok(
        exported.get(exportName) === symbol,
        `${name}: ${host} must re-export the root ${exportName}.`
      );
    }
  }
}

async function compileTypes(consumer, name, module, moduleResolution) {
  const fixture = join(consumer, 'resolution.ts');
  const options = {
    module,
    moduleResolution,
    target: ts.ScriptTarget.ES2022,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    esModuleInterop: true,
  };
  const program = ts.createProgram([fixture], options);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  const formatted = ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => consumer,
    getCanonicalFileName: (path) => path,
    getNewLine: () => '\n',
  });
  await writeFile(join(consumer, `${name}.log`), formatted);
  assert.equal(
    diagnostics.length,
    0,
    `${name}: packed host type errors:\n${formatted}`
  );
  await assertTypePaths(consumer, name, program, fixture, options);
  await assertInlineStyleDeclarations(
    consumer,
    name,
    program,
    fixture,
    options
  );
  assertRootExportParity(name, program, fixture, options);
  console.log(
    `${name}: packed host constructors, config fields, negative types, root React exports, and inline Markdown styles passed.`
  );
}

const entryDeclarations = [
  'aiChatEntry',
  'serverEntry',
  'web-components/cds-aichat-container/index',
  'web-components/cds-aichat-container/cds-aichat-container',
  'web-components/cds-aichat/index',
  'web-components/cds-aichat/cds-aichat',
  'web-components/cds-aichat-custom-element/index',
  'web-components/cds-aichat-custom-element/cds-aichat-custom-element',
].map((entry) => `es/${entry}.d.ts`);

// Diagnostics in the chat's own declarations for a node16 host that checks
// library files, so a relative import that loses its file or names a stripped
// type fails here.
async function declarationDiagnostics(consumer, chatRoot, roots, name) {
  const options = {
    module: ts.ModuleKind.Node16,
    moduleResolution: ts.ModuleResolutionKind.Node16,
    target: ts.ScriptTarget.ES2022,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    strict: true,
    noEmit: true,
    skipLibCheck: false,
    types: [],
    esModuleInterop: true,
  };
  const program = ts.createProgram(roots, options);
  const diagnostics = ts
    .getPreEmitDiagnostics(program)
    .filter(({ file }) => !file || inside(chatRoot, file.fileName));
  const formatted = ts.formatDiagnostics(diagnostics, {
    getCurrentDirectory: () => consumer,
    getCanonicalFileName: (path) => path,
    getNewLine: () => '\n',
  });
  await writeFile(join(consumer, `declarations-${name}.log`), formatted);
  const checked = program
    .getSourceFiles()
    .filter(({ fileName }) => inside(chatRoot, fileName)).length;
  return { diagnostics, formatted, checked };
}

// Diagnostics allowed across every published declaration. Internal modules
// aren't public API, yet the es/* export reaches them, and some still name a
// stripped @internal type or member, a dayjs type, or a lodash type. The count
// may only fall: a change that removes holes lowers this number with it.
const INTERNAL_DECLARATION_DIAGNOSTICS_BASELINE = 18;

// Everything the public entries and the public type modules in es/types reach
// must type-check. Internal modules also publish declarations, which hosts
// may not import; their holes are logged and held at the baseline above.
async function assertPublishedDeclarations(consumer) {
  const chatRoot = await realpath(
    join(consumer, 'node_modules/@carbon/ai-chat')
  );
  const declarationsUnder = async (folder) =>
    (await readdir(join(chatRoot, folder), { recursive: true }))
      .filter((path) => path.endsWith('.d.ts'))
      .map((path) => join(chatRoot, folder, path));
  const publicRoots = [
    ...entryDeclarations.map((path) => join(chatRoot, path)),
    ...(await declarationsUnder('es/types')),
  ];
  const entries = await declarationDiagnostics(
    consumer,
    chatRoot,
    publicRoots,
    'public'
  );
  assert.equal(
    entries.diagnostics.length,
    0,
    `Declarations the entries and es/types reach must type-check under node16:\n${entries.formatted}`
  );
  const all = await declarationsUnder('es');
  const internal = await declarationDiagnostics(consumer, chatRoot, all, 'all');
  console.log(
    `node16: ${entries.checked} declarations the entries and es/types reach type-check with skipLibCheck off; ${internal.diagnostics.length} diagnostics across all ${all.length} (declarations-all.log).`
  );
  assert.ok(
    internal.diagnostics.length <= INTERNAL_DECLARATION_DIAGNOSTICS_BASELINE,
    `Published declarations gained diagnostics: ${internal.diagnostics.length}, baseline ${INTERNAL_DECLARATION_DIAGNOSTICS_BASELINE}. Fix the new ones:\n${internal.formatted}`
  );
  if (internal.diagnostics.length < INTERNAL_DECLARATION_DIAGNOSTICS_BASELINE) {
    console.log(
      `node16: lower INTERNAL_DECLARATION_DIAGNOSTICS_BASELINE to ${internal.diagnostics.length}.`
    );
  }
}

// 2.0.0 drops the dist/es alias: the module, its types, and the 1.x node10
// host keys all stop resolving.
async function assertDistEsRemoved(consumer, chat) {
  assert.equal(Object.hasOwn(chat.exports, './dist/es/*'), false);
  const specifiers = [
    '@carbon/ai-chat/dist/es/aiChatEntry.js',
    '@carbon/ai-chat/dist/es/web-components/cds-aichat/index.js',
  ];
  const failures = JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `process.stdout.write(JSON.stringify(${JSON.stringify(specifiers)}.map((specifier) => { try { return { specifier, resolved: import.meta.resolve(specifier) }; } catch (error) { return { specifier, code: error.code }; } })));`,
      ],
      { cwd: consumer, encoding: 'utf8' }
    )
  );
  assert.deepEqual(
    failures,
    specifiers.map((specifier) => ({
      specifier,
      code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
    }))
  );
  const containingFile = join(consumer, 'dist-es.ts');
  for (const [name, moduleResolution] of [
    ['node16', ts.ModuleResolutionKind.Node16],
    ['bundler', ts.ModuleResolutionKind.Bundler],
  ]) {
    const options = {
      module: name === 'node16' ? ts.ModuleKind.Node16 : ts.ModuleKind.ESNext,
      moduleResolution,
    };
    for (const specifier of specifiers) {
      const { resolvedModule } = ts.resolveModuleName(
        specifier,
        containingFile,
        options,
        ts.sys,
        undefined,
        undefined,
        ts.ModuleKind.ESNext
      );
      assert.equal(
        resolvedModule,
        undefined,
        `${name} must not resolve types for ${specifier}.`
      );
    }
  }
  for (const host of ['cds-aichat-container', 'cds-aichat-custom-element']) {
    const specifier = `@carbon/ai-chat/web-components/${host}`;
    const { resolvedModule } = ts.resolveModuleName(
      specifier,
      join(consumer, 'legacy.ts'),
      { moduleResolution: ts.ModuleResolutionKind.Node10 },
      ts.sys
    );
    assert.equal(
      resolvedModule,
      undefined,
      `node10 must not resolve types for ${specifier}.`
    );
  }
  console.log(
    'dist/es: runtime, node16, and bundler resolution fail; node10 host keys are gone.'
  );
}

export async function assertPackedResolution(consumer) {
  const chat = JSON.parse(
    await readFile(
      join(consumer, 'node_modules/@carbon/ai-chat/package.json'),
      'utf8'
    )
  );
  // node10 ignores the export map, so typesVersions keeps the subpaths that a
  // root es folder can't answer on its own. The 1.x host keys are gone.
  assert.deepEqual(Object.keys(chat.typesVersions['*']).sort(), [
    'es',
    'server',
  ]);
  const legacyTypes = {
    '@carbon/ai-chat/es': 'es/aiChatEntry.d.ts',
    '@carbon/ai-chat/server': 'es/serverEntry.d.ts',
  };
  for (const [specifier, types] of Object.entries(legacyTypes)) {
    const legacy = ts.resolveModuleName(
      specifier,
      join(consumer, 'legacy.ts'),
      { moduleResolution: ts.ModuleResolutionKind.Node10 },
      ts.sys
    ).resolvedModule;
    assert.ok(legacy, `node10 must resolve types for ${specifier}.`);
    assert.equal(
      await realpath(legacy.resolvedFileName),
      await realpath(join(consumer, 'node_modules/@carbon/ai-chat', types))
    );
  }
  await assertDistEsRemoved(consumer, chat);
  for (const host of [
    'cds-aichat-container',
    'cds-aichat',
    'cds-aichat-custom-element',
  ]) {
    for (const tree of ['es']) {
      const specifier = `@carbon/ai-chat/${tree}/web-components/${host}/index.js`;
      const url = execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '--eval',
          `process.stdout.write(import.meta.resolve(${JSON.stringify(specifier)}))`,
        ],
        { cwd: consumer, encoding: 'utf8' }
      );
      await readFile(new URL(url));
    }
  }
  await writeFile(join(consumer, 'resolution.ts'), source);
  await assertPublishedDeclarations(consumer);
  await compileTypes(
    consumer,
    'node16',
    ts.ModuleKind.Node16,
    ts.ModuleResolutionKind.Node16
  );
  await compileTypes(
    consumer,
    'bundler',
    ts.ModuleKind.ESNext,
    ts.ModuleResolutionKind.Bundler
  );
  const scss = `@use '@carbon/ai-chat-components/scss/utilities' as utilities;\n@use '@carbon/ai-chat/scss/chat-theme' as chat;\n.packed-host { --consumer-prefix: #{utilities.$prefix}; z-index: chat.$z-index; }`;
  const result = sass.compileString(scss, {
    url: pathToFileURL(join(consumer, 'resolution.scss')),
    loadPaths: [join(consumer, 'node_modules')],
    quietDeps: true,
  });
  assert.match(result.css, /--consumer-prefix: cds;/);
  await writeFile(join(consumer, 'resolution.css'), result.css);
  console.log('Styles: existing packed Sass exports compile.');
}
