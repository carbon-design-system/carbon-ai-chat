/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import actions from '../../../src/chat/store/actions';
import {
  createBaseConfig,
  getChatShadowRoot,
  renderChatAndGetInstance,
  renderChatAndGetInstanceWithStore,
  setupBeforeEach,
  setupAfterEach,
} from '../../test_helpers';

describe('ChatInstance.updateCatastrophicErrorPanel', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it('should have updateCatastrophicErrorPanel method available', async () => {
    const config = createBaseConfig();
    const instance = await renderChatAndGetInstance(config);

    expect(typeof instance.updateCatastrophicErrorPanel).toBe('function');
  });

  it('should execute without throwing any errors', async () => {
    const config = createBaseConfig();
    const instance = await renderChatAndGetInstance(config);

    expect(() =>
      instance.updateCatastrophicErrorPanel({ isOpen: false })
    ).not.toThrow();
  });

  it('should set catastrophicErrorType in app state to true when opening panel for the first time', async () => {
    const config = createBaseConfig();
    const { instance, store } = await renderChatAndGetInstanceWithStore(config);

    // Test catastrophicErrorType is initially undefined
    let state = store.getState();
    expect(state.catastrophicErrorType).toBe(undefined);

    // Test catastrophicErrorType is set to true after opening panel with updateCatastrophicErrorPanel()
    instance.updateCatastrophicErrorPanel({ isOpen: true });
    state = store.getState();
    expect(state.catastrophicErrorType).toBe(true);
  });

  it('should not set catastrophicErrorType in app state to true if not opening panel', async () => {
    const config = createBaseConfig();
    const { instance, store } = await renderChatAndGetInstanceWithStore(config);

    // Test catastrophicErrorType is initially undefined
    let state = store.getState();
    expect(state.catastrophicErrorType).toBe(undefined);

    // Test catastrophicErrorType is still undefined after calling updateCatastrophicErrorPanel() without setting isOpen to true
    instance.updateCatastrophicErrorPanel({
      isOpen: false,
      title: 'Custom title',
      bodyText: 'Custom body text',
    });
    state = store.getState();
    expect(state.catastrophicErrorType).toBe(undefined);
  });

  it('should correctly set custom title and body text on panel', async () => {
    const config = createBaseConfig();
    const { instance, store } = await renderChatAndGetInstanceWithStore(config);

    instance.updateCatastrophicErrorPanel({
      isOpen: true,
      title: 'Custom title',
      bodyText: 'Custom body text',
    });
    const state = store.getState();
    expect(state.catastrophicErrorPanelState.title).toBe('Custom title');
    expect(state.catastrophicErrorPanelState.bodyText).toBe('Custom body text');
  });

  it('clears catastrophicErrorType when it closes the panel it opened, so the loading panel can show', async () => {
    // Earlier tests persist a launcher view, which would override openChatByDefault.
    window.sessionStorage.clear();
    const config = createBaseConfig();
    config.openChatByDefault = true;
    const { instance, store } = await renderChatAndGetInstanceWithStore(config);

    act(() => {
      instance.updateCatastrophicErrorPanel({ isOpen: true });
    });
    act(() => {
      instance.updateCatastrophicErrorPanel({ isOpen: false });
    });
    expect(store.getState().catastrophicErrorType).toBe(undefined);

    act(() => {
      instance.updateIsChatLoadingCounter('increase');
    });
    // The panel doesn't reflect its label to an attribute, so match the property.
    await waitFor(() => {
      const loadingPanel = Array.from(
        getChatShadowRoot().querySelectorAll<
          HTMLElement & { panelAriaLabel: string; open: boolean }
        >('cds-aichat-panel')
      ).find((panel) => panel.panelAriaLabel === 'Loading panel');
      expect(loadingPanel?.open).toBe(true);
    });
  });

  it('keeps a catastrophicErrorType that a render crash set', async () => {
    const config = createBaseConfig();
    const { instance, store } = await renderChatAndGetInstanceWithStore(config);

    act(() => {
      store.dispatch(actions.setAppStateValue('catastrophicErrorType', true));
    });
    act(() => {
      instance.updateCatastrophicErrorPanel({ isOpen: false });
    });
    expect(store.getState().catastrophicErrorType).toBe(true);

    act(() => {
      instance.updateCatastrophicErrorPanel({ isOpen: true });
    });
    act(() => {
      instance.updateCatastrophicErrorPanel({ isOpen: false });
    });
    expect(store.getState().catastrophicErrorType).toBe(true);
  });
});
