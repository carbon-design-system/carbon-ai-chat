/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ChatViewState } from '../../../src/chat/services/chatViewState';
import { createViewBindings } from '../../../src/chat/services/createViewBindings';
import type { InputFunctions } from '../../../src/chat/utils/inputTypes';
import type { ServiceManager } from '../../../src/shared/services/ServiceManager';
import { ViewConnection } from '../../../src/shared/services/viewBindings';
import actions from '../../../src/shared/store/actions';
import { makeConfigStore } from '../../test_helpers';

/**
 * Attaches the bindings the container builds for a mount to a manager with a
 * real store, and returns their messaging port and the view state that holds
 * the shell's handles.
 */
function bootView() {
  const manager = {
    store: makeConfigStore({ messaging: {} }),
    view: new ViewConnection(),
  } as unknown as ServiceManager;
  const viewState = new ChatViewState(manager, { width: 800, height: 600 });
  const bindings = createViewBindings(viewState);
  manager.view.attach(bindings);
  return { manager, viewState, adapter: bindings.messaging };
}

it('resolves absent and replaced composer handles for each call', () => {
  const { viewState, adapter } = bootView();
  expect(adapter.hasCustomPromptLine()).toBe(false);
  expect(() => adapter.requestComposerFocus()).not.toThrow();
  expect(() => adapter.announceSending()).not.toThrow();
  const first = jest.fn(() => true);
  const second = jest.fn(() => true);
  viewState.setShellHandle('inputComponent', {
    requestFocus: first,
  } as unknown as InputFunctions);
  adapter.requestComposerFocus();
  viewState.setShellHandle('inputComponent', {
    requestFocus: second,
  } as unknown as InputFunctions);
  adapter.requestComposerFocus();
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
  viewState.setShellHandle('inputComponent', undefined);
  adapter.requestComposerFocus();
  expect(second).toHaveBeenCalledTimes(1);
});

it('reads the store on each call to close an open home screen and response panel', () => {
  const { manager, adapter } = bootView();
  const { store } = manager;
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
  const { manager, adapter } = bootView();
  manager.store.dispatch(actions.setHomeScreenIsOpen(false));
  manager.store.dispatch(actions.setResponsePanelIsOpen(false));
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
  const { manager, viewState, adapter } = bootView();
  const sending = manager.store.getState().languagePack.input_sendingMessage;
  expect(sending).toEqual(expect.any(String));
  expect(() => adapter.announceSending()).not.toThrow();
  const first = jest.fn();
  const replacement = jest.fn();
  viewState.setShellHandle('ariaAnnouncer', first);
  adapter.announceSending();
  viewState.setShellHandle('ariaAnnouncer', replacement);
  adapter.announceSending();
  viewState.setShellHandle('ariaAnnouncer', undefined);
  expect(() => adapter.announceSending()).not.toThrow();
  expect(first).toHaveBeenCalledTimes(1);
  expect(first).toHaveBeenCalledWith(sending);
  expect(replacement).toHaveBeenCalledTimes(1);
  expect(replacement).toHaveBeenCalledWith(sending);
});
