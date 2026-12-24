/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { warn1xHistory, warnMissingMessageID } from '../history1xWarnings';

const dateMessage = { output: { generic: [{ response_type: 'date' }] } };

const warnings = () =>
  vi.mocked(console.warn).mock.calls.map(([text]) => String(text));

/** A message list that records every read made on it. */
function recordingList() {
  const reads: PropertyKey[] = [];
  const list = new Proxy([dateMessage], {
    get(target, key, receiver) {
      reads.push(key);
      return Reflect.get(target, key, receiver);
    },
  });
  return { list, reads };
}

describe('history1xWarnings', () => {
  beforeEach(() => {
    vi.mocked(console.warn).mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('warns once per owner per key in a development build', () => {
    const chat = {};
    warn1xHistory(chat, true, [dateMessage]);
    warn1xHistory(chat, true, [dateMessage]);
    warnMissingMessageID(chat);
    warnMissingMessageID(chat);
    expect(warnings()).toHaveLength(3);
    expect(warnings()[0]).toContain('migrateHistoryFrom1x');
    expect(warnings()[0]).toContain('3.0');
    expect(warnings()[1]).toContain('"date"');
    expect(warnings()[2]).toContain('3.0 requires');

    warn1xHistory({}, true);
    expect(warnings()).toHaveLength(4);
  });

  it('prints nothing for a write that converted nothing and has no lossy shape', () => {
    warn1xHistory({}, false, [{ output: { generic: [] } }]);
    expect(warnings()).toEqual([]);
  });

  it('prints nothing and skips the walk in a production build', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { list, reads } = recordingList();
    warn1xHistory({}, true, list);
    warnMissingMessageID({});
    expect(reads).toEqual([]);
    expect(warnings()).toEqual([]);
  });

  it('counts a page with no process as production', () => {
    const saved = globalThis.process;
    const { list, reads } = recordingList();
    try {
      // A page with no bundler has no process.
      delete globalThis.process;
      warn1xHistory({}, true, list);
      warnMissingMessageID({});
    } finally {
      globalThis.process = saved;
    }
    expect(reads).toEqual([]);
    expect(warnings()).toEqual([]);
  });
});
