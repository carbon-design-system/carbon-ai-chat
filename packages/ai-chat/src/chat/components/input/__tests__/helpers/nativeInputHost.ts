/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ContextProvider } from '@lit/context';
import { LitElement, nothing } from 'lit';
import type ChatInput from '../../ChatInput';
import { ChatMountState } from '../../../../services/chatMountState';
import { AutocompleteContent } from '../../../../services/autocompleteContent';
import type { ServiceManager } from '../../../../../sdk/services/ServiceManager';
import type { AppStore } from '../../../../../sdk/store/appStore';
import { createIntl } from '../../../../../sdk/utils/i18n';
import { InputActionsService } from '../../../../../sdk/services/InputActionsService';
import { withPublicState } from '../../../../../sdk/__tests__/helpers/store';
import type { AppState } from '../../../../../types/state/AppState';
import { chatMountStateContext } from '../../../../../web-components/shared/chat-mount-state-context';

/** Provides a chat mount state, through Lit context, to views in its shadow root. */
export class TestMountStateProvider extends LitElement {
  readonly provider = new ContextProvider(this, {
    context: chatMountStateContext,
  });
  render() {
    return nothing;
  }
}
if (!customElements.get('test-mount-state-provider')) {
  customElements.define('test-mount-state-provider', TestMountStateProvider);
}

const nativeInputStates = new Set<ChatMountState>();
const nativeInputOwners = new Set<AutocompleteContent>();

/**
 * Builds the service manager stub a native input reads: the store, a
 * formatter, `errorOccurred`, public state and the input actions service.
 * `extra` adds or replaces members.
 */
export function createInputServiceManager(
  store: AppStore<AppState>,
  extra: Record<string, unknown> = {}
) {
  const errorOccurred = vi.fn();
  const manager = withPublicState({
    store,
    intl: createIntl({ locale: 'en', messages: store.getState().languagePack }),
    actions: { errorOccurred },
    ...extra,
  }) as unknown as ServiceManager;
  manager.inputActionsService = new InputActionsService(manager);
  return { manager, errorOccurred };
}

/**
 * Builds what a native input mounts into: a connected mount state over
 * `manager`, a provider in the document, and an autocomplete content owner.
 * Pass `provideState: false` to set the provider's value later. Undo it with
 * {@link disconnectNativeInputHosts}.
 */
export async function mountNativeInputHost(
  manager: ServiceManager,
  { provideState = true }: { provideState?: boolean } = {}
) {
  const state = new ChatMountState(manager, { width: 800, height: 600 });
  state.connect();
  nativeInputStates.add(state);
  const provider = document.createElement(
    'test-mount-state-provider'
  ) as TestMountStateProvider;
  if (provideState) {
    provider.provider.setValue(state);
  }
  document.body.append(provider);
  await provider.updateComplete;
  const owner = new AutocompleteContent(provider);
  owner.connect();
  nativeInputOwners.add(owner);
  return { state, provider, owner };
}

/** Disconnects every owner and mount state that mountNativeInputHost built. */
export function disconnectNativeInputHosts() {
  nativeInputOwners.forEach((owner) => owner.disconnect());
  nativeInputOwners.clear();
  nativeInputStates.forEach((state) => state.disconnect());
  nativeInputStates.clear();
}

/** Lets a native input and the Lit children it renders finish updating. */
export async function flushNativeInput(view: ChatInput) {
  for (let index = 0; index < 5; index += 1) {
    await Promise.resolve();
    await view.updateComplete;
    for (const tag of [
      'cds-aichat-prompt-line',
      'cds-aichat-file-uploads',
      'cds-aichat-input-actions',
    ]) {
      await view.querySelector<LitElement>(tag)?.updateComplete;
    }
  }
}
