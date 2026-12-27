/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folders = [];
let passed = false;

function removeFolders() {
  let removed = 0;
  for (const folder of folders) {
    try {
      rmSync(folder, { recursive: true, force: true });
      removed += 1;
    } catch (error) {
      console.warn(`Could not remove ${folder}: ${error.message}`);
    }
  }
  console.log(`Removed ${removed} temporary folder(s) after the check passed.`);
}

function settleFolders(code) {
  if (passed && code === 0 && !process.env.CAIC_KEEP_CONSUMERS) {
    removeFolders();
  } else {
    console.log(`Kept temporary folders: ${folders.join(', ')}`);
  }
}

/** Create a temporary folder that is deleted at exit if the check passes. */
export function createConsumerFolder(prefix) {
  if (folders.length === 0) {
    process.once('exit', settleFolders);
  }
  const folder = mkdtempSync(join(tmpdir(), prefix));
  folders.push(folder);
  return folder;
}

/**
 * Call this as a check's last statement. A process.exit() inside a dependency
 * can end a run early with code 0, so the code alone can't prove a pass.
 */
export function markCheckPassed() {
  passed = true;
}
