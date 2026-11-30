/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * One store subscription per selector, shared by every component that reads
 * it. The store calls each of its listeners on every dispatch, so a selector
 * that a thousand rows each subscribe to runs a thousand times per dispatch.
 * Shared, it runs once, and its subscribers hear about it only when the
 * selection changes.
 */

/** The part of a store a shared selection reads. */
interface SelectorStore<State> {
  getState(): State;
  subscribe(listener: () => void): () => void;
}

type EqualityFn<Selected> = (left: Selected, right: Selected) => boolean;

/**
 * A selection shared by its subscribers. Its `subscribe` and `getSnapshot`
 * stay the same functions for its whole life, in the shape
 * `useSyncExternalStore` takes.
 */
interface SharedSelection<Selected> {
  subscribe(onChange: () => void): () => void;
  getSnapshot(): Selected;
}

/** The state a selection hasn't read yet. */
const UNREAD = Symbol('unread');

function createSelection<State, Selected>(
  store: SelectorStore<State>,
  selector: (state: State) => Selected,
  isEqual: EqualityFn<Selected>
): SharedSelection<Selected> {
  let readState: State | typeof UNREAD = UNREAD;
  let selection: Selected;
  const subscribers = new Set<() => void>();
  let unsubscribeStore: (() => void) | null = null;

  // Selects again only when the store's state changed since the last read. A
  // read can come before the store calls this selection's listener: during a
  // render inside `flushSync`, before the first subscribe, or after a
  // resubscribe.
  const getSnapshot = () => {
    const state = store.getState();
    if (state !== readState) {
      const next = selector(state);
      if (readState === UNREAD || !isEqual(selection, next)) {
        selection = next;
      }
      readState = state;
    }
    return selection;
  };

  const onStoreChange = () => {
    const before = selection;
    const wasRead = readState !== UNREAD;
    try {
      getSnapshot();
    } catch {
      // Let the subscribers render, so the error surfaces where it would
      // with an unshared selector.
      subscribers.forEach((onChange) => onChange());
      return;
    }
    if (!wasRead || selection !== before) {
      subscribers.forEach((onChange) => onChange());
    }
  };

  const subscribe = (onChange: () => void) => {
    subscribers.add(onChange);
    if (!unsubscribeStore) {
      unsubscribeStore = store.subscribe(onStoreChange);
    }
    return () => {
      subscribers.delete(onChange);
      if (!subscribers.size && unsubscribeStore) {
        unsubscribeStore();
        unsubscribeStore = null;
      }
    };
  };

  return { subscribe, getSnapshot };
}

type AnyFunction = (...args: never[]) => unknown;

/** Each store's selections, by selector, then by equality function. */
const selectionsByStore = new WeakMap<
  object,
  Map<AnyFunction, Map<AnyFunction, SharedSelection<unknown>>>
>();

/**
 * The selection a selector makes from a store, shared with every caller that
 * passes the same store, selector and equality function. Pass a selector
 * defined at module scope: a new function each call makes a new selection.
 *
 * @param store The store to select from.
 * @param selector Maps the store's state to the value wanted.
 * @param isEqual Whether two selections are the same, `Object.is` by default.
 */
function sharedSelection<State, Selected>(
  store: SelectorStore<State>,
  selector: (state: State) => Selected,
  isEqual: EqualityFn<Selected> = Object.is
): SharedSelection<Selected> {
  let bySelector = selectionsByStore.get(store);
  if (!bySelector) {
    bySelector = new Map();
    selectionsByStore.set(store, bySelector);
  }
  let byEquality = bySelector.get(selector);
  if (!byEquality) {
    byEquality = new Map();
    bySelector.set(selector, byEquality);
  }
  let selection = byEquality.get(isEqual) as
    SharedSelection<Selected> | undefined;
  if (!selection) {
    selection = createSelection(store, selector, isEqual);
    byEquality.set(isEqual, selection as SharedSelection<unknown>);
  }
  return selection;
}

export { sharedSelection, type SelectorStore, type SharedSelection };
