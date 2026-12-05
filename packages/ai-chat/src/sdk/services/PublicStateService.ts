/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { BusEventType } from '../../types/events/eventBusTypes';
import { PublicChatState } from '../../types/instance/PublicChatState';
import { ConversationState } from '../../types/state/ConversationState';
import {
  PublicStateProjectionObserver,
  PublicStateSnapshotCache,
  type PublicStateFieldDefinition,
} from '../utils/publicState';
import { errorOnce } from '../utils/miscUtils';
import type { ServiceManager } from './ServiceManager';

type PublicStateListener = () => void;

interface PublicStateListenerRegistration {
  active: boolean;
  listener: PublicStateListener;
}

export class PublicStateService {
  private cache: PublicStateSnapshotCache;
  private currentSnapshot: PublicChatState;
  private currentSnapshotState: ConversationState;
  private publishedState: ConversationState;
  private listeners = new Set<PublicStateListenerRegistration>();
  private queuedStates: ConversationState[] = [];
  private isPublishing = false;
  private unsubscribeStore: () => void;

  constructor(
    private serviceManager: ServiceManager,
    observer?: PublicStateProjectionObserver
  ) {
    this.cache = new PublicStateSnapshotCache(observer);
    this.publishedState = serviceManager.store.getState();
    this.unsubscribeStore = serviceManager.store.subscribe(
      this.handleStoreChange
    );
  }

  /**
   * Adds public fields that another layer builds, such as the view's, after
   * that layer attaches its store partition. The next read includes them.
   */
  addFields(definitions: readonly PublicStateFieldDefinition<never>[]) {
    this.cache.addDefinitions(definitions);
    this.currentSnapshot = undefined;
    this.currentSnapshotState = undefined;
  }

  get = (): PublicChatState => {
    if (this.isPublishing && this.currentSnapshot) {
      return this.currentSnapshot;
    }

    return this.getLive();
  };

  getLive = (): PublicChatState => {
    const state = this.serviceManager.store.getState();
    if (this.currentSnapshot && this.currentSnapshotState === state) {
      return this.currentSnapshot;
    }
    const snapshot = this.snapshotFor(state);
    // Legacy reads can see nested dispatches without replacing the snapshot subscribers are receiving.
    if (!this.isPublishing) {
      this.currentSnapshot = snapshot;
      this.currentSnapshotState = state;
    }
    return snapshot;
  };

  getPublicChatState = this.get;

  subscribe = (listener: PublicStateListener): (() => void) => {
    const registration = { active: true, listener };
    this.listeners.add(registration);
    return () => {
      if (registration.active) {
        registration.active = false;
        this.listeners.delete(registration);
      }
    };
  };

  select = <Selected>(
    selector: (state: PublicChatState) => Selected,
    listener: (value: Selected) => void,
    options?: { isEqual?: (left: Selected, right: Selected) => boolean }
  ): (() => void) => {
    let selected = selector(this.get());
    const isEqual = options?.isEqual ?? Object.is;

    return this.subscribe(() => {
      try {
        const nextSelected = selector(this.get());
        if (!isEqual(selected, nextSelected)) {
          selected = nextSelected;
          listener(nextSelected);
        }
      } catch (error) {
        errorOnce(
          listener,
          'selector',
          'A state selector or comparison function threw, so the chat skipped this update and continued.',
          error
        );
      }
    });
  };

  /**
   * The public item ID (`ChatSDKMessageItem.id`) of the local item with this ID, or `undefined`
   * when the list doesn't draw it. Internal: the prebuilt list keys its per-item view state by
   * this ID, and its renderers still get local items.
   *
   * @param localItemID The local item's ID (`ui_state.id`).
   * @param state The store state to read, the chat's current state by default.
   */
  messageItemIDOf(
    localItemID: string,
    state: ConversationState = this.serviceManager.store.getState()
  ): string | undefined {
    return this.cache.messageItemIDOf(state, localItemID);
  }

  /**
   * The lookup {@link messageItemIDOf} reads: each drawn item's public ID, keyed by the ID of the
   * local item it draws. Internal: the prebuilt list selects it with the view flags it keys, so
   * both come from one state. The same map comes back while the plan of `messageItems` doesn't
   * change.
   *
   * @param state The store state to read, the chat's current state by default.
   */
  messageItemIDsByLocalID(
    state: ConversationState = this.serviceManager.store.getState()
  ): ReadonlyMap<string, string> {
    return this.cache.messageItemIDsByLocalID(state);
  }

  /**
   * The ID of the local item (`ui_state.id`) a public item draws, or `undefined` when the state has
   * no such item. Internal: the prebuilt list draws the items in `messageItems`, and finds the local
   * item behind each one with it.
   *
   * @param itemID The public item ID (`ChatSDKMessageItem.id`).
   * @param state The store state to read, the chat's current state by default.
   */
  localItemIDOf(
    itemID: string,
    state: ConversationState = this.serviceManager.store.getState()
  ): string | undefined {
    return this.cache.localItemIDOf(state, itemID);
  }

  destroy(): void {
    this.unsubscribeStore?.();
    this.listeners.clear();
    this.queuedStates = [];
  }

  private handleStoreChange = (): void => {
    this.queuedStates.push(this.serviceManager.store.getState());
    if (this.isPublishing) {
      return;
    }

    this.isPublishing = true;
    try {
      while (this.queuedStates.length) {
        this.publish(this.queuedStates.shift());
      }
    } finally {
      this.isPublishing = false;
    }
  };

  private publish(nextState: ConversationState): void {
    const previousState = this.publishedState;
    this.publishedState = nextState;

    const eventBus = this.serviceManager.eventBus;
    const hasLegacyListeners = eventBus.hasListeners(BusEventType.STATE_CHANGE);
    if (!this.listeners.size && !hasLegacyListeners) {
      return;
    }
    if (this.cache.haveSamePublicSources(previousState, nextState)) {
      return;
    }

    const previousSnapshot =
      this.currentSnapshot && this.currentSnapshotState === previousState
        ? this.currentSnapshot
        : this.snapshotFor(previousState);
    const nextSnapshot = this.snapshotFor(nextState);
    const listenerRegistrations = [...this.listeners];
    this.currentSnapshot = nextSnapshot;
    this.currentSnapshotState = nextState;

    if (hasLegacyListeners) {
      eventBus.fireSync(
        {
          type: BusEventType.STATE_CHANGE,
          previousState: previousSnapshot,
          newState: nextSnapshot,
        },
        this.serviceManager.instance
      );
    }

    listenerRegistrations.forEach((registration) => {
      if (!registration.active) {
        return;
      }
      try {
        registration.listener();
      } catch (error) {
        errorOnce(
          registration,
          'subscriber',
          'A state subscriber threw, so the chat ignored the error and continued.',
          error
        );
      }
    });
  }

  private snapshotFor(state: ConversationState): PublicChatState {
    if (
      this.currentSnapshot &&
      (this.currentSnapshotState === state ||
        this.cache.haveSamePublicSources(this.currentSnapshotState, state))
    ) {
      return this.currentSnapshot;
    }
    return this.cache.createSnapshot(state);
  }
}
