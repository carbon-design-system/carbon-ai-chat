/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

const path = require('path');
const map = require('./2.0.0-type-renames.map.json');

const PACKAGE_SOURCE = /^@carbon\/ai-chat(\/|$)/;
const LINK_TARGET =
  /(\{@(?:link|linkcode|linkplain|inheritDoc)\s+)([A-Za-z_$][\w$]*)/g;
const REPO_FILES = map.repo.files.map(normalizeModulePath);
// The line endings recast splits on, so line numbers match the parser's.
const LINE_TERMINATOR = /\r\n|\r(?!\n)|\n|\u2028|\u2029/g;

/**
 * Renames the `@carbon/ai-chat` 1.x type names to their 2.0 names.
 *
 * Every name is read against the original map in one pass, so a name that
 * another row takes over is never renamed twice.
 */
function transformer(file, api, options = {}) {
  const j = api.jscodeshift.withParser(options.parser || parserFor(file.path));
  const renames = selectRenames(options);
  const repo = Boolean(options.repo);
  // recast expands leading tabs before it parses. A tab width of 1 keeps each
  // tab one column, so the parser's columns still match the original text.
  const root = j(file.source, { tabWidth: 1 });
  const filePath = file.path || '';
  const isOurSource = (source) =>
    typeof source === 'string' &&
    (PACKAGE_SOURCE.test(source) ||
      (repo && isRepoModule(resolveSpecifier(filePath, source))));

  const edits = [];
  const usedNames = new Set();
  const bindings = new Map();
  const namespaces = new Set();

  root.find(j.ImportDeclaration).forEach((importPath) => {
    if (!isOurSource(importPath.node.source.value)) {
      return;
    }
    for (const specifier of importPath.node.specifiers || []) {
      if (specifier.type === 'ImportNamespaceSpecifier') {
        namespaces.add(specifier.local.name);
        continue;
      }
      if (specifier.type !== 'ImportSpecifier') {
        continue;
      }
      const name = specifier.imported.name;
      usedNames.add(name);
      const to = renames.get(name);
      if (!to) {
        continue;
      }
      edits.push(renameEdit(specifier.imported, to));
      if (specifier.local.name === name) {
        edits.push(renameEdit(specifier.local, to));
        bindings.set(name, to);
      }
    }
  });

  root.find(j.ExportNamedDeclaration).forEach((exportPath) => {
    const { node } = exportPath;
    if (!node.source || !isOurSource(node.source.value)) {
      return;
    }
    for (const specifier of node.specifiers || []) {
      const local = specifier.local || specifier.exported;
      usedNames.add(local.name);
      renameExportSpecifier(specifier, local.name, renames, edits);
    }
  });

  root.find(j.TSImportType).forEach((typePath) => {
    const { argument, qualifier } = typePath.node;
    const source = argument && (argument.value ?? argument.literal?.value);
    if (!qualifier || !isOurSource(source)) {
      return;
    }
    const first = leftmostIdentifier(qualifier);
    usedNames.add(first.name);
    if (renames.has(first.name)) {
      edits.push(renameEdit(first, renames.get(first.name)));
    }
  });

  if (repo && isRepoModule(normalizeModulePath(filePath))) {
    for (const declaration of topLevelDeclarations(root.get().node.program)) {
      const name = declaration.id.name;
      if (renames.has(name)) {
        edits.push(renameEdit(declaration.id, renames.get(name)));
        bindings.set(name, renames.get(name));
      }
    }
  }

  if (bindings.size || namespaces.size) {
    root.find(j.Identifier).forEach((idPath) => {
      collectReference(idPath, bindings, namespaces, renames, usedNames, edits);
    });
  }

  if (!repo && !options.force) {
    const guard = guardNames(renames);
    const found = [...usedNames].filter((name) => guard.has(name));
    if (found.length) {
      report(
        api,
        `Skipped ${filePath || 'input'}: it already imports ${found.join(', ')} ` +
          'from @carbon/ai-chat, so it looks like 2.0 code. Run this codemod ' +
          'once, on 1.x code. Pass --force to rename it anyway.'
      );
      return null;
    }
  }

  if (repo) {
    collectCommentLinks(root, renames, edits);
  }
  return applyEdits(file.source, edits);
}

/**
 * Picks the parser by extension: the tsx parser rejects `<T>value` casts.
 */
function parserFor(filePath = '') {
  return /\.[cm]?ts$/.test(filePath) ? 'ts' : 'tsx';
}

/**
 * Returns the `from` → `to` map for a run. `only` limits it to the named 1.x
 * names.
 */
function selectRenames({ repo = false, only } = {}) {
  const rows = repo ? [...map.host, ...map.repo.rows] : map.host;
  const onlyNames = parseOnly(only);
  return new Map(
    rows
      .filter((row) => !onlyNames || onlyNames.has(row.from))
      .map((row) => [row.from, row.to])
  );
}

function parseOnly(only) {
  if (!only || (Array.isArray(only) && !only.length)) {
    return null;
  }
  const names = Array.isArray(only) ? only : String(only).split(',');
  return new Set(names.map((name) => name.trim()).filter(Boolean));
}

/**
 * The 2.0-only names among the targets being applied. A host file that
 * already imports one of them is 2.0 code.
 */
function guardNames(renames) {
  const targets = new Set(renames.values());
  return new Set(map.twoPointOhOnly.filter((name) => targets.has(name)));
}

/**
 * Renames whole words, once each. For code spans and snippets that name a type
 * without importing it. A word inside a module path, such as
 * `config/InputConfig` or `InputConfig.ts`, names a file, and files keep
 * their names, so it stays.
 */
function renameWords(text, renames) {
  if (!renames.size) {
    return text;
  }
  const pattern = new RegExp(
    `(?<!/)\\b(${[...renames.keys()].join('|')})\\b(?!/|\\.(?:d\\.)?[cm]?[jt]sx?\\b|\\.mdx?\\b)`,
    'g'
  );
  return text.replace(pattern, (name) => renames.get(name));
}

/**
 * Renames the first name of each `{@link}`, `{@linkcode}`, `{@linkplain}`, or
 * `{@inheritDoc}` target, leaving members and labels alone.
 */
function renameLinkTargets(text, renames) {
  return text.replace(LINK_TARGET, (match, tag, name) =>
    renames.has(name) ? tag + renames.get(name) : match
  );
}

function report(api, message) {
  if (typeof api.report === 'function') {
    api.report(message);
  } else {
    console.warn(message);
  }
}

function renameExportSpecifier(specifier, localName, renames, edits) {
  const to = renames.get(localName);
  if (!to) {
    return;
  }
  const { local, exported } = specifier;
  if (local) {
    edits.push(renameEdit(local, to));
  }
  if (exported && exported.name === localName) {
    edits.push(renameEdit(exported, to));
  }
}

function leftmostIdentifier(qualifier) {
  let node = qualifier;
  while (node.type === 'TSQualifiedName') {
    node = node.left;
  }
  return node;
}

function renameEdit(node, to) {
  const { line, column } = node.loc.start;
  return {
    start: { line, column },
    end: { line, column: column + node.name.length },
    replace: () => to,
  };
}

/**
 * Splices each edit into the original text, so nothing outside the renamed
 * names is reprinted. recast re-joins the lines with the platform's line
 * ending before it parses, so the parser's character offsets don't match the
 * original text. Its line and column positions do, once each line's leading
 * whitespace is measured as recast measures it: each edit maps back through
 * the original text's own line starts.
 */
function applyEdits(source, edits) {
  const lineStarts = [0];
  for (const match of source.matchAll(LINE_TERMINATOR)) {
    lineStarts.push(match.index + match[0].length);
  }
  const toOriginal = ({ line, column }) => {
    const start = lineStarts[line - 1];
    const lead = /^\s*/.exec(source.slice(start, lineStarts[line]))[0];
    const indent = indentWidth(lead);
    return column < indent
      ? start + column
      : start + lead.length + column - indent;
  };
  const byStart = new Map(
    edits.map((edit) => [
      toOriginal(edit.start),
      { ...edit, start: toOriginal(edit.start), end: toOriginal(edit.end) },
    ])
  );
  let output = source;
  for (const edit of [...byStart.values()].sort((a, b) => b.start - a.start)) {
    output =
      output.slice(0, edit.start) +
      edit.replace(source.slice(edit.start, edit.end)) +
      output.slice(edit.end);
  }
  return output;
}

/**
 * The columns recast gives a line's leading whitespace, at a tab width of 1:
 * a byte order mark, `\v`, `\f`, and `\r` take none, and every other space
 * takes one.
 */
function indentWidth(lead) {
  let width = 0;
  for (const char of lead) {
    if (!['\v', '\f', '\r', '\uFEFF'].includes(char)) {
      width += 1;
    }
  }
  return width;
}

/**
 * Records a rename for an identifier bound to one of our imports or
 * declarations, or for a member read through one of our namespace imports.
 */
function collectReference(
  idPath,
  bindings,
  namespaces,
  renames,
  usedNames,
  edits
) {
  const { node } = idPath;
  const parent = idPath.parent && idPath.parent.node;
  if (namespaces.has(node.name) && parent && !isShadowed(idPath, node.name)) {
    const member = namespaceMember(parent, node);
    if (member) {
      usedNames.add(member.name);
      if (renames.has(member.name)) {
        edits.push(renameEdit(member, renames.get(member.name)));
      }
    }
  }
  const to = bindings.get(node.name);
  if (!to || !isReference(idPath) || isShadowed(idPath, node.name)) {
    return;
  }
  edits.push(renameEdit(node, to));
  if (parent.type === 'ExportSpecifier' && parent.exported.name === node.name) {
    edits.push(renameEdit(parent.exported, to));
  }
  if (isShorthandValue(idPath)) {
    edits.push({
      ...renameEdit(node, to),
      replace: () => `${node.name}: ${to}`,
    });
  }
}

function namespaceMember(parent, node) {
  if (parent.type === 'TSQualifiedName' && parent.left === node) {
    return parent.right;
  }
  const isMember =
    parent.type === 'MemberExpression' ||
    parent.type === 'OptionalMemberExpression';
  if (isMember && parent.object === node && !parent.computed) {
    return parent.property;
  }
  return null;
}

const NON_REFERENCE_KEYS = {
  MemberExpression: ['property'],
  OptionalMemberExpression: ['property'],
  TSQualifiedName: ['right'],
  TSEnumMember: ['id'],
  LabeledStatement: ['label'],
  BreakStatement: ['label'],
  ContinueStatement: ['label'],
  ImportSpecifier: ['imported', 'local'],
  ImportDefaultSpecifier: ['local'],
  ImportNamespaceSpecifier: ['local'],
  ExportSpecifier: ['exported'],
  VariableDeclarator: ['id'],
  FunctionDeclaration: ['id'],
  FunctionExpression: ['id'],
  ClassDeclaration: ['id'],
  ClassExpression: ['id'],
  TSInterfaceDeclaration: ['id'],
  TSTypeAliasDeclaration: ['id'],
  TSEnumDeclaration: ['id'],
  TSModuleDeclaration: ['id'],
  TSDeclareFunction: ['id'],
  CatchClause: ['param'],
  TSTypeParameter: ['name'],
};

const KEYED = new Set([
  'Property',
  'ObjectProperty',
  'ObjectMethod',
  'ClassProperty',
  'ClassMethod',
  'ClassPrivateProperty',
  'ClassAccessorProperty',
  'MethodDefinition',
  'PropertyDefinition',
  'TSPropertySignature',
  'TSMethodSignature',
  'TSDeclareMethod',
  'TSAbstractMethodDefinition',
]);

/**
 * Whether an identifier reads a binding, as opposed to naming a property, a
 * key, a label, or a new declaration.
 */
function isReference(idPath) {
  const parent = idPath.parent.node;
  const key = idPath.name;
  // `lookup[ErrorType]` reads the binding; only `lookup.ErrorType` names a property.
  const isComputedProperty = key === 'property' && parent.computed;
  if (
    !isComputedProperty &&
    (NON_REFERENCE_KEYS[parent.type] || []).includes(key)
  ) {
    return false;
  }
  if (KEYED.has(parent.type) && key === 'key' && !parent.computed) {
    return false;
  }
  if (idPath.parentPath && idPath.parentPath.name === 'params') {
    return false;
  }
  if (parent.type === 'ExportSpecifier' && idPath.parent.parent.node.source) {
    return false;
  }
  const grandparent = idPath.parent.parent && idPath.parent.parent.node;
  return !(
    parent.type === 'ObjectProperty' &&
    grandparent &&
    grandparent.type === 'ObjectPattern'
  );
}

function isShorthandValue(idPath) {
  const parent = idPath.parent.node;
  return (
    (parent.type === 'ObjectProperty' || parent.type === 'Property') &&
    parent.shorthand &&
    idPath.name === 'value'
  );
}

/**
 * Whether a declaration between the identifier and the program scope reuses
 * its name, so the identifier refers to that declaration and not to ours.
 */
function isShadowed(idPath, name) {
  for (let scope = idPath.parent; scope; scope = scope.parent) {
    const node = scope.node;
    if (node.type === 'Program') {
      return false;
    }
    if (declaresName(node, name)) {
      return true;
    }
  }
  return false;
}

function declaresName(node, name) {
  if (declaresTypeParameter(node, name)) {
    return true;
  }
  if (
    Array.isArray(node.params) &&
    node.params.some((p) => patternNames(p).includes(name))
  ) {
    return true;
  }
  if (node.type === 'FunctionExpression' && node.id && node.id.name === name) {
    return true;
  }
  if (node.type === 'CatchClause' && patternNames(node.param).includes(name)) {
    return true;
  }
  const loopDeclaration =
    (node.type === 'ForStatement' && node.init) ||
    ((node.type === 'ForInStatement' || node.type === 'ForOfStatement') &&
      node.left);
  if (loopDeclaration && declaredNames(loopDeclaration).includes(name)) {
    return true;
  }
  const body = blockBody(node);
  return Boolean(
    body && body.some((statement) => declaredNames(statement).includes(name))
  );
}

function declaresTypeParameter(node, name) {
  const parameters = node.typeParameters && node.typeParameters.params;
  if (parameters && parameters.some((p) => typeParameterName(p) === name)) {
    return true;
  }
  return Boolean(
    node.type === 'TSMappedType' &&
    node.typeParameter &&
    typeParameterName(node.typeParameter) === name
  );
}

function typeParameterName(parameter) {
  return typeof parameter.name === 'string'
    ? parameter.name
    : parameter.name?.name;
}

function patternNames(pattern) {
  if (!pattern) {
    return [];
  }
  switch (pattern.type) {
    case 'Identifier':
      return [pattern.name];
    case 'AssignmentPattern':
      return patternNames(pattern.left);
    case 'RestElement':
      return patternNames(pattern.argument);
    case 'TSParameterProperty':
      return patternNames(pattern.parameter);
    case 'ArrayPattern':
      return pattern.elements.flatMap(patternNames);
    case 'ObjectPattern':
      return pattern.properties.flatMap((property) =>
        patternNames(
          property.type === 'RestElement' ? property : property.value
        )
      );
    default:
      return [];
  }
}

function blockBody(node) {
  if (
    node.type === 'BlockStatement' ||
    node.type === 'StaticBlock' ||
    node.type === 'TSModuleBlock'
  ) {
    return node.body;
  }
  if (node.type === 'SwitchCase') {
    return node.consequent;
  }
  return null;
}

function declaredNames(statement) {
  const node =
    statement.type === 'ExportNamedDeclaration' && statement.declaration
      ? statement.declaration
      : statement;
  if (node.type === 'VariableDeclaration') {
    return node.declarations.flatMap((d) => patternNames(d.id));
  }
  return node.id && node.id.type === 'Identifier' && isDeclaration(node)
    ? [node.id.name]
    : [];
}

function isDeclaration(node) {
  return [
    'FunctionDeclaration',
    'ClassDeclaration',
    'TSInterfaceDeclaration',
    'TSTypeAliasDeclaration',
    'TSEnumDeclaration',
    'TSDeclareFunction',
  ].includes(node.type);
}

function topLevelDeclarations(program) {
  return program.body
    .map((statement) =>
      (statement.type === 'ExportNamedDeclaration' ||
        statement.type === 'ExportDefaultDeclaration') &&
      statement.declaration
        ? statement.declaration
        : statement
    )
    .filter(
      (node) => node.id && node.id.type === 'Identifier' && isDeclaration(node)
    );
}

function collectCommentLinks(root, renames, edits) {
  const seen = new Set();
  visitComments(root.get().node, (comment) => {
    if (
      seen.has(comment) ||
      renameLinkTargets(comment.value, renames) === comment.value
    ) {
      return;
    }
    seen.add(comment);
    edits.push({
      start: comment.loc.start,
      end: comment.loc.end,
      replace: (text) => renameLinkTargets(text, renames),
    });
  });
}

function visitComments(node, visit) {
  if (!node || typeof node !== 'object') {
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => visitComments(child, visit));
    return;
  }
  if (Array.isArray(node.comments)) {
    node.comments.forEach(visit);
  }
  for (const key of Object.keys(node)) {
    if (
      key !== 'comments' &&
      key !== 'loc' &&
      key !== 'tokens' &&
      key !== 'original'
    ) {
      visitComments(node[key], visit);
    }
  }
}

/**
 * Resolves a relative module specifier against the importing file, without
 * touching the file system. Package specifiers resolve to null.
 */
function resolveSpecifier(fromFile, specifier) {
  if (!fromFile || !specifier.startsWith('.')) {
    return null;
  }
  const resolved = path.posix.join(
    path.posix.dirname(toPosix(fromFile)),
    toPosix(specifier)
  );
  return normalizeModulePath(resolved);
}

function normalizeModulePath(modulePath) {
  return toPosix(modulePath)
    .replace(/\.(d\.ts|[cm]?[jt]sx?)$/, '')
    .replace(/\/index$/, '');
}

function toPosix(value) {
  return value.replace(/\\/g, '/');
}

function isRepoModule(modulePath) {
  return Boolean(
    modulePath &&
    REPO_FILES.some(
      (file) => modulePath === file || modulePath.endsWith(`/${file}`)
    )
  );
}

module.exports = transformer;
module.exports.selectRenames = selectRenames;
module.exports.renameWords = renameWords;
module.exports.renameLinkTargets = renameLinkTargets;
