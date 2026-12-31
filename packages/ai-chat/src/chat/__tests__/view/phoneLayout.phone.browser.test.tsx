/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { waitFor } from '@testing-library/react';

import sidebarLayoutCss from '../../../globals/scss/_chat-sidebar-layout.scss';
import { CornersType } from '../../../types/config/CornersType.js';
import { contractSetup } from '../helpers/contract/index.js';
import {
  deep,
  deepAll,
  LAYOUT_STYLESHEETS,
  mountPanelHost,
  setPageStylesheets,
  type HostFramework,
} from '../helpers/browserPanels.js';

// This file runs in the phone browser instances, which load the page with a
// phone's user agent and screen. The page, not the chat, applies the phone
// layout: it adds the public phone stylesheet and the cds-aichat-fullscreen
// class, and the chat adds no device class of its own.

const DEVICE_CLASSES =
  '.cds-aichat--is-phone, .cds-aichat--is-phone-portrait-mode, .cds-aichat--container-disable-mobile-enhancements, .cds-aichat-float--mobile';

const FRAMEWORKS: HostFramework[] = ['react', 'web-component'];

/** Expects `element` to fill the viewport less 2px on each side. */
function expectFullscreen(element: Element) {
  const box = element.getBoundingClientRect();
  expect(Math.abs(box.left - 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.top - 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.width - (window.innerWidth - 4))).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - (window.innerHeight - 4))).toBeLessThanOrEqual(
    1
  );
}

/** Expects `inner` to cover `outer`, within a pixel on each edge. */
function expectSameBox(inner: Element, outer: Element) {
  const a = inner.getBoundingClientRect();
  const b = outer.getBoundingClientRect();
  for (const edge of ['top', 'left', 'width', 'height'] as const) {
    expect(Math.abs(a[edge] - b[edge])).toBeLessThanOrEqual(1);
  }
}

/** The shell's inner frame, where the corner manager writes the radii. */
function shellFrame(): HTMLElement | null {
  return (
    deep('cds-aichat-shell')?.shadowRoot?.querySelector<HTMLElement>(
      '.shell'
    ) ?? null
  );
}

function startStartRadius(): string {
  return getComputedStyle(shellFrame()).borderStartStartRadius;
}

describe('phone layout', () => {
  contractSetup();
  afterEach(() => {
    document.documentElement.removeAttribute('style');
    document.getElementById('sidebar-layout')?.remove();
    // Put the float and phone stylesheets back in the order a page loads them.
    setPageStylesheets([
      ['float-layout', LAYOUT_STYLESHEETS.float],
      ['phone-layout', LAYOUT_STYLESHEETS.phone],
    ]);
  });

  for (const framework of FRAMEWORKS) {
    it(`${framework} fills the viewport with the phone classes, whatever the host's tokens or the stylesheet order`, async () => {
      const host = await mountPanelHost(framework, 'phone');
      const element = host.slotHost;
      expectFullscreen(element);

      // Host limits don't shrink the window.
      const page = document.documentElement.style;
      page.setProperty('--cds-aichat-width', '200px');
      page.setProperty('--cds-aichat-max-height', '300px');
      page.setProperty('--cds-aichat-min-height', '900px');
      page.setProperty('--cds-aichat-bottom-position', '100px');
      expectFullscreen(element);

      // The phone class wins over the float class whichever loads last.
      setPageStylesheets([
        ['phone-layout', LAYOUT_STYLESHEETS.phone],
        ['float-layout', LAYOUT_STYLESHEETS.float],
      ]);
      expectFullscreen(element);

      // A host's own rule still wins.
      element.style.blockSize = '400px';
      expect(element.getBoundingClientRect().height).toBe(400);
      element.style.blockSize = '';

      // The class alone sizes the host, and the shell fills it.
      await host.setClassName('cds-aichat-fullscreen');
      expectFullscreen(element);
      await waitFor(() => expectSameBox(deep('cds-aichat-shell'), element));

      // Beside the closed float class, the window stays hidden.
      await host.setClassName('cds-aichat-float--close cds-aichat-fullscreen');
      expect(getComputedStyle(element).display).toBe('none');
      await host.unmount();
    });

    it(`${framework} full screen wins over the sidebar classes`, async () => {
      setPageStylesheets([
        ['phone-layout', LAYOUT_STYLESHEETS.phone],
        ['sidebar-layout', sidebarLayoutCss as string],
      ]);
      const host = await mountPanelHost(
        framework,
        'sidebar',
        {},
        { className: 'cds-aichat-sidebar cds-aichat-fullscreen' }
      );
      const element = host.slotHost;
      expectFullscreen(element);

      setPageStylesheets([['phone-layout', LAYOUT_STYLESHEETS.phone]]);
      expectFullscreen(element);

      await host.setClassName(
        'cds-aichat-sidebar cds-aichat-sidebar--closing cds-aichat-fullscreen'
      );
      expectFullscreen(element);

      // The class pins the position and size, so toggling the closing class
      // starts no transition and fires no transitionend.
      let transitions = 0;
      const count = (event: Event) => {
        if (event.target === element) {
          transitions += 1;
        }
      };
      element.addEventListener('transitionend', count);
      element.addEventListener('transitionrun', count);
      await host.setClassName('cds-aichat-sidebar cds-aichat-fullscreen');
      await new Promise((resolve) => setTimeout(resolve, 500));
      await host.setClassName(
        'cds-aichat-sidebar cds-aichat-sidebar--closing cds-aichat-fullscreen'
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
      element.removeEventListener('transitionend', count);
      element.removeEventListener('transitionrun', count);
      expect(transitions).toBe(0);

      // The closed sidebar class still hides the window.
      await host.setClassName(
        'cds-aichat-sidebar cds-aichat-sidebar--closed cds-aichat-fullscreen'
      );
      expect(getComputedStyle(element).visibility).toBe('hidden');
      await host.unmount();
    });

    it(`${framework} renders no device class, and its corners follow layout.corners`, async () => {
      const host = await mountPanelHost(framework, 'phone');
      await waitFor(() => expect(shellFrame()).not.toBeNull());
      expect(deepAll(DEVICE_CLASSES)).toHaveLength(0);

      await waitFor(() => expect(startStartRadius()).not.toBe('0px'));
      await host.update({ layout: { corners: CornersType.SQUARE } });
      await waitFor(() => expect(startStartRadius()).toBe('0px'));
      await host.update({ layout: { corners: CornersType.ROUND } });
      await waitFor(() => expect(startStartRadius()).not.toBe('0px'));
      await host.unmount();
    });

    it(`${framework} sidebar host keeps the box its page gives it`, async () => {
      const host = await mountPanelHost(framework, 'sidebar');
      await waitFor(() =>
        expectSameBox(deep('cds-aichat-shell'), host.slotHost)
      );
      await host.unmount();
    });

    // The float pair goes away in 2.0.0; until then it renders no device
    // class either.
    it(`${framework} float pair renders no device class`, async () => {
      const host = await mountPanelHost(framework, 'float');
      await waitFor(() => expect(shellFrame()).not.toBeNull());
      expect(deepAll(DEVICE_CLASSES)).toHaveLength(0);
      await host.unmount();
    });
  }
});
