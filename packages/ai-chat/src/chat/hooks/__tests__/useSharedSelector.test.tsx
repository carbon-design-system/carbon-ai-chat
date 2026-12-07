/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useState } from 'react';
import { flushSync } from 'react-dom';
import { act, render } from '@testing-library/react';

import { createAppStore, shallowEqual } from '../../../sdk/store/appStore.js';
import { useSharedSelector } from '../useSharedSelector.js';
import { TestChatContext } from '../../__tests__/helpers/context.js';
import { setupAfterEach } from '../../__tests__/helpers/chat.js';

afterEach(setupAfterEach);

interface State {
  count: number;
  other: number;
}

type Action = { type: 'count' } | { type: 'other' };

function makeStore() {
  return createAppStore<State, Action>(
    (current, action) =>
      action.type === 'count'
        ? { ...current, count: current.count + 1 }
        : { ...current, other: current.other + 1 },
    { count: 0, other: 0 }
  );
}

const selectCount = (state: State) => state.count;
const selectCountBag = (state: State) => ({ count: state.count });

describe('useSharedSelector', () => {
  it('re-renders a reader when its selection changes, and not for an unrelated change', () => {
    const store = makeStore();
    const renders = [0, 0];
    function Reader({ index }: { index: number }) {
      renders[index] += 1;
      return <span>{useSharedSelector(selectCount)}</span>;
    }
    const { container } = render(
      <TestChatContext store={store}>
        <Reader index={0} />
        <Reader index={1} />
      </TestChatContext>
    );
    expect(renders).toEqual([1, 1]);

    act(() => {
      store.dispatch({ type: 'other' });
    });
    expect(renders).toEqual([1, 1]);

    act(() => {
      store.dispatch({ type: 'count' });
    });
    expect(renders).toEqual([2, 2]);
    expect(container.textContent).toBe('11');
  });

  it('keeps the selection while the equality function calls it equal', () => {
    const store = makeStore();
    const seen: object[] = [];
    function Reader(): null {
      const bag = useSharedSelector(selectCountBag, shallowEqual);
      seen.push(bag);
      return null;
    }
    render(
      <TestChatContext store={store}>
        <Reader />
      </TestChatContext>
    );
    act(() => {
      store.dispatch({ type: 'other' });
    });
    expect(seen).toHaveLength(1);

    act(() => {
      store.dispatch({ type: 'count' });
    });
    expect(seen).toHaveLength(2);
    expect(seen[1]).toEqual({ count: 1 });
  });

  it('reads the state the render sees, with no torn reads', () => {
    const store = makeStore();
    const reads: [number, number][] = [];
    function Reader(): null {
      const count = useSharedSelector(selectCount);
      reads.push([count, store.getState().count]);
      return null;
    }
    function Parent() {
      const count = useSharedSelector(selectCount);
      // A dispatch from inside a commit, while readers are mid-update.
      React.useLayoutEffect(() => {
        if (count === 1) {
          store.dispatch({ type: 'count' });
        }
      }, [count]);
      return (
        <>
          <Reader />
          <Reader />
        </>
      );
    }
    render(
      <TestChatContext store={store}>
        <Parent />
      </TestChatContext>
    );
    act(() => {
      store.dispatch({ type: 'count' });
    });

    expect(store.getState().count).toBe(2);
    expect(reads[reads.length - 1]).toEqual([2, 2]);
    reads.forEach(([selected, current]) => expect(selected).toBe(current));
  });

  it('renders the new selection when React renders before its listener runs', () => {
    const store = makeStore();
    let rerender: () => void;
    let flushing = false;
    const seenWhileFlushing: number[] = [];
    function Reader(): null {
      const [, setTick] = useState(0);
      rerender = () => setTick((tick) => tick + 1);
      const count = useSharedSelector(selectCount);
      if (flushing) {
        seenWhileFlushing.push(count);
      }
      return null;
    }
    // This listener subscribes before the reader's shared selection does, so
    // the store calls it first, and it renders the reader synchronously.
    store.subscribe(() => {
      flushing = true;
      try {
        flushSync(() => rerender());
      } finally {
        flushing = false;
      }
    });
    // A memoized reader the flush doesn't render, which must still hear
    // about the change.
    const Other = React.memo(function Other() {
      return <span>{useSharedSelector(selectCount)}</span>;
    });
    const { container } = render(
      <TestChatContext store={store}>
        <Reader />
        <Other />
      </TestChatContext>
    );

    act(() => {
      store.dispatch({ type: 'count' });
    });

    expect(seenWhileFlushing).toEqual([1]);
    expect(container.textContent).toBe('1');
  });

  it('gives each store its own selection', () => {
    const left = makeStore();
    const right = makeStore();
    right.dispatch({ type: 'count' });
    function Reader() {
      return <span>{useSharedSelector(selectCount)}</span>;
    }
    const { container } = render(
      <>
        <TestChatContext store={left}>
          <Reader />
        </TestChatContext>
        <TestChatContext store={right}>
          <Reader />
        </TestChatContext>
      </>
    );
    expect(container.textContent).toBe('01');
  });
});
