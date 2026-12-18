/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// The shim, as `useSelector` uses: React 17 hosts have no
// `useSyncExternalStore`, and on React 18+ the shim uses React's own.
import { useSyncExternalStore } from 'use-sync-external-store/shim/index.js';
import { sharedSelection } from '../utils/sharedSelectors.js';
import { useStore } from './useStore.js';

/**
 * Selects from the chat's store like `useSelector`, but shares one store
 * subscription with every other component that passes the same selector and
 * equality function. Use it for a selector that every message row reads, so a
 * dispatch runs it once, not once per row.
 *
 * The selector must be defined at module scope and read only the state: a new
 * function on each render makes a new subscription, and a selector that
 * closes over props would hand one component's value to another.
 *
 * @param selector Maps the store's state to the value wanted.
 * @param equalityFn Whether two selections are the same, `Object.is` by
 * default. Also defined at module scope.
 */
export function useSharedSelector<RootState, Selected>(
  selector: (state: RootState) => Selected,
  equalityFn?: (left: Selected, right: Selected) => boolean
): Selected {
  const store = useStore<RootState>();
  const { subscribe, getSnapshot } = sharedSelection(
    store,
    selector,
    equalityFn
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
