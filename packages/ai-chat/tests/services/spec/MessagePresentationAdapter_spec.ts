/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createMessagePresentationAdapter } from '../../../src/shared/services/loadServices';
import { ChatInstanceService } from '../../../src/shared/services/ChatInstanceService';
import type { ServiceManager } from '../../../src/shared/services/ServiceManager';
import actions from '../../../src/shared/store/actions';
import { makeConfigStore } from '../../test_helpers';

/** A manager with a real store and no view handles yet. */
function managerWithStore() {
  return { store: makeConfigStore({ messaging: {} }) } as ServiceManager;
}

it('resolves absent and replaced composer handles for each call', () => {
  const manager = managerWithStore();
  const adapter = createMessagePresentationAdapter(manager);
  expect(adapter.hasCustomPromptLine()).toBe(false);
  expect(() => adapter.requestComposerFocus()).not.toThrow();
  expect(() => adapter.announceSending()).not.toThrow();
  const first = jest.fn(() => true);
  const second = jest.fn(() => true);
  manager.inputComponent = {
    requestFocus: first,
  } as unknown as ServiceManager['inputComponent'];
  adapter.requestComposerFocus();
  manager.inputComponent = {
    requestFocus: second,
  } as unknown as ServiceManager['inputComponent'];
  adapter.requestComposerFocus();
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
  manager.inputComponent = undefined;
  adapter.requestComposerFocus();
  expect(second).toHaveBeenCalledTimes(1);
});

it('reads the store on each call to close an open home screen and response panel', () => {
  const manager = managerWithStore();
  const { store } = manager;
  const adapter = createMessagePresentationAdapter(manager);
  const homeOpen = () =>
    store.getState().persistedToBrowserStorage.homeScreenState.isHomeScreenOpen;
  const responseOpen = () => store.getState().responsePanelState.isOpen;
  store.dispatch(actions.setHomeScreenIsOpen(true));
  store.dispatch(actions.setResponsePanelIsOpen(true));
  adapter.closeHomeScreenIfOpen();
  expect(homeOpen()).toBe(false);
  expect(responseOpen()).toBe(true);
  adapter.closeResponsePanelIfOpen();
  expect(responseOpen()).toBe(false);
  adapter.closeHomeScreenIfOpen();
  adapter.closeResponsePanelIfOpen();
  expect(homeOpen()).toBe(false);
  expect(responseOpen()).toBe(false);
  store.dispatch(actions.setHomeScreenIsOpen(true));
  adapter.closeHomeScreen();
  expect(homeOpen()).toBe(false);
});

it('opens the home screen and the history response panel in the store', () => {
  const manager = managerWithStore();
  manager.actions = new ChatInstanceService(manager);
  manager.store.dispatch(actions.setHomeScreenIsOpen(false));
  manager.store.dispatch(actions.setResponsePanelIsOpen(false));
  const adapter = createMessagePresentationAdapter(manager);
  const local = { ui_state: { id: 'local' } } as any;
  adapter.openHomeScreen();
  adapter.openHistoryResponsePanel(local);
  const { responsePanelState } = manager.store.getState();
  expect(
    manager.store.getState().persistedToBrowserStorage.homeScreenState
      .isHomeScreenOpen
  ).toBe(true);
  expect(responsePanelState.isOpen).toBe(true);
  expect(responsePanelState.localMessageItem).toBe(local);
  expect(responsePanelState.isMessageForInput).toBe(true);
});

it('announces the sending string to the current announcer and tolerates its removal', () => {
  const manager = managerWithStore();
  const adapter = createMessagePresentationAdapter(manager);
  const sending = manager.store.getState().languagePack.input_sendingMessage;
  expect(sending).toEqual(expect.any(String));
  expect(() => adapter.announceSending()).not.toThrow();
  const first = jest.fn();
  const replacement = jest.fn();
  manager.ariaAnnouncer = first;
  adapter.announceSending();
  manager.ariaAnnouncer = replacement;
  adapter.announceSending();
  manager.ariaAnnouncer = undefined;
  expect(() => adapter.announceSending()).not.toThrow();
  expect(first).toHaveBeenCalledTimes(1);
  expect(first).toHaveBeenCalledWith(sending);
  expect(replacement).toHaveBeenCalledTimes(1);
  expect(replacement).toHaveBeenCalledWith(sending);
});
