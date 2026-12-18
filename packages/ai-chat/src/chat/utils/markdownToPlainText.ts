/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { markdownToMarkdownItTokens } from '@carbon/ai-chat-components/es/components/aichat-markdown/markdown-token-tree.js';

type Tokens = ReturnType<typeof markdownToMarkdownItTokens>;

const TEXT_TOKENS = new Set(['text', 'code_inline', 'code_block', 'fence']);

/**
 * Returns the text a reader sees once the markdown renders, for use as an
 * accessible name. Emphasis marks, HTML tags, and link targets are dropped.
 * Image alt text is kept. When `removeHTML` is set, HTML stays as the literal
 * text the renderer shows.
 */
function markdownToPlainText(markdown: string, removeHTML = false): string {
  if (!markdown) {
    return '';
  }
  const parts: string[] = [];
  const collect = (tokens: Tokens) => {
    tokens.forEach((token) => {
      if (token.children) {
        collect(token.children);
      } else if (TEXT_TOKENS.has(token.type)) {
        parts.push(token.content);
      } else if (token.type === 'html_block') {
        parts.push(' ', token.content.replace(/<[^>]*>/g, ' '), ' ');
      } else if (
        token.type === 'softbreak' ||
        token.type === 'hardbreak' ||
        (token.block && token.nesting !== 0)
      ) {
        parts.push(' ');
      }
    });
  };
  collect(markdownToMarkdownItTokens(markdown, !removeHTML));
  return parts.join('').replace(/\s+/g, ' ').trim();
}

export { markdownToPlainText };
