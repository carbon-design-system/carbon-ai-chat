/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ComponentType } from 'react';

import type { ChatAppEntryProps } from '../../chat/ChatAppEntry.js';
import { resolvablePromise } from '../../sdk/utils/resolvablePromise.js';

/**
 * Private seam between `cds-aichat-container` and whatever renders the React
 * app into it. The public web-component entry installs a standalone renderer
 * that owns a React root; the React wrappers pass their own renderer, which
 * portals the app from the host application's tree.
 */

/**
 * A live mount of the app into one target element.
 *
 * @internal
 */
interface ChatRenderMount {
  /** `App` is the chat app, loaded by the container with its services. */
  render(
    App: ComponentType<ChatAppEntryProps>,
    inputs: ChatAppEntryProps
  ): void;
  unmount(): void;
}

/** @internal */
interface ChatRenderer {
  mount(target: HTMLElement): ChatRenderMount;
}

/**
 * Marks a `cds-aichat` that the React `Chat` renders, on the server as well as
 * in a browser. Server markup upgrades as soon as the element is defined,
 * before React hydrates and supplies its renderer, so a marked element waits
 * for that renderer instead of booting with the default one.
 */
const REACT_HOST_ATTRIBUTE = 'data-cds-aichat-react-host';

let defaultRenderer: ChatRenderer | undefined;
const defaultRendererReady = resolvablePromise<ChatRenderer>();

/** Called once by the public web-component entry. The first install wins. */
function installDefaultRenderer(renderer: ChatRenderer) {
  if (!defaultRenderer) {
    defaultRenderer = renderer;
    defaultRendererReady.doResolve(renderer);
  }
}

function getDefaultRenderer(): ChatRenderer | undefined {
  return defaultRenderer;
}

/** Settles when a default renderer is installed, for hosts connected before that. */
function whenDefaultRenderer(): Promise<ChatRenderer> {
  return defaultRendererReady;
}

export {
  getDefaultRenderer,
  installDefaultRenderer,
  REACT_HOST_ATTRIBUTE,
  whenDefaultRenderer,
};
/** @internal */
export type { ChatRenderer, ChatRenderMount };
