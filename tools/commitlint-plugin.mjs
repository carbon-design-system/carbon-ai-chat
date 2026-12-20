/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Local commitlint rules for references/conventions.md: the person running a
// session is the sole author, and commit bodies name commits by subject.

const TOOL =
  '(?:claude|copilot|github copilot|codex|ibm bob|bob|cursor|gemini|chatgpt|gpt)';
const PRODUCT =
  '(?:opus|sonnet|haiku|fable|code|agent|ai|assistant|cli|swe|\\d[\\w.-]*|-\\d[\\w.-]*)';
const TOOL_NAME = new RegExp(
  `^(?:${TOOL}|${TOOL}[\\s-]+${PRODUCT}(?:[\\s-]+${PRODUCT})*)(?:\\[bot\\])?$`,
  'i'
);
const TOOL_DOMAIN =
  /@(?:[\w-]+\.)*(?:anthropic\.com|openai\.com|cursor\.(?:com|sh))$/i;
const TOOL_NOREPLY = new RegExp(
  `^\\d*\\+?${TOOL.replace(/ /g, '-')}(?:\\[bot\\])?@users\\.noreply\\.github\\.com$`,
  'i'
);
const GENERATED = new RegExp(
  `^\\W*generated (?:with|by)\\s*\\[?\\s*${TOOL}\\b`,
  'im'
);
const HASH = /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/i;

export function agentCoAuthor(raw = '') {
  for (const line of String(raw).split('\n')) {
    const match = /^co-authored-by:\s*(.*?)\s*<([^>]*)>\s*$/i.exec(line.trim());
    if (!match) {
      continue;
    }
    const [, name, email] = match;
    if (
      TOOL_NAME.test(name) ||
      TOOL_DOMAIN.test(email) ||
      TOOL_NOREPLY.test(email)
    ) {
      return line.trim();
    }
  }
  return null;
}

export function generatedWith(raw = '') {
  const match = GENERATED.exec(String(raw));
  return match ? match[0].trim() : null;
}

export function bodyHash(body = '') {
  const prose = String(body ?? '')
    .replace(/\bhttps?:\/\/\S+/g, '')
    .replace(/This reverts commit [0-9a-f]+\.?/gi, '');
  const match = HASH.exec(prose);
  return match ? match[0] : null;
}

export default {
  rules: {
    'no-agent-co-author': ({ raw }) => {
      const line = agentCoAuthor(raw);
      return [
        !line,
        `"${line}": an agent never lists itself as co-author (references/conventions.md#commits)`,
      ];
    },
    'no-generated-with': ({ raw }) => {
      const line = generatedWith(raw);
      return [
        !line,
        `"${line}": drop the agent attribution footer (references/conventions.md#commits)`,
      ];
    },
    'no-commit-hash-in-body': ({ body }) => {
      const hash = bodyHash(body);
      return [
        !hash,
        `"${hash}": name commits by subject; a rebase renumbers hashes (references/copy/commit-bodies.md)`,
      ];
    },
  },
};
