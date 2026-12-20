/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import { ExtensionHosts } from '../../../src/chat/services/extensionHosts';
import type { PanelName } from '../../../src/chat/utils/panelComposition';
import { viewActions } from '../../../src/chat/state';
import {
  createBaseConfig,
  renderChatAndGetInstanceWithStore,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

describe('AppShellPanels content revision', () => {
  beforeEach(setupBeforeEach);
  afterEach(() => {
    jest.restoreAllMocks();
    setupAfterEach();
  });

  it('keeps an open panel on its content revision when another panel opens', async () => {
    const prepare = jest.spyOn(ExtensionHosts.prototype, 'preparePanelContent');
    const latestRevision = (panel: PanelName) =>
      prepare.mock.calls.filter(([name]) => name === panel).pop()?.[1];
    const { instance, store } = await renderChatAndGetInstanceWithStore({
      ...createBaseConfig(),
      openChatByDefault: true,
    });

    await act(async () => {
      await instance.customPanels.getPanel().open({ title: 'Custom' });
    });
    await waitFor(() => expect(latestRevision('custom')).toBeDefined());
    const revision = latestRevision('custom');

    // Open the citation panel with the citation it already holds, so the only
    // new input to the shell is the requestFocus that follows the open.
    const { citationItem, relatedSearchResult } =
      store.getState().view.viewSourcePanelState;
    act(() => {
      store.dispatch(
        viewActions.setViewSourcePanelIsOpen(
          true,
          citationItem,
          relatedSearchResult
        )
      );
    });
    await waitFor(() => expect(latestRevision('citation')).toBeDefined());

    // Compare by identity: the revision holds React nodes, which Jest's diff
    // printer can't format.
    expect(latestRevision('custom') === revision).toBe(true);
  });
});
