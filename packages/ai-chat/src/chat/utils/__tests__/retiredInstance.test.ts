/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { MockInstance } from 'vitest';

import {
  guardRetiredInstance,
  RETIRED_INSTANCE_TABLE,
  type AnyRetiredRule,
  type RetiredTable,
} from '../retiredInstance';
import type { ChatInstance } from '../../../types/instance/ChatInstance';

type Fake = Record<string, unknown>;

/** One member of the table, found by walking it. */
interface Row {
  /** The path a host writes, such as `messaging.send`. */
  name: string;
  /** The keys from the instance down to the member. */
  keys: string[];
  rule: AnyRetiredRule;
}

function isTable(rule: AnyRetiredRule): rule is RetiredTable<object> {
  return typeof rule === 'object' && !('log' in rule) && !('returns' in rule);
}

function rowsOf(table: RetiredTable<object>, keys: string[] = []): Row[] {
  return Object.entries(table as Record<string, AnyRetiredRule>).flatMap(
    ([key, rule]) => {
      const path = [...keys, key];
      return isTable(rule)
        ? rowsOf(rule, path)
        : [{ name: path.join('.'), keys: path, rule }];
    }
  );
}

const ROWS = rowsOf(RETIRED_INSTANCE_TABLE as RetiredTable<object>);

/** A panel whose members say they ran. */
function fakePanel() {
  return {
    hostElement: document.createElement('div'),
    open: vi.fn(async () => 'opened'),
    close: vi.fn(async () => 'closed'),
  };
}

/**
 * An instance with a mock for every function member in the table and a
 * marker object for every other exempt member.
 */
function fakeInstance() {
  const panel = fakePanel();
  const root: Fake = {};
  for (const { keys, name, rule } of ROWS) {
    let owner = root;
    for (const key of keys.slice(0, -1)) {
      owner[key] ??= {};
      owner = owner[key] as Fake;
    }
    const last = keys[keys.length - 1];
    const isProperty =
      rule === 'exempt' &&
      ['serviceManager', 'writeableElements'].includes(name);
    owner[last] = isProperty
      ? { marker: name }
      : vi.fn((..._args: unknown[]) =>
          typeof rule === 'object' && 'returns' in rule ? panel : `ran ${name}`
        );
  }
  return { raw: root, panel };
}

function memberOf(owner: unknown, keys: string[]) {
  return keys.reduce((value, key) => (value as Fake)[key], owner);
}

function call(owner: unknown, keys: string[]) {
  const parent = memberOf(owner, keys.slice(0, -1)) as Fake;
  return (parent[keys[keys.length - 1]] as (...args: unknown[]) => unknown)();
}

let logged: MockInstance;
beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  // Test setup may already have replaced console.error with a mock.
  logged.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** The console errors so far that name `member`. */
const logsNaming = (member: string) =>
  logged.mock.calls.filter((args) =>
    args.join(' ').includes(`so ${member} did nothing`)
  );

describe('an instance whose chat is running', () => {
  it.each(ROWS.map((row): [string, Row] => [row.name, row]))(
    '%s works as before',
    async (_name, { keys, name, rule }) => {
      const { raw, panel } = fakeInstance();
      const guarded = guardRetiredInstance(
        raw as unknown as ChatInstance,
        () => false
      );
      const member = memberOf(raw, keys);
      if (typeof member !== 'function') {
        expect(memberOf(guarded, keys)).toBe(member);
        return;
      }
      const result = call(guarded, keys);
      expect(member).toHaveBeenCalledTimes(1);
      if (typeof rule === 'object' && 'returns' in rule) {
        await (result as typeof panel).open();
        expect(panel.open).toHaveBeenCalledTimes(1);
        expect((result as typeof panel).hostElement).toBe(panel.hostElement);
        expect(call(guarded, keys)).toBe(result);
      } else {
        expect(result).toBe(`ran ${name}`);
      }
      expect(logged).not.toHaveBeenCalled();
    }
  );
});

describe('an instance whose chat shut down', () => {
  const byRule = (wanted: (rule: AnyRetiredRule) => boolean) =>
    ROWS.filter(({ rule }) => wanted(rule)).map((row): [string, Row] => [
      row.name,
      row,
    ]);

  it.each(byRule((rule) => rule === 'reject'))(
    '%s rejects, naming itself, every time',
    async (_name, { keys, name }) => {
      const { raw } = fakeInstance();
      const guarded = guardRetiredInstance(
        raw as unknown as ChatInstance,
        () => true
      );
      for (let i = 0; i < 2; i += 1) {
        await expect(call(guarded, keys)).rejects.toThrow(
          `so ${name} did nothing`
        );
      }
      expect(memberOf(raw, keys)).not.toHaveBeenCalled();
      expect(logged).not.toHaveBeenCalled();
    }
  );

  it.each(
    byRule(
      (rule) => rule === 'log' || (typeof rule === 'object' && 'log' in rule)
    )
  )(
    '%s does nothing and logs once, naming itself',
    (_name, { keys, name, rule }) => {
      const { raw } = fakeInstance();
      const guarded = guardRetiredInstance(
        raw as unknown as ChatInstance,
        () => true
      );
      const first = call(guarded, keys);
      call(guarded, keys);
      expect(memberOf(raw, keys)).not.toHaveBeenCalled();
      expect(logsNaming(name)).toHaveLength(1);
      if (rule === 'log') {
        expect(first).toBeUndefined();
      } else if (['on', 'once'].includes(name)) {
        expect(first).toBe(guarded);
      } else if (name === 'requestFocus') {
        expect(first).toBe(false);
      } else {
        expect(typeof first).toBe('function');
        expect(() => (first as () => void)()).not.toThrow();
      }
    }
  );

  it.each(byRule((rule) => typeof rule === 'object' && 'returns' in rule))(
    '%s logs once and hands out a panel that rejects',
    async (_name, { keys, name }) => {
      const { raw, panel } = fakeInstance();
      const guarded = guardRetiredInstance(
        raw as unknown as ChatInstance,
        () => true
      );
      const retiredPanel = call(guarded, keys) as typeof panel;
      call(guarded, keys);
      expect(
        logged.mock.calls.filter((args) =>
          args.join(' ').includes(`so what ${name} returns does nothing`)
        )
      ).toHaveLength(1);
      expect(retiredPanel.hostElement).toBe(panel.hostElement);
      await expect(retiredPanel.open()).rejects.toThrow(
        `so ${name}().open did nothing`
      );
      await expect(retiredPanel.close()).rejects.toThrow(
        `so ${name}().close did nothing`
      );
      expect(panel.open).not.toHaveBeenCalled();
    }
  );

  it.each(byRule((rule) => rule === 'exempt'))(
    '%s works as before, with no log',
    (_name, { keys, name }) => {
      const { raw } = fakeInstance();
      const guarded = guardRetiredInstance(
        raw as unknown as ChatInstance,
        () => true
      );
      const member = memberOf(raw, keys);
      if (typeof member === 'function') {
        expect(call(guarded, keys)).toBe(`ran ${name}`);
      } else {
        expect(memberOf(guarded, keys)).toBe(member);
      }
      expect(logged).not.toHaveBeenCalled();
    }
  );

  it('lets a host spy on an exempt member', () => {
    const { raw } = fakeInstance();
    const guarded = guardRetiredInstance(
      raw as unknown as ChatInstance,
      () => true
    );
    const off = vi.spyOn(guarded, 'off');
    const get = vi.spyOn(guarded.state, 'get');
    guarded.off([]);
    guarded.state.get();
    expect(off).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(1);
    expect(() => vi.spyOn(guarded, 'writeableElements', 'get')).not.toThrow();
  });

  it('starts at the shutdown: a call before it ran, and one after rejects', async () => {
    const { raw } = fakeInstance();
    let retired = false;
    const guarded = guardRetiredInstance(
      raw as unknown as ChatInstance,
      () => retired
    );
    expect(guarded.messaging.send('before')).toBe('ran messaging.send');
    retired = true;
    await expect(guarded.messaging.send('after')).rejects.toThrow(
      'messaging.send'
    );
  });
});
