/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  BusEventType,
  type BusEventHumanAgentEndChat,
} from '../../types/events/eventBusTypes';
import type {
  ServiceDesk,
  ServiceDeskCallback,
} from '../../types/config/ServiceDeskConfig';
import { UserType } from '../../types/messaging/Messages';
import type { ChatSDKConfig } from '../index';
import { controlTimeouts, gate } from './helpers/lifecycleControl';
import { withSDK } from './helpers/publicContract';

// @covers event.human_agent:endChat config.serviceDeskFactory
describe("SDK wait for a desk's endChat", () => {
  it.each([
    [
      'the agent ends the chat',
      false,
      (callback: ServiceDeskCallback) => callback.agentEndedChat(),
    ],
    ['the host ends the chat', true, undefined],
  ])(
    'ends the chat 5 seconds after %s when the desk never settles endChat',
    async (_case, isHost, agentEnds) => {
      const never = gate();
      let callback: ServiceDeskCallback;
      let deskCalls = 0;
      const factory: NonNullable<ChatSDKConfig['serviceDeskFactory']> = async (
        parameters
      ) => {
        callback = parameters.callback;
        const desk: ServiceDesk = {
          getName: () => 'Stuck desk',
          startChat: async () => undefined,
          endChat: () => {
            deskCalls += 1;
            return never.promise;
          },
          sendMessageToAgent: async () => undefined,
        };
        return desk;
      };
      await withSDK(
        async (sdk) => {
          await sdk.serviceDesk.startConversation();
          await callback.agentJoined({
            id: 'stuck-desk-agent',
            nickname: 'Stuck desk agent',
            user_type: UserType.HUMAN,
          });
          const ends: BusEventHumanAgentEndChat[] = [];
          sdk.on({
            type: BusEventType.HUMAN_AGENT_END_CHAT,
            handler: (event: BusEventHumanAgentEndChat) => {
              ends.push(event);
            },
          });
          let ending: Promise<void>;
          try {
            controlTimeouts();
            ending = isHost
              ? sdk.serviceDesk.endConversation()
              : agentEnds(callback);
            await vi.advanceTimersByTimeAsync(4999);
            expect(deskCalls).toBe(1);
            expect(ends).toEqual([]);
            expect(sdk.state.get().humanAgent.isConnected).toBe(true);
            await vi.advanceTimersByTimeAsync(1);
            expect(ends).toHaveLength(1);
            expect(ends[0]).toMatchObject({
              endedByHumanAgent: !isHost,
              requestCancelled: false,
            });
            expect(sdk.state.get().humanAgent.isConnected).toBe(false);
          } finally {
            vi.useRealTimers();
            never.resolve();
            await Promise.allSettled([ending]);
          }
        },
        () => undefined,
        { serviceDeskFactory: factory }
      );
    }
  );
});
