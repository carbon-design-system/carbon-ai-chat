/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Development-build warnings for messages a host wrote in a 1.x shape, or with no ID.
 * Each prints once per chat. A production build prints nothing and skips the walk.
 */

import {
  find1xLossyShapes,
  migrateMessageFrom1x,
  type Lossy1xShape,
} from '../schema/migrateHistoryFrom1x';
import { consoleWarn } from './miscUtils';

/**
 * Whether the host's bundler built the page for development. With no bundler there's no
 * `process`, so the read throws and the page counts as production. A private copy of the
 * shared gate, until `miscUtils` has one.
 */
function isDevelopmentBuild(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/** The keys each chat has printed. */
const printed = new WeakMap<object, Set<string>>();

function warnOnce(owner: object, key: string, message: string) {
  let keys = printed.get(owner);
  if (!keys) {
    keys = new Set();
    printed.set(owner, keys);
  }
  if (!keys.has(key)) {
    keys.add(key);
    consoleWarn(message);
  }
}

const SEE_GUIDE =
  'See "Load history saved by a 1.x chat" in the migration guide.';

const CONVERTED =
  'The chat converted messages saved in a 1.x shape: a message with no id, or a system item ' +
  'with variant "agent" or "date". It stops converting them in 3.0, so set an id on every ' +
  `message, or run migrateHistoryFrom1x on your stored history. ${SEE_GUIDE}`;

const LOSSY: Record<Lossy1xShape, string> = {
  date: `A 1.x "date" item went to your renderUserDefinedResponse, because 2.0 has no date item. ${SEE_GUIDE}`,
  'nested-date': `The chat dropped a 1.x "date" item inside another item, because 2.0 has no date item. ${SEE_GUIDE}`,
  pause: `The chat skipped a 1.x "pause" item. ${SEE_GUIDE}`,
  'chain-of-thought': `The chat kept a 1.x message_options.chain_of_thought on its message but doesn't show it. ${SEE_GUIDE}`,
  'panel-ai-enabled': `The chat ignored a 1.x ai_enabled setting on a button's panel. ${SEE_GUIDE}`,
};

const MISSING_ID =
  'The chat gave a message with no id a random one. Set an id on every message you add; 3.0 requires one.';

/**
 * Warns that the chat converted a 1.x shape, and names each lossy 1.x shape in
 * `messages`. Pass no messages to skip the walk. A live write leaves out the pause warning:
 * only loading history skips a pause.
 *
 * @param owner The chat, which each warning prints once for.
 * @param converted Whether the chat's own conversion changed anything.
 * @param messages The messages to check for lossy shapes.
 * @param options.live Whether a host wrote the messages live, not from history.
 */
function warn1xHistory(
  owner: object,
  converted: boolean,
  messages?: readonly unknown[],
  { live = false }: { live?: boolean } = {}
) {
  if (!isDevelopmentBuild()) {
    return;
  }
  if (converted) {
    warnOnce(owner, 'history-1x:converted', CONVERTED);
  }
  if (messages) {
    find1xLossyShapes(messages).forEach((kind) => {
      if (!(live && kind === 'pause')) {
        warnOnce(owner, `history-1x:lossy:${kind}`, LOSSY[kind]);
      }
    });
  }
}

/**
 * Warns that a host wrote a message with no ID, which 3.0 requires.
 *
 * @param owner The chat, which the warning prints once for.
 */
function warnMissingMessageID(owner: object) {
  if (isDevelopmentBuild()) {
    warnOnce(owner, 'message:missing-id', MISSING_ID);
  }
}

/**
 * Converts a message a host added live from its 1.x shape, and warns about what the chat
 * converted or can't keep. With `checkID`, it also warns when the message has no ID. The
 * host's message stays as it was passed.
 *
 * @param owner The chat, which each warning prints once for.
 * @param message The message the host passed.
 * @returns The converted message, or `message` when nothing changed.
 */
function adoptHostMessage<T extends { id?: string }>(
  owner: object,
  message: T,
  { checkID = true }: { checkID?: boolean } = {}
): T {
  const migrated = migrateMessageFrom1x(message);
  warn1xHistory(owner, migrated !== message, [message], { live: true });
  if (checkID && !message.id) {
    warnMissingMessageID(owner);
  }
  return migrated;
}

export { adoptHostMessage, warn1xHistory, warnMissingMessageID };
