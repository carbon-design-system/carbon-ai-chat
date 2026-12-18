/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ChatMountState } from '../chatMountState.js';
import { createViewBindings } from '../createViewBindings.js';
import { chatStore } from '../attachChatView.js';
import type { ServiceManager } from '../../../sdk/services/ServiceManager.js';
import { ViewConnection } from '../../../sdk/services/viewBindings.js';
import { viewActions } from '../../state/index.js';
import { makeConfigStore } from '../../__tests__/helpers/chat.js';

// Public snapshots copy items; this pins the binding's identity-preserving handoff.
it('opens the home screen and the history response panel in the store', () => {
  const manager = {
    store: makeConfigStore({ messaging: {} }),
    view: new ViewConnection(),
  } as unknown as ServiceManager;
  const viewState = new ChatMountState(manager, { width: 800, height: 600 });
  const bindings = createViewBindings(viewState);
  manager.view.attach(bindings);
  const adapter = bindings.messaging;
  const store = chatStore(manager);
  store.dispatch(viewActions.setHomeScreenIsOpen(false));
  store.dispatch(viewActions.setResponsePanelIsOpen(false));
  const local = { ui_state: { id: 'local' } } as any;
  adapter.openHomeScreen();
  adapter.openHistoryResponsePanel(local);
  const { responsePanelState } = store.getState().view;
  expect(
    store.getState().view.persistedToBrowserStorage.homeScreenState
      .isHomeScreenOpen
  ).toBe(true);
  expect(responsePanelState.isOpen).toBe(true);
  expect(responsePanelState.localMessageItem).toBe(local);
  expect(responsePanelState.isMessageForInput).toBe(true);
});
