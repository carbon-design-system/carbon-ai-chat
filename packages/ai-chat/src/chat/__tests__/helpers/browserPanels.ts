/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Mounts the chat through each host for the panel browser tests. A React or
 * element host floats, fills a sized sidebar element as a page's sidebar
 * does, or takes the public phone layout. Every mount opens the main window
 * with no welcome request.
 */

import { act } from '@testing-library/react';

import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';

import floatLayoutCss from '../../../globals/scss/_chat-float-layout.scss';
import phoneLayoutCss from '../../../globals/scss/_chat-phone-layout.scss';
import type { ChatInstance } from '../../../types/instance/ChatInstance.js';
import type { PublicConfig } from '../../../types/config/PublicConfig.js';
import {
  contractChat,
  contractCustomElementChat,
  contractElement,
} from './contract/index.js';

export type HostFramework = 'react' | 'web-component';
export type HostLayout = 'float' | 'sidebar' | 'phone';

/** The class that sizes a sidebar host: 360px wide and the page's height. */
const SIDEBAR_CLASS = 'panel-port-sidebar';

/** The classes a page adds to an open chat in the phone layout. */
export const PHONE_CLASSES = 'cds-aichat-float--open cds-aichat-fullscreen';

/** The public layout stylesheets, compiled as the build compiles them. */
export const LAYOUT_STYLESHEETS = {
  float: floatLayoutCss as string,
  phone: phoneLayoutCss as string,
};

/**
 * Puts each stylesheet in a `<style>` at the end of the page's head, in the
 * given order, replacing an earlier one with the same id. So the last one
 * given wins a tie in specificity.
 */
export function setPageStylesheets(sheets: [id: string, css: string][]) {
  sheets.forEach(([id, css]) => {
    document.getElementById(id)?.remove();
    const style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    document.head.appendChild(style);
  });
}

/** Adds the float and phone stylesheets once, float first, as a page would. */
function ensurePhoneStylesheets() {
  if (!document.getElementById('phone-layout')) {
    setPageStylesheets([
      ['float-layout', LAYOUT_STYLESHEETS.float],
      ['phone-layout', LAYOUT_STYLESHEETS.phone],
    ]);
  }
}

function ensureSidebarStyle() {
  if (document.getElementById(SIDEBAR_CLASS)) {
    return;
  }
  const style = document.createElement('style');
  style.id = SIDEBAR_CLASS;
  style.textContent = `.${SIDEBAR_CLASS} { position: fixed; inset-block: 0; inset-inline-end: 0; width: 360px; height: 100%; }`;
  document.head.appendChild(style);
}

export interface PanelHost {
  instance: ChatInstance;
  /** The `cds-aichat-container` that renders the chat. */
  container: HTMLElement;
  /**
   * The element whose light DOM holds the host's content: the container
   * itself on the page, or the `cds-aichat` whose shadow root holds it.
   */
  slotHost: HTMLElement;
  /** That container's shadow root, where the chat's shell renders. */
  root: ShadowRoot;
  /** Changes the host's config, as a page does through props or properties. */
  update: (config: Partial<PublicConfig>) => Promise<void>;
  /**
   * Replaces the classes on a `sidebar` or `phone` host's element, as a page
   * does. Later `update()` calls keep them.
   */
  setClassName: (className: string) => Promise<void>;
  /** Removes the host. */
  unmount: () => Promise<void>;
}

/**
 * Mounts one host. `react` uses `ChatContainer` (float) or `Chat` (sidebar
 * and phone); `web-component` uses `cds-aichat-container` (float) or
 * `cds-aichat` (sidebar and phone). `className` replaces the classes a
 * `sidebar` or `phone` host's element gets by default.
 */
export async function mountPanelHost(
  framework: HostFramework,
  layout: HostLayout,
  config: Partial<PublicConfig> = {},
  { className }: { className?: string } = {}
): Promise<PanelHost> {
  const props = {
    openChatByDefault: true,
    ...config,
    messaging: { skipWelcome: true, ...config.messaging },
  };
  if (layout === 'sidebar' && className === undefined) {
    ensureSidebarStyle();
  }
  if (layout === 'phone') {
    ensurePhoneStylesheets();
  }
  let hostClass =
    className ?? (layout === 'phone' ? PHONE_CLASSES : SIDEBAR_CLASS);
  let instance: ChatInstance;
  let remove: () => void;
  let update: PanelHost['update'];
  let setClassName: PanelHost['setClassName'];
  if (framework === 'react') {
    let current: Partial<PublicConfig> = props;
    const withClass = () =>
      layout === 'float' ? current : { ...current, className: hostClass };
    const mount =
      layout === 'float'
        ? await contractChat(current)
        : await contractCustomElementChat(withClass());
    instance = mount.instance;
    remove = mount.unmount;
    update = async (next) => {
      current = { ...current, ...next };
      await mount.rerender(withClass());
    };
    setClassName = async (next) => {
      hostClass = next;
      await mount.rerender(withClass());
    };
  } else {
    const mount = await contractElement(
      layout === 'float' ? 'cds-aichat-container' : 'cds-aichat',
      {
        properties: props,
        attributes: layout === 'float' ? {} : { class: hostClass },
      }
    );
    instance = mount.instance;
    remove = mount.remove;
    update = async (next) => {
      await act(async () => {
        Object.assign(mount.element, next);
      });
    };
    setClassName = async (next) => {
      await act(async () => {
        mount.element.className = next;
      });
    };
  }
  const container = deepQuerySelector(
    document,
    'cds-aichat-container'
  ) as HTMLElement;
  const outer = container.getRootNode();
  return {
    instance,
    container,
    slotHost:
      outer instanceof ShadowRoot ? (outer.host as HTMLElement) : container,
    root: container.shadowRoot,
    update,
    setClassName,
    unmount: async () => {
      await act(async () => remove());
    },
  };
}

/**
 * The slot in `root` that shows `node`, following the forwarding slots an
 * outer `cds-aichat` adds.
 */
export function appSlot(node: Element, root: Node): HTMLSlotElement | null {
  let slot = node.assignedSlot;
  while (slot && slot.getRootNode() !== root) {
    slot = slot.assignedSlot;
  }
  return slot;
}

/** The first match for `selector`, searching through open shadow roots. */
export function deep<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document
): T | null {
  return deepQuerySelector(root as Element, selector) as T | null;
}

/** Every match for `selector`, searching through open shadow roots. */
export function deepAll<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document
): T[] {
  const found: T[] = [];
  const visit = (node: ParentNode) => {
    found.push(...Array.from(node.querySelectorAll<T>(selector)));
    node.querySelectorAll('*').forEach((element) => {
      if (element.shadowRoot) {
        visit(element.shadowRoot);
      }
    });
  };
  visit(root);
  return found;
}

/**
 * Whether a user sees `element`, as Playwright's `toBeVisible` decides: it
 * renders in the flat tree with a non-empty box and isn't
 * `visibility: hidden`.
 */
export function isVisible(element: Element | null): boolean {
  if (!element?.isConnected) {
    return false;
  }
  const box = element.getBoundingClientRect();
  return (
    box.width > 0 &&
    box.height > 0 &&
    element.checkVisibility({ visibilityProperty: true })
  );
}

/** The focused element, looking through open shadow roots. */
export function deepActive(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}
