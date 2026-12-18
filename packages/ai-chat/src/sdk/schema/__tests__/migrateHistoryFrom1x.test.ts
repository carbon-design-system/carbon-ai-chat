/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import backend from '../../__tests__/fixtures/history-1x/backend.json';
import receive from '../../__tests__/fixtures/history-1x/receive.json';
import stateMessages from '../../__tests__/fixtures/history-1x/state-messages.json';
import {
  find1xLossyShapes,
  migrateHistoryFrom1x,
  migrateHistoryItemsFrom1x,
} from '../migrateHistoryFrom1x';

const FIXTURES: Array<[string, unknown[]]> = [
  ['state-messages', stateMessages],
  ['receive', receive],
  ['backend', backend],
];

const T0 = '2024-01-01T00:00:00.000Z';

function system(variant: string, title = 'Note') {
  return { response_type: 'system', title, variant };
}

function response(generic: unknown[], extra: object = {}) {
  return { message: { output: { generic }, ...extra }, time: T0 };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

const idOf = (item: unknown) =>
  (item as { message: { id: string } }).message.id;

describe('migrateHistoryFrom1x', () => {
  it.each(['agent', 'date'])(
    "turns a system item's 1.x variant %s into a divider",
    (variant) => {
      const [item] = migrateHistoryFrom1x([
        response([system(variant)], { id: 'a1' }),
      ]);
      expect((item.message as any).output.generic[0].variant).toBe('divider');
    }
  );

  it('leaves 2.0 variants, nested system items, and other types alone, by identity', () => {
    const items = [
      response([system('default')], { id: 'a1' }),
      response([system('divider')], { id: 'a2' }),
      response([{ response_type: 'card', body: [system('agent')] }], {
        id: 'a3',
      }),
      response([{ response_type: 'date' }], { id: 'a4' }),
    ];
    const result = migrateHistoryFrom1x(items);
    result.forEach((item, index) => expect(item).toBe(items[index]));
  });

  it('gives a message with no id, or an empty one, a stable history ID', () => {
    const items = [
      response([{ response_type: 'text', text: 'one' }]),
      response([{ response_type: 'text', text: 'two' }], { id: '' }),
    ];
    const first = migrateHistoryFrom1x(items).map(idOf);
    const second = migrateHistoryFrom1x(items).map(idOf);
    expect(first[0]).toMatch(/^history-/);
    expect(first[1]).toMatch(/^history-/);
    expect(first[0]).not.toBe(first[1]);
    expect(second).toEqual(first);
  });

  it('keeps an id that is set', () => {
    const [item] = migrateHistoryFrom1x([
      response([{ response_type: 'text', text: 'hi' }], { id: 'mine' }),
    ]);
    expect(idOf(item)).toBe('mine');
  });

  it('gives identical items in one call different IDs', () => {
    const twin = () => response([{ response_type: 'text', text: 'OK' }]);
    const ids = migrateHistoryFrom1x([twin(), twin(), twin()]).map(idOf);
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe(`${ids[0]}-2`);
    expect(ids[2]).toBe(`${ids[0]}-3`);
  });

  it('never writes request_id', () => {
    const [item] = migrateHistoryFrom1x([response([system('agent')])]);
    expect('request_id' in item.message).toBe(false);
  });

  it('keeps unknown fields, including host fields', () => {
    const [item] = migrateHistoryFrom1x([
      { ...response([system('agent')], { my_ref: 'abc' }), extra: 1 },
    ]);
    expect(item).toMatchObject({ extra: 1, message: { my_ref: 'abc' } });
  });

  it('never mutates its input, even deep-frozen', () => {
    const items = deepFreeze([
      response([system('agent')]),
      response([{ response_type: 'text', text: 'hi' }], { id: 'a1' }),
    ]);
    const before = JSON.stringify(items);
    const result = migrateHistoryFrom1x(items);
    expect(JSON.stringify(items)).toBe(before);
    expect(result[1]).toBe(items[1]);
    expect(result[0]).not.toBe(items[0]);
  });

  it('never throws, and returns malformed items as the same object', () => {
    const cyclic: any = { output: { generic: [] } };
    cyclic.self = cyclic;
    const malformed: unknown[] = [
      null,
      { message: null },
      { message: { id: 'a0', output: null }, time: T0 },
      { message: { id: 'a1', output: { generic: [null] } }, time: T0 },
      { message: { id: 'a2', big: BigInt(1) }, time: T0 },
    ];
    expect(migrateHistoryFrom1x(null)).toEqual([]);
    expect(migrateHistoryFrom1x(undefined)).toEqual([]);
    expect(migrateHistoryFrom1x(3 as any)).toEqual([]);
    const result = migrateHistoryFrom1x(malformed);
    result.forEach((item, index) => expect(item).toBe(malformed[index]));

    const odd = migrateHistoryFrom1x([
      { message: cyclic, time: T0 },
      { message: { big: BigInt(1) }, time: T0 },
      { message: { output: { generic: [] } }, time: Symbol('time') },
      { message: { id: '', output: { generic: [] } }, time: T0 },
    ]);
    expect(odd.map(idOf)).toEqual([
      `history-${T0}-0`,
      `history-${T0}-1`,
      expect.stringMatching(/^history-/),
      expect.stringMatching(/^history-/),
    ]);
  });

  it('is idempotent and accepts data it already converted', () => {
    const once = migrateHistoryFrom1x(backend);
    const twice = migrateHistoryFrom1x(once);
    expect(twice).toEqual(once);
    twice.forEach((item, index) => expect(item).toBe(once[index]));
  });

  it('reports whether it converted anything', () => {
    expect(
      migrateHistoryItemsFrom1x([response([system('default')], { id: 'a' })])
        .converted
    ).toBe(false);
    expect(
      migrateHistoryItemsFrom1x([response([system('agent')], { id: 'a' })])
        .converted
    ).toBe(true);
    expect(migrateHistoryItemsFrom1x([response([])]).converted).toBe(true);
  });

  it.each(FIXTURES)(
    'converts the %s fixture without printing',
    (_name, fixture) => {
      vi.mocked(console.warn).mockClear();
      const result = migrateHistoryFrom1x(fixture);
      expect(result).toHaveLength(fixture.length);
      expect(result.every((item) => item.message.id)).toBe(true);
      expect(console.warn).not.toHaveBeenCalled();
    }
  );
});

describe('find1xLossyShapes', () => {
  const date = { response_type: 'date' };
  const pause = { response_type: 'pause', time: 10 };
  const kinds = (generic: unknown[], extra: object = {}) => [
    ...find1xLossyShapes([{ output: { generic }, ...extra }]),
  ];

  it('finds a top-level date, pause, chain of thought, and panel ai_enabled', () => {
    expect(kinds([date])).toEqual(['date']);
    expect(kinds([pause])).toEqual(['pause']);
    expect(kinds([], { message_options: { chain_of_thought: [] } })).toEqual([
      'chain-of-thought',
    ]);
    expect(
      kinds([
        {
          response_type: 'button',
          button_type: 'show_panel',
          panel: { ai_enabled: false },
        },
      ])
    ).toEqual(['panel-ai-enabled']);
  });

  it.each([
    ['card body', { response_type: 'card', body: [date] }],
    ['card footer', { response_type: 'card', footer: [date] }],
    ['panel body', { response_type: 'button', panel: { body: [date] } }],
    ['panel footer', { response_type: 'button', panel: { footer: [date] } }],
    ['carousel items', { response_type: 'carousel', items: [date] }],
    [
      'grid cell items',
      { response_type: 'grid', rows: [{ cells: [{ items: [date] }] }] },
    ],
  ])('finds a nested date in a %s', (_field, item) => {
    expect(kinds([item])).toEqual(['nested-date']);
  });

  it('finds a nested pause', () => {
    expect(kinds([{ response_type: 'card', body: [pause] }])).toEqual([
      'pause',
    ]);
  });

  it('finds every lossy kind in the state-messages fixture', () => {
    const found = find1xLossyShapes(
      stateMessages.map((item: { message: unknown }) => item.message)
    );
    expect([...found].sort()).toEqual([
      'chain-of-thought',
      'date',
      'nested-date',
      'panel-ai-enabled',
      'pause',
    ]);
  });

  it('never reads a user_defined payload or a host field', () => {
    expect(
      kinds(
        [
          { response_type: 'user_defined', user_defined: { items: [date] } },
          { response_type: 'text', text: 'hi', body: [date], items: [date] },
        ],
        { my_data: { response_type: 'date' } }
      )
    ).toEqual([]);
  });

  it('returns on a cycle and never throws', () => {
    const card: any = { response_type: 'card', body: [] };
    card.body.push(card, date);
    expect(kinds([card])).toEqual(['nested-date']);
    expect(() => find1xLossyShapes(null)).not.toThrow();
    expect(() => find1xLossyShapes([null, { output: null }])).not.toThrow();
    const throwing = {
      get output(): unknown {
        throw new Error('getter');
      },
    };
    expect(() => find1xLossyShapes([throwing])).not.toThrow();
  });
});
