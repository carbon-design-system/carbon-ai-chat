/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  attachSlotTracking,
  type CustomFooterSlotState,
  type CustomRequestFooterSlotState,
  type UserDefinedSlotState,
} from '../slotTracking';
import type { ServiceManager } from '../ServiceManager';
import type { TypeAndHandler } from '../../../types/instance/EventHandlers';
import {
  BusEventType,
  type BusEventUserDefinedResponse,
} from '../../../types/events/eventBusTypes';
import type {
  GenericItem,
  MessageResponse,
} from '../../../types/messaging/Messages';
import actions from '../../store/actions';
import { sdkTestStore, withPublicState } from '../../__tests__/helpers/store';
import type {
  RenderCustomMessageFooterState,
  RenderCustomRequestFooterState,
  RenderUserDefinedState,
} from '../../../types/component/ChatContainer';

// Shared code can't import the public types (their module imports React), so
// the tracking restates them. Each pair must match exactly.
type Exactly<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
const userDefinedMatches: Exactly<
  UserDefinedSlotState,
  RenderUserDefinedState
> = true;
const footerMatches: Exactly<
  CustomFooterSlotState,
  RenderCustomMessageFooterState
> = true;
const requestFooterMatches: Exactly<
  CustomRequestFooterSlotState,
  RenderCustomRequestFooterState
> = true;

/** Tracking on a real store, with a bus whose handlers the test calls itself. */
function tracking() {
  const store = sdkTestStore();
  const handlers: TypeAndHandler[] = [];
  const register = (added: TypeAndHandler[]) => handlers.push(...added);
  // The tracking registers with `onInternal`.
  const eventBus = { on: register, onInternal: register };
  const { userDefinedResponse } = attachSlotTracking(
    withPublicState({ store, eventBus }) as unknown as ServiceManager
  );
  const userDefined = (slot: string, responseID: string) => {
    const item = { response_type: 'user_defined' } as GenericItem;
    const fullMessage = {
      id: responseID,
      output: { generic: [item] },
    } as MessageResponse;
    handlers
      .filter(({ type }) => type === BusEventType.USER_DEFINED_RESPONSE)
      .forEach(({ handler }) =>
        handler(
          {
            type: BusEventType.USER_DEFINED_RESPONSE,
            data: { slot, fullMessage, message: item },
          } as BusEventUserDefinedResponse,
          undefined
        )
      );
  };
  return { store, userDefinedResponse, userDefined };
}

describe('attachSlotTracking', () => {
  it('restates the public slot-state types exactly', () => {
    expect([userDefinedMatches, footerMatches, requestFooterMatches]).toEqual([
      true,
      true,
      true,
    ]);
  });

  // The contract tests show the callbacks run again; this shows which records
  // are new objects, which they can't see.
  it('replaces only the records whose isActiveResponse flips when the active response changes', () => {
    const { store, userDefinedResponse, userDefined } = tracking();
    userDefined('slot-1', 'r1');
    userDefined('slot-2', 'r2');
    userDefined('slot-3', 'r3');
    store.dispatch(actions.setActiveResponseId('r1'));
    const before = userDefinedResponse.get();
    expect(before['slot-1'].isActiveResponse).toBe(true);

    store.dispatch(actions.setActiveResponseId('r2'));
    const after = userDefinedResponse.get();
    expect(after['slot-1'].isActiveResponse).toBe(false);
    expect(after['slot-2'].isActiveResponse).toBe(true);
    expect(after['slot-3']).toBe(before['slot-3']);

    store.dispatch(actions.setActiveResponseId('r4'));
    expect(userDefinedResponse.get()['slot-1']).toBe(after['slot-1']);
    expect(userDefinedResponse.get()['slot-3']).toBe(before['slot-3']);
  });

  it('keeps the records object when no flag flips', () => {
    const { store, userDefinedResponse, userDefined } = tracking();
    userDefined('slot-1', 'r1');
    const before = userDefinedResponse.get();
    store.dispatch(actions.setActiveResponseId('r9'));
    expect(userDefinedResponse.get()).toBe(before);
  });
});
