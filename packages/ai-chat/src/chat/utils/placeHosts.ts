/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/** Nodes the chat put in an element's light DOM through {@link placeHosts}. */
const placedHosts = new WeakSet<Node>();

/**
 * Inserts `hosts`, in order, after the nodes the chat placed in `wrapper`
 * earlier and ahead of everything else, which belongs to the page. A Lit
 * template that renders into `wrapper` clears only the nodes after its own
 * markers, so hosts placed ahead of them survive its re-renders. Appending
 * would put them after a trailing part's marker, where clearing that part
 * removes them.
 */
export function placeHosts(wrapper: HTMLElement, hosts: HTMLElement[]): void {
  let before = wrapper.firstChild;
  while (before && placedHosts.has(before)) {
    before = before.nextSibling;
  }
  hosts.forEach((host) => {
    placedHosts.add(host);
    wrapper.insertBefore(host, before);
  });
}

/**
 * Where the chat puts the content it renders for a host: one element's light
 * DOM. The chat element whose shadow root holds the app is a separate owner;
 * an outer element can place for it.
 */
export interface HostPlacement {
  /** The element whose light DOM holds the hosts. */
  readonly element: HTMLElement;
  /** Puts `hosts` in `element`'s light DOM, as {@link placeHosts} orders them. */
  place(hosts: HTMLElement[]): void;
  /** Takes `host` out of `element`. A host someone moved elsewhere stays. */
  release(host: HTMLElement): void;
}

/** Places hosts straight into `element`'s light DOM. */
export function lightDomPlacement(element: HTMLElement): HostPlacement {
  return {
    element,
    place: (hosts) => placeHosts(element, hosts),
    release: (host) => {
      if (host.parentNode === element) {
        host.remove();
      }
    },
  };
}
