/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createAppStore, shallowEqual } from '../../../sdk/store/appStore';
import { sharedSelection } from '../sharedSelectors';

interface State {
  count: number;
  other: number;
}

type Action =
  { type: 'count' } | { type: 'other' } | { type: 'set'; state: State };

function makeStore(state: State = { count: 0, other: 0 }) {
  const store = createAppStore<State, Action>((current, action) => {
    switch (action.type) {
      case 'count':
        return { ...current, count: current.count + 1 };
      case 'other':
        return { ...current, other: current.other + 1 };
      case 'set':
        return action.state;
      default:
        return current;
    }
  }, state);
  const { subscribe } = store;
  let storeListeners = 0;
  store.subscribe = (listener) => {
    storeListeners += 1;
    const unsubscribe = subscribe(listener);
    return () => {
      storeListeners -= 1;
      unsubscribe();
    };
  };
  return { store, storeListeners: () => storeListeners };
}

const selectCount = (state: State) => state.count;
const selectCountBag = (state: State) => ({ count: state.count });

describe('sharedSelection', () => {
  it('runs a selector once per dispatch, however many subscribers it has', () => {
    const { store, storeListeners } = makeStore();
    let runs = 0;
    const selector = (state: State) => {
      runs += 1;
      return state.count;
    };
    const selection = sharedSelection(store, selector);
    const changes = Array.from({ length: 100 }, () => vi.fn());
    changes.forEach((onChange) => selection.subscribe(onChange));
    expect(storeListeners()).toBe(1);

    runs = 0;
    store.dispatch({ type: 'count' });

    expect(runs).toBe(1);
    changes.forEach((onChange) => expect(onChange).toHaveBeenCalledTimes(1));
  });

  it('notifies when the selection changes, and not for an unrelated change', () => {
    const { store } = makeStore();
    const selection = sharedSelection(store, selectCount);
    const onChange = vi.fn();
    selection.subscribe(onChange);
    expect(selection.getSnapshot()).toBe(0);

    store.dispatch({ type: 'other' });
    expect(onChange).not.toHaveBeenCalled();
    expect(selection.getSnapshot()).toBe(0);

    store.dispatch({ type: 'count' });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(selection.getSnapshot()).toBe(1);
  });

  it('keeps the last selection while the equality function calls it equal', () => {
    const { store } = makeStore();
    const selection = sharedSelection(store, selectCountBag, shallowEqual);
    const onChange = vi.fn();
    selection.subscribe(onChange);
    const first = selection.getSnapshot();

    store.dispatch({ type: 'other' });
    expect(selection.getSnapshot()).toBe(first);
    expect(onChange).not.toHaveBeenCalled();

    store.dispatch({ type: 'count' });
    expect(selection.getSnapshot()).toEqual({ count: 1 });
    expect(selection.getSnapshot()).not.toBe(first);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('drops its store subscription when the last subscriber leaves', () => {
    const { store, storeListeners } = makeStore();
    const selection = sharedSelection(store, selectCount);
    const leaveFirst = selection.subscribe(vi.fn());
    const leaveSecond = selection.subscribe(vi.fn());
    expect(storeListeners()).toBe(1);

    leaveFirst();
    expect(storeListeners()).toBe(1);
    leaveSecond();
    expect(storeListeners()).toBe(0);

    // Subscribing again takes one store subscription again, through the same
    // functions.
    const again = sharedSelection(store, selectCount);
    expect(again.subscribe).toBe(selection.subscribe);
    expect(again.getSnapshot).toBe(selection.getSnapshot);
    again.subscribe(vi.fn());
    expect(storeListeners()).toBe(1);
  });

  it('gives two stores their own selections', () => {
    const left = makeStore({ count: 1, other: 0 }).store;
    const right = makeStore({ count: 2, other: 0 }).store;
    const leftSelection = sharedSelection(left, selectCount);
    const rightSelection = sharedSelection(right, selectCount);

    expect(leftSelection).not.toBe(rightSelection);
    expect(leftSelection.getSnapshot()).toBe(1);
    expect(rightSelection.getSnapshot()).toBe(2);
  });

  it('reads the current state before its listener has run', () => {
    const { store } = makeStore();
    const selection = sharedSelection(store, selectCount);
    expect(selection.getSnapshot()).toBe(0);

    // A listener that subscribed first reads the selection while the store
    // is still calling its listeners, before this selection's own listener.
    let readInsideDispatch: number | undefined;
    store.subscribe(() => {
      readInsideDispatch = selection.getSnapshot();
    });
    selection.subscribe(vi.fn());
    store.dispatch({ type: 'count' });

    expect(readInsideDispatch).toBe(1);

    // With no subscribers at all, a read still follows the store.
    const unread = sharedSelection(makeStore().store, selectCountBag);
    expect(unread.getSnapshot()).toEqual({ count: 0 });
  });

  it('keeps one selection per selector and equality function', () => {
    const { store, storeListeners } = makeStore();
    const strict = sharedSelection(store, selectCountBag);
    const shallow = sharedSelection(store, selectCountBag, shallowEqual);

    expect(strict).not.toBe(shallow);
    expect(sharedSelection(store, selectCountBag)).toBe(strict);
    expect(sharedSelection(store, selectCountBag, Object.is)).toBe(strict);
    expect(sharedSelection(store, selectCountBag, shallowEqual)).toBe(shallow);

    strict.subscribe(vi.fn());
    shallow.subscribe(vi.fn());
    expect(storeListeners()).toBe(2);
  });
});
