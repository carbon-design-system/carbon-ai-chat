/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createAppStore } from '../../../sdk/store/appStore';

import { buildLanguagePack } from '../../../sdk/store/doCreateStore';

import actions from '../../../sdk/store/actions';
import { AppState } from '../../../types/state/AppState';

import {
  DEFAULT_INPUT_STATE,
  DEFAULT_CHAT_MESSAGES_STATE,
  DEFAULT_PERSISTED_TO_BROWSER,
  DEFAULT_HUMAN_AGENT_STATE,
} from '../../../sdk/store/reducerUtils';

import {
  MessageResponse,
  MessageResponseTypes,
} from '../../../types/messaging/Messages';

import { DEFAULT_HISTORY_PANEL_STATE } from '..';
import { appRootReducer } from '../../__tests__/helpers/chat';

import { createInitialViewState } from '../initialState';
import { EventBus } from '../../../sdk/events/EventBus';
import { PublicStateService } from '../../../sdk/services/PublicStateService';
import type { ServiceManager } from '../../../sdk/services/ServiceManager';
import { MessageState } from '../../../types/config/MessagingConfig';
import type { LocalMessageItem } from '../../../types/messaging/LocalMessageItem';
import { changedMessageIDs } from '../../../sdk/utils/messageChanges';

import { VIEW_STATE_ALL_CLOSED, viewHalfOf } from '..';

function createInitialAppState(): AppState {
  const config: AppState['config'] = { public: {} };

  return {
    config,
    languagePack: buildLanguagePack(config.public.strings),
    loadedLocale: 'en',
    allMessageItemsByID: {},
    allMessagesByID: {},
    assistantMessageState: DEFAULT_CHAT_MESSAGES_STATE,
    isHydrated: false,
    isRestarting: false,
    conversationStatus: 'ready',
    conversationError: null,
    assistantInputState: DEFAULT_INPUT_STATE,
    humanAgentState: DEFAULT_HUMAN_AGENT_STATE,
    persistedToBrowserStorage: {
      hasSentNonWelcomeMessage:
        DEFAULT_PERSISTED_TO_BROWSER.hasSentNonWelcomeMessage,
      humanAgentState: DEFAULT_PERSISTED_TO_BROWSER.humanAgentState,
    },
    view: {
      ...createInitialViewState(config.public, null),
      targetViewState: VIEW_STATE_ALL_CLOSED,
      historyPanelState: DEFAULT_HISTORY_PANEL_STATE,
      persistedToBrowserStorage: {
        ...viewHalfOf(DEFAULT_PERSISTED_TO_BROWSER),
        homeScreenState: {
          isHomeScreenOpen: false,
          showBackToAssistant: false,
        },
      },
    },
  };
}

function makeTextResponse(
  id: string,
  texts: string[],
  streamingIds?: string[]
): MessageResponse {
  return {
    id,
    output: {
      generic: texts.map((text, i) => ({
        response_type: MessageResponseTypes.TEXT,
        text,
        ...(streamingIds?.[i]
          ? { streaming_metadata: { id: streamingIds[i] } }
          : {}),
      })),
    },
  };
}

function localItemsForMessage(state: AppState, messageID: string) {
  return state.assistantMessageState.localMessageIDs
    .map((id) => state.allMessageItemsByID[id])
    .filter((item) => item && item.fullMessageID === messageID);
}

describe('[UPSERT_MESSAGE] reducer', () => {
  let store: ReturnType<typeof createAppStore>;

  beforeEach(() => {
    store = createAppStore(appRootReducer, createInitialAppState());
  });

  it('reuses the LocalMessageItem reference verbatim when an item is deep-equal', () => {
    const first = makeTextResponse('m1', ['alpha', 'beta'], ['a', 'b']);
    store.dispatch(actions.upsertMessage(first));

    const stateBefore = store.getState() as AppState;
    const localsBefore = localItemsForMessage(stateBefore, 'm1');
    expect(localsBefore).toHaveLength(2);
    const refAlphaBefore = localsBefore[0];
    const refBetaBefore = localsBefore[1];

    // Re-upsert with the second item changed. The first item is deep-equal to the
    // previous, so its LocalMessageItem reference must be reused verbatim.
    const second = makeTextResponse('m1', ['alpha', 'BETA-2'], ['a', 'b']);
    store.dispatch(actions.upsertMessage(second));

    const stateAfter = store.getState() as AppState;
    const localsAfter = localItemsForMessage(stateAfter, 'm1');
    expect(localsAfter).toHaveLength(2);

    // Reference stability — sibling did not change, reference must be identical.
    expect(Object.is(localsAfter[0], refAlphaBefore)).toBe(true);

    // Changed item gets a new object reference.
    expect(Object.is(localsAfter[1], refBetaBefore)).toBe(false);
    expect((localsAfter[1].item as any).text).toBe('BETA-2');

    // IDs are stable (streaming-id match).
    expect(localsAfter[0].ui_state.id).toBe(refAlphaBefore.ui_state.id);
    expect(localsAfter[1].ui_state.id).toBe(refBetaBefore.ui_state.id);
  });

  it('keeps the same allMessagesByID reference when nothing changed', () => {
    const message = makeTextResponse('m1', ['alpha'], ['a']);
    store.dispatch(actions.upsertMessage(message));
    const stateBefore = store.getState() as AppState;
    const messageRefBefore = stateBefore.allMessagesByID['m1'];

    // Re-upsert with deep-equal content — should reuse the existing reference.
    store.dispatch(
      actions.upsertMessage(makeTextResponse('m1', ['alpha'], ['a']))
    );
    const stateAfter = store.getState() as AppState;
    expect(stateAfter.allMessagesByID['m1']).toBe(messageRefBefore);
  });

  it('preserves references for items belonging to other messages when one is upserted', () => {
    store.dispatch(
      actions.upsertMessage(
        makeTextResponse('m1', ['m1-a', 'm1-b'], ['1a', '1b'])
      )
    );
    store.dispatch(
      actions.upsertMessage(
        makeTextResponse('m2', ['m2-a', 'm2-b'], ['2a', '2b'])
      )
    );
    store.dispatch(
      actions.upsertMessage(
        makeTextResponse('m3', ['m3-a', 'm3-b'], ['3a', '3b'])
      )
    );

    const before = store.getState() as AppState;
    const m1RefsBefore = localItemsForMessage(before, 'm1');
    const m3RefsBefore = localItemsForMessage(before, 'm3');
    const m1MessageRefBefore = before.allMessagesByID['m1'];
    const m3MessageRefBefore = before.allMessagesByID['m3'];

    // Mutate only m2.
    store.dispatch(
      actions.upsertMessage(
        makeTextResponse('m2', ['m2-a', 'm2-B!'], ['2a', '2b'])
      )
    );

    const after = store.getState() as AppState;
    const m1RefsAfter = localItemsForMessage(after, 'm1');
    const m3RefsAfter = localItemsForMessage(after, 'm3');

    // Sibling-message LocalMessageItems must keep their references.
    expect(Object.is(m1RefsAfter[0], m1RefsBefore[0])).toBe(true);
    expect(Object.is(m1RefsAfter[1], m1RefsBefore[1])).toBe(true);
    expect(Object.is(m3RefsAfter[0], m3RefsBefore[0])).toBe(true);
    expect(Object.is(m3RefsAfter[1], m3RefsBefore[1])).toBe(true);

    // The whole-message references for unrelated messages must also be stable.
    expect(after.allMessagesByID['m1']).toBe(m1MessageRefBefore);
    expect(after.allMessagesByID['m3']).toBe(m3MessageRefBefore);
  });
});

/**
 * An upsert that keeps a message's place and top-level items keeps the local ID list and records
 * what it changed, so the public state compares only that message. Every other upsert rebuilds
 * the list. Each case checks the full path ran, and that the public state built from the change
 * records matches one built from scratch.
 */
describe('[UPSERT_MESSAGE] full path', () => {
  let store: ReturnType<typeof createAppStore>;
  let service: PublicStateService;

  function publicStateOf() {
    return new PublicStateService({
      store,
      eventBus: new EventBus(),
      instance: {},
    } as unknown as ServiceManager);
  }

  /** `messages` and `messageItems`, from the service that read every write, and from scratch. */
  function expectProjectionsToMatch() {
    const { messages, messageItems } = service.get();
    const fresh = publicStateOf().get();
    expect({ messages, messageItems }).toEqual({
      messages: fresh.messages,
      messageItems: fresh.messageItems,
    });
  }

  /** Each listed local item's message and text, in list order. */
  function listed() {
    const state = store.getState() as AppState;
    return state.assistantMessageState.localMessageIDs.map((id) => {
      const local = state.allMessageItemsByID[id];
      return `${local.fullMessageID}:${(local.item as { text?: string }).text}`;
    });
  }

  function slicesOf(state: AppState) {
    return {
      messageIDs: state.assistantMessageState.messageIDs,
      localMessageIDs: state.assistantMessageState.localMessageIDs,
      allMessagesByID: state.allMessagesByID,
      allMessageItemsByID: state.allMessageItemsByID,
    };
  }

  function localIDList() {
    return (store.getState() as AppState).assistantMessageState.localMessageIDs;
  }

  function upsert(message: MessageResponse, isError = false) {
    store.dispatch(
      actions.upsertMessage(message, true, undefined, {
        nativeMessageState: isError
          ? MessageState.ERROR
          : MessageState.STREAMING,
      })
    );
  }

  beforeEach(() => {
    store = createAppStore(appRootReducer, createInitialAppState());
    service = publicStateOf();
    // Read on every write, as the mounted list does, so each read builds on the last.
    service.subscribe(() => {
      const { messages, messageItems } = service.get();
      return [messages, messageItems];
    });
    upsert(makeTextResponse('m1', ['one'], ['a']));
    upsert(makeTextResponse('m2', ['two'], ['x']));
  });

  it('keeps the list for an upsert that keeps its items in place', () => {
    const list = localIDList();
    upsert(makeTextResponse('m1', ['one more'], ['a']));
    expect(localIDList()).toBe(list);
    expect(listed()).toEqual(['m1:one more', 'm2:two']);
    expectProjectionsToMatch();
  });

  it('records a nested item an in-place upsert changes', () => {
    const card = (text: string): MessageResponse => ({
      id: 'm1',
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.CARD,
            body: [{ response_type: MessageResponseTypes.TEXT, text }],
            streaming_metadata: { id: 'a' },
          } as MessageResponse['output']['generic'][number],
        ],
      },
    });
    upsert(card('inside'));
    expectProjectionsToMatch();
    const list = localIDList();

    upsert(card('inside, changed'));

    expect(localIDList()).toBe(list);
    expectProjectionsToMatch();
    const texts = JSON.stringify(service.get().messageItems);
    expect(texts).toContain('inside, changed');
  });

  it('rebuilds the list for a new message', () => {
    const list = localIDList();
    upsert(makeTextResponse('m3', ['three'], ['y']));
    expect(localIDList()).not.toBe(list);
    expect(listed()).toEqual(['m1:one', 'm2:two', 'm3:three']);
    expectProjectionsToMatch();
  });

  it('rebuilds the list for an upsert that adds a top-level item', () => {
    const list = localIDList();
    upsert(makeTextResponse('m1', ['one', 'one b'], ['a', 'b']));
    expect(localIDList()).not.toBe(list);
    expect(listed()).toEqual(['m1:one', 'm1:one b', 'm2:two']);
    expectProjectionsToMatch();
  });

  it('rebuilds the list for an upsert that removes a top-level item', () => {
    upsert(makeTextResponse('m1', ['one', 'one b'], ['a', 'b']));
    const list = localIDList();
    upsert(makeTextResponse('m1', ['one b'], ['b']));
    expect(localIDList()).not.toBe(list);
    expect(listed()).toEqual(['m1:one b', 'm2:two']);
    expectProjectionsToMatch();
  });

  it('rebuilds the list when a chunk left the items apart', () => {
    // A chunk for an item the message doesn't have yet goes at the end of the list.
    const m1 = (store.getState() as AppState).allMessagesByID.m1;
    store.dispatch(
      actions.upsertMessage(m1 as MessageResponse, true, undefined, {
        origin: 'chunk',
        chunk: {
          item: {
            response_type: MessageResponseTypes.TEXT,
            text: 'one b',
            streaming_metadata: { id: 'b' },
          },
          isComplete: false,
        },
      })
    );
    expect(listed()).toEqual(['m1:one', 'm2:two', 'm1:one b']);
    const list = localIDList();

    upsert(makeTextResponse('m1', ['one', 'one b!'], ['a', 'b']));

    expect(localIDList()).not.toBe(list);
    expect(listed()).toEqual(['m1:one', 'm1:one b!', 'm2:two']);
    expectProjectionsToMatch();
  });

  it('rebuilds the list when addAfterID left the items apart', () => {
    upsert(makeTextResponse('m1', ['one', 'one b'], ['a', 'b']));
    const state = store.getState() as AppState;
    const [firstID] = state.assistantMessageState.localMessageIDs;
    const m2Local = Object.values(state.allMessageItemsByID).find(
      (local) => local.fullMessageID === 'm2'
    ) as LocalMessageItem;
    store.dispatch(
      actions.addLocalMessageItem(
        m2Local,
        // The message as the chat stores one it received, with its history.
        { ...state.allMessagesByID.m2, history: {} },
        false,
        firstID
      )
    );
    expect(listed()).toEqual(['m1:one', 'm2:two', 'm1:one b']);
    const list = localIDList();

    upsert(makeTextResponse('m1', ['one', 'one b!'], ['a', 'b']));

    expect(localIDList()).not.toBe(list);
    expect(listed()).toEqual(['m1:one', 'm1:one b!', 'm2:two']);
    expectProjectionsToMatch();
  });

  it('records an error-state upsert', () => {
    const before = store.getState() as AppState;
    upsert(makeTextResponse('m1', ['one failed'], ['a']), true);
    const state = store.getState() as AppState;
    // Recorded, not copied whole: the public state compares only m1.
    expect(changedMessageIDs(slicesOf(before), slicesOf(state))).toEqual(
      new Set(['m1'])
    );
    const m1Local =
      state.allMessageItemsByID[state.assistantMessageState.localMessageIDs[0]];
    expect(m1Local.ui_state.upsertError).toBe(true);
    expectProjectionsToMatch();

    upsert(makeTextResponse('m1', ['one fixed'], ['a']));
    expect(listed()).toEqual(['m1:one fixed', 'm2:two']);
    expectProjectionsToMatch();
  });

  it('gives a chunk item with no stream id its store key as its id', () => {
    const live: MessageResponse = { id: 'm3', output: { generic: [] } };
    store.dispatch(
      actions.upsertMessage(live, true, undefined, {
        origin: 'chunk',
        chunk: {
          item: { response_type: MessageResponseTypes.TEXT, text: 'plain' },
          isComplete: false,
        },
      })
    );
    const chunkKey = 'm3-__no_stream_id__';
    const { allMessageItemsByID } = store.getState() as AppState;
    expect(allMessageItemsByID[chunkKey].ui_state.id).toBe(chunkKey);
  });

  it('replaces a chunk item with no stream id in place, leaving no second copy', () => {
    const live: MessageResponse = { id: 'm3', output: { generic: [] } };
    store.dispatch(
      actions.upsertMessage(live, true, undefined, {
        origin: 'chunk',
        chunk: {
          item: { response_type: MessageResponseTypes.TEXT, text: 'plain' },
          isComplete: false,
        },
      })
    );
    const chunkKey = 'm3-__no_stream_id__';
    expect(
      (store.getState() as AppState).allMessageItemsByID[chunkKey]
    ).toBeDefined();

    upsert(makeTextResponse('m3', ['plain, upserted']));

    const state = store.getState() as AppState;
    const ofMessage = Object.values(state.allMessageItemsByID).filter(
      (local) => local.fullMessageID === 'm3'
    );
    expect(ofMessage).toEqual([state.allMessageItemsByID[chunkKey]]);
    expect(listed()).toEqual(['m1:one', 'm2:two', 'm3:plain, upserted']);
    expectProjectionsToMatch();
  });

  it('keeps one item, unchanged, when a chunk with no stream id follows a settled upsert', () => {
    const chunk = (text: string) =>
      store.dispatch(
        actions.upsertMessage(
          { id: 'm3', output: { generic: [] } } as MessageResponse,
          true,
          undefined,
          {
            origin: 'chunk',
            chunk: {
              item: { response_type: MessageResponseTypes.TEXT, text },
              isComplete: false,
            },
          }
        )
      );
    chunk('plain');
    store.dispatch(
      actions.upsertMessage(makeTextResponse('m3', ['settled']), false)
    );
    expect(listed()).toEqual(['m1:one', 'm2:two', 'm3:settled']);

    chunk(', late');

    // The late chunk finds the settled item by its key, so it adds no second one.
    expect(listed()).toEqual(['m1:one', 'm2:two', 'm3:settled']);
    const m3Items = service
      .get()
      .messageItems.filter(({ messageID }) => messageID === 'm3');
    expect(m3Items.map(({ item }) => item)).toEqual([
      { response_type: MessageResponseTypes.TEXT, text: 'settled' },
    ]);
    expectProjectionsToMatch();
  });

  it('drops the nested items of a streamed item the full message leaves out, and keeps the rest', () => {
    const card = (text: string, id: string) =>
      ({
        response_type: MessageResponseTypes.CARD,
        body: [{ response_type: MessageResponseTypes.TEXT, text }],
        streaming_metadata: { id },
      }) as MessageResponse['output']['generic'][number];
    upsert({
      id: 'm1',
      output: {
        generic: [card('dropped inside', 'a'), card('kept inside', 'b')],
      },
    });
    const textsOfM1 = () =>
      Object.values((store.getState() as AppState).allMessageItemsByID)
        .filter((local) => local.fullMessageID === 'm1')
        .map((local) => (local.item as { text?: string }).text)
        .filter(Boolean);
    expect(textsOfM1().sort()).toEqual(['dropped inside', 'kept inside']);

    // The full message from final_response, which keeps only the streamed items it still has.
    store.dispatch(
      actions.upsertMessage(
        { id: 'm1', output: { generic: [card('kept inside', 'b')] } },
        true,
        undefined,
        { received: { nestedLocalItems: [] } }
      )
    );

    expect(textsOfM1()).toEqual(['kept inside']);
    expectProjectionsToMatch();
  });

  it('removes nested items with their message', () => {
    upsert({
      id: 'm3',
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.CARD,
            body: [{ response_type: MessageResponseTypes.TEXT, text: 'in' }],
          } as MessageResponse['output']['generic'][number],
        ],
      },
    });
    const ofM3 = () =>
      Object.values((store.getState() as AppState).allMessageItemsByID).filter(
        (local) => local.fullMessageID === 'm3'
      );
    expect(ofM3()).toHaveLength(2);

    store.dispatch(actions.removeMessages(['m3']));

    expect(ofM3()).toHaveLength(0);
  });

  it('matches from scratch after more than 64 writes it never read', () => {
    const reader = publicStateOf();
    const before = reader.get().messages;
    for (let index = 0; index < 70; index++) {
      upsert(makeTextResponse('m1', [`one ${index}`], ['a']));
    }
    const { messages, messageItems } = reader.get();
    const fresh = publicStateOf().get();
    expect(messages).not.toBe(before);
    expect({ messages, messageItems }).toEqual({
      messages: fresh.messages,
      messageItems: fresh.messageItems,
    });
    expect(listed()).toEqual(['m1:one 69', 'm2:two']);
  });
});
