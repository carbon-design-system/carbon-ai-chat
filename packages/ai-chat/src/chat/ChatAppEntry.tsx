/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useEffect, useMemo, useRef } from 'react';
import { ChatContext } from './contexts/ChatContext.js';
import { ServiceManager } from '../sdk/services/ServiceManager.js';
import type { ChatMountState } from './services/chatMountState.js';
import type { ExtensionHosts } from './services/extensionHosts.js';
import { UserDefinedResponsePortalsContainer } from './components/portals/UserDefinedResponsePortalsContainer.js';
import { CustomFooterPortalsContainer } from './components/portals/CustomFooterPortalsContainer.js';
import { CustomRequestFooterPortalsContainer } from './components/portals/CustomRequestFooterPortalsContainer.js';
import { WriteableElementsPortalsContainer } from './components/portals/WriteableElementsPortalsContainer.js';
import { LightDomPortalsContainer } from './components/portals/LightDomPortalsContainer.js';
import { InputNodePortalsContainer } from './components/portals/InputNodePortalsContainer.js';
import { AutocompleteContentAdapter } from './components/input/AutocompleteContentAdapter.js';

import {
  RenderUserDefinedResponse,
  RenderUserDefinedInputNode,
  RenderCustomMessageFooter,
  RenderCustomRequestFooter,
  RenderWriteableElementResponse,
} from '../types/component/ChatContainer.js';
import { ChatInstance } from '../types/instance/ChatInstance.js';
import AppShell from './AppShell.js';

/**
 * What `cds-aichat-container` hands the renderer for one mount. The host's
 * render props ride alongside; the React wrapper supplies its current ones on
 * every render.
 *
 * @internal
 */
interface ChatAppEntryProps {
  serviceManager: ServiceManager;
  viewState: ChatMountState;
  instance: ChatInstance;
  hosts: ExtensionHosts;
  /** False until `onBeforeRender` settles. Nothing renders before then. */
  renderReady: boolean;
  /** True once the store holds the chat's initial view. */
  initialViewReady: boolean;
  /** Called after the commit that renders the initial view. */
  onInitialViewCommitted: () => void;
  renderUserDefinedResponse?: RenderUserDefinedResponse;
  renderUserDefinedInputNode?: RenderUserDefinedInputNode;
  renderCustomMessageFooter?: RenderCustomMessageFooter;
  renderCustomRequestFooter?: RenderCustomRequestFooter;
  /** Removes empty user-defined-response hosts for web-component callbacks. */
  removeEmptyUserDefinedResponseHost?: boolean;
  /** Removes empty custom-message-footer hosts for web-component callbacks. */
  removeEmptyCustomMessageFooterHost?: boolean;
  renderWriteableElements?: RenderWriteableElementResponse;
}

/**
 * Renders retained content and the shell after the container finishes before-render.
 *
 * Re-render boundary (important): the store-driven heavy tree (`AppShell` and
 * everything it renders) must never receive raw host render-props. Hosts that
 * pass live state rebuild those props with new identities on every render, which
 * would break `React.memo(AppShell)` and re-render the whole chat. Instead,
 * `AppShell` gets only `serviceManager`, store-derived values, and stable derived
 * signals computed here (e.g. `writeableElementsPresentKeys`). The raw host
 * render-props (`renderUserDefinedResponse`, `renderCustomMessageFooter`, and the
 * `renderWriteableElements` node map) flow only to their isolated, individually
 * memoized portal siblings of `AppShell` — those re-render independently.
 */
function ChatAppEntry({
  serviceManager,
  viewState,
  instance,
  hosts,
  renderReady,
  initialViewReady,
  onInitialViewCommitted,
  renderUserDefinedResponse,
  renderUserDefinedInputNode,
  renderCustomMessageFooter,
  renderCustomRequestFooter,
  removeEmptyUserDefinedResponseHost,
  removeEmptyCustomMessageFooterHost,
  renderWriteableElements,
}: ChatAppEntryProps) {
  const onInitialViewCommittedRef = useRef(onInitialViewCommitted);
  onInitialViewCommittedRef.current = onInitialViewCommitted;

  useEffect(() => {
    if (initialViewReady) {
      return viewState.whenInitialReactCommitReady(() =>
        onInitialViewCommittedRef.current()
      );
    }
    return undefined;
  }, [initialViewReady, viewState]);

  // Stable signal of which writeable-element slots have content. A host that
  // passes live state typically rebuilds the `renderWriteableElements` map every
  // render with new node *values*; the SET of present keys, however, is stable.
  // AppShell only needs to know which slots to render placeholders for, so we
  // hand it this value-stable string (sorted => order-independent) instead of
  // the churning map. That keeps React.memo(AppShell) intact across host
  // re-renders; the live nodes still flow to WriteableElementsPortalsContainer
  // below. `undefined` (host omitted the map) preserves "render all" back-compat.
  // A space separator is safe: writeable-element slot names are identifiers.
  const writeableElementsPresentKeys = useMemo(
    () =>
      renderWriteableElements
        ? Object.entries(renderWriteableElements)
            .filter(([, node]) => node != null)
            .map(([key]) => key)
            .sort()
            .join(' ')
        : undefined,
    [renderWriteableElements]
  );

  if (!renderReady) {
    return null;
  }

  return (
    <ChatContext.Provider value={viewState}>
      {/* The extension adapters come first: their layout effects attach
          the hosts before the shell's own layout effects measure. */}
      {renderUserDefinedResponse && (
        <UserDefinedResponsePortalsContainer
          chatInstance={instance}
          renderUserDefinedResponse={renderUserDefinedResponse}
          removeEmptyHost={removeEmptyUserDefinedResponseHost}
          hosts={hosts}
        />
      )}

      {renderCustomMessageFooter && (
        <CustomFooterPortalsContainer
          chatInstance={instance}
          renderCustomMessageFooter={renderCustomMessageFooter}
          removeEmptyHost={removeEmptyCustomMessageFooterHost}
          hosts={hosts}
        />
      )}

      {renderCustomRequestFooter && (
        <CustomRequestFooterPortalsContainer
          chatInstance={instance}
          renderCustomRequestFooter={renderCustomRequestFooter}
          hosts={hosts}
        />
      )}

      {renderWriteableElements && (
        <WriteableElementsPortalsContainer
          chatInstance={instance}
          renderResponseMap={renderWriteableElements}
        />
      )}

      <LightDomPortalsContainer hosts={hosts} />
      <AutocompleteContentAdapter contentOwner={hosts.autocompleteContent} />

      <AppShell
        serviceManager={serviceManager}
        hosts={hosts}
        hostElement={viewState.customHostElement}
        writeableElementsPresentKeys={writeableElementsPresentKeys}
      />

      {/* After the shell: inline input-node hosts mount into targets the
          sent bubbles register. */}
      {renderUserDefinedInputNode && (
        <InputNodePortalsContainer
          chatInstance={instance}
          renderUserDefinedInputNode={renderUserDefinedInputNode}
          hosts={hosts}
        />
      )}
    </ChatContext.Provider>
  );
}

export { ChatAppEntry };
/** @internal */
export type { ChatAppEntryProps };
