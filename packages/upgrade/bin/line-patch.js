/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

'use strict';

/**
 * Formats what a dry run would change in one file, as a unified diff with one
 * hunk per changed line. A rename keeps every line where it was, so comparing
 * line by line shows each change. When the line count changes, the patch names
 * the file and says to review it after `--write`.
 *
 * @param {string} shown The file's path as printed, relative to where the command ran.
 * @param {string} source The file's text before the migration.
 * @param {string} output The file's text after the migration.
 * @returns {string} The patch, ending in a newline.
 */
function linePatch(shown, source, output) {
  const before = source.split('\n');
  const after = output.split('\n');
  const lines = [`--- a/${shown}`, `+++ b/${shown}`];
  if (before.length !== after.length) {
    lines.push(
      '@@ the line count changes; run with --write and review the file with git diff @@'
    );
  } else {
    before.forEach((line, index) => {
      if (line !== after[index]) {
        const at = index + 1;
        lines.push(`@@ -${at} +${at} @@`, `-${line}`, `+${after[index]}`);
      }
    });
  }
  return `${lines.join('\n')}\n`;
}

module.exports = { linePatch };
