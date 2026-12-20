#!/usr/bin/env node
/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// PreToolUse hook for IBM Bob and Codex: refuses the commands and file edits
// tools/agent-denylist.json lists. Reads the hook payload on stdin; exits 2
// with the reason on stderr to block, 0 otherwise. Fails open on bad input or
// an internal error, because CI is the check and a broken hook mustn't stop work.
//
//   node tools/agent-guard.mjs bob|codex < payload.json

import { readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BOB_WRITE_TOOLS = new Set([
  'write_file',
  'write_to_file',
  'apply_diff',
  'insert_content',
  'search_and_replace',
]);
const WRAPPERS = new Set([
  'command',
  'builtin',
  'time',
  'nice',
  'nohup',
  'exec',
]);
const SHELLS = new Set(['bash', 'sh', 'zsh']);

export function loadList(root = ROOT) {
  return JSON.parse(
    readFileSync(resolve(root, 'tools/agent-denylist.json'), 'utf8')
  );
}

// Split on && || ; | & and newlines outside quotes.
export function segments(command) {
  const parts = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const char = command[i];
    if (quote) {
      if (char === quote) {
        quote = null;
      }
      current += char;
    } else if (char === "'" || char === '"') {
      quote = char;
      current += char;
    } else if (';|&\n'.includes(char)) {
      if (command[i + 1] === char && char !== '\n' && char !== ';') {
        i++;
      }
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

export function tokenize(segment) {
  const tokens = [];
  let current = '';
  let started = false;
  let quote = null;
  for (let i = 0; i < segment.length; i++) {
    const char = segment[i];
    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
    } else if (char === "'" || char === '"') {
      quote = char;
      started = true;
    } else if (/\s/.test(char)) {
      if (started) {
        tokens.push(current);
      }
      current = '';
      started = false;
    } else {
      current += char;
      started = true;
    }
  }
  if (started) {
    tokens.push(current);
  }
  return tokens;
}

function stripPrefix(tokens) {
  let rest = tokens;
  while (rest.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(rest[0])) {
    rest = rest.slice(1);
  }
  while (rest.length && WRAPPERS.has(rest[0])) {
    rest = rest.slice(1);
  }
  if (rest.length) {
    rest = [basename(rest[0]), ...rest.slice(1)];
  }
  return rest;
}

export function checkCommand(command, list) {
  for (const segment of segments(command)) {
    const tokens = stripPrefix(tokenize(segment));
    if (SHELLS.has(tokens[0]) && /^-l?c$/.test(tokens[1] ?? '') && tokens[2]) {
      const inner = checkCommand(tokens[2], list);
      if (inner) {
        return inner;
      }
      continue;
    }
    for (const entry of list.commands) {
      if (entry.argv.every((word, i) => tokens[i] === word)) {
        return entry.reason;
      }
    }
    const text = tokens.join(' ');
    for (const entry of list.patterns) {
      if (new RegExp(entry.regex).test(text)) {
        return entry.reason;
      }
    }
  }
  return null;
}

// A glob matcher that, unlike path.matchesGlob, also matches path segments
// starting with a dot (node_modules/.bin, dist/.cache). Supports **, * and ?.
export function globToRegExp(glob) {
  let source = '';
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i];
    if (glob.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 2;
    } else if (glob.startsWith('/**', i) && i + 3 === glob.length) {
      source += '(?:/.*)?';
      i += 2;
    } else if (glob.startsWith('**', i)) {
      source += '.*';
      i += 1;
    } else if (char === '*') {
      source += '[^/]*';
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`);
}

export function checkPath(file, { cwd, root }, list) {
  if (typeof file !== 'string' || !file) {
    return null;
  }
  const absolute = isAbsolute(file) ? file : resolve(cwd || root, file);
  const rel = relative(root, absolute).split('\\').join('/');
  if (!rel || rel.startsWith('../') || isAbsolute(rel)) {
    return null;
  }
  for (const entry of list.paths) {
    if (globToRegExp(entry.glob).test(rel)) {
      return `${rel}: ${entry.reason}`;
    }
  }
  return null;
}

export function patchFiles(patch) {
  const files = [];
  for (const line of String(patch).split('\n')) {
    const match =
      /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/.exec(
        line.trim()
      );
    if (match) {
      files.push(match[1].trim());
    }
  }
  return files;
}

function commandText(command) {
  if (Array.isArray(command)) {
    return command
      .map((word) => (/\s/.test(word) ? JSON.stringify(word) : word))
      .join(' ');
  }
  return typeof command === 'string' ? command : '';
}

export function evaluate(
  payload,
  tool,
  { root = ROOT, list = loadList(root) } = {}
) {
  const name = payload?.tool_name;
  const input = payload?.tool_input ?? {};
  const where = { cwd: payload?.cwd, root };
  if (
    (tool === 'bob' && name === 'execute_command') ||
    (tool === 'codex' && name === 'Bash')
  ) {
    return checkCommand(commandText(input.command), list);
  }
  if (tool === 'bob' && BOB_WRITE_TOOLS.has(name)) {
    return checkPath(
      input.path ?? input.file_path ?? input.target_file,
      where,
      list
    );
  }
  if (tool === 'codex' && name === 'apply_patch') {
    for (const file of patchFiles(input.command ?? input.patch ?? '')) {
      const reason = checkPath(file, where, list);
      if (reason) {
        return reason;
      }
    }
  }
  return null;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const payload = JSON.parse(readFileSync(0, 'utf8'));
    const reason = evaluate(payload, process.argv[2]);
    if (reason) {
      process.stderr.write(`Blocked by tools/agent-denylist.json: ${reason}\n`);
      process.exit(2);
    }
  } catch {
    // Fail open: CI is the check.
  }
  process.exit(0);
}
