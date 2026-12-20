/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { MockInstance } from 'vitest';
import { watchPayloadEdits } from '../messageEventOwnership.js';
import type { ServiceManager } from '../../services/ServiceManager.js';
import { BusEventType } from '../../../types/events/eventBusTypes.js';

/** The edit warnings logged so far. */
function editWarnings(warn: MockInstance<typeof console.warn>) {
  return warn.mock.calls
    .map(([text]) => String(text))
    .filter((text) => text.includes('handler edited its event data'));
}

describe('payload edit warnings', () => {
  let warn: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads the payload only when a host handler listens for its type', () => {
    const reads = vi.fn();
    const payload = new Proxy(
      { message: { title: 'Plan' } },
      {
        get(target, key, receiver) {
          reads(key);
          return Reflect.get(target, key, receiver);
        },
        ownKeys(target) {
          reads('ownKeys');
          return Reflect.ownKeys(target);
        },
      }
    );
    const manager = (listening: boolean) =>
      ({
        eventBus: { hasHostListeners: () => listening },
      }) as unknown as ServiceManager;

    watchPayloadEdits(
      manager(false),
      BusEventType.WORKSPACE_PRE_OPEN,
      payload
    )();
    expect(reads).not.toHaveBeenCalled();

    watchPayloadEdits(
      manager(true),
      BusEventType.WORKSPACE_PRE_OPEN,
      payload
    )();
    expect(reads).toHaveBeenCalled();
    expect(editWarnings(warn)).toEqual([]);
  });
});
