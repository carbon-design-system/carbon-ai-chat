/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../../aichat-shell/index.js';

import { expect, fixture, html, oneEvent } from '@open-wc/testing';
import CDSAIChatPanel from '../src/panel.js';
import { PanelManager } from '../src/panel-manager.js';
import { getDeepActiveElement } from '../../../globals/utils/focus-utils.js';
import { emulateMedia } from '../../../__tests__/browser/input.js';

const settle = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );

describe('Panel focus with Lit lifecycle events', () => {
  let manager: PanelManager;
  let trigger: HTMLButtonElement;
  let outside: HTMLButtonElement;
  let lower: CDSAIChatPanel;
  let higher: CDSAIChatPanel;
  let lowerAction: HTMLButtonElement;
  let higherAction: HTMLButtonElement;
  let reactivations: boolean[];

  beforeEach(async () => {
    const host = await fixture<HTMLDivElement>(html`
      <div>
        <button slot="messages">Open panel</button>
        <button slot="outside">Outside</button>
        <div slot="panels">
          <cds-aichat-panel
            ><button slot="body">Lower action</button></cds-aichat-panel
          >
          <cds-aichat-panel priority="10"
            ><button slot="body">Higher action</button></cds-aichat-panel
          >
        </div>
      </div>
    `);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML =
      '<div style="position: relative; width: 400px; height: 400px"><div data-panel-slot="messages"><slot name="messages"></slot></div><slot name="panels"></slot></div><slot name="outside"></slot>';
    trigger = host.querySelector('[slot="messages"]')!;
    outside = host.querySelector('[slot="outside"]')!;
    [lower, higher] = Array.from(
      host.querySelectorAll<CDSAIChatPanel>('cds-aichat-panel')
    );
    lowerAction = lower.querySelector('button')!;
    higherAction = higher.querySelector('button')!;
    reactivations = [];
    lower.addEventListener(
      'openend',
      (event: CustomEvent<{ isReactivation: boolean }>) => {
        reactivations.push(event.detail.isReactivation);
        if (!event.detail.isReactivation) {
          lowerAction.focus();
        }
      }
    );
    higher.addEventListener(
      'openend',
      (event: CustomEvent<{ isReactivation: boolean }>) => {
        if (!event.detail.isReactivation) {
          higherAction.focus();
        }
      }
    );
    manager = new PanelManager(
      root.querySelector('slot[name="panels"]')!,
      root.querySelector('div')!
    );
    manager.connect();
    trigger.focus();
    lower.open = true;
    await lower.updateComplete;
    await settle();
    expect(getDeepActiveElement()).to.equal(lowerAction);
    higher.open = true;
    await higher.updateComplete;
    await settle();
    expect(getDeepActiveElement()).to.equal(higherAction);
  });

  afterEach(() => manager.disconnect());

  it('keeps outside focus when an asynchronous close reveals the lower panel', async () => {
    outside.focus();
    await new Promise<void>((resolve) =>
      setTimeout(() => {
        higher.open = false;
        resolve();
      })
    );
    await higher.updateComplete;
    await settle();
    expect(reactivations).to.deep.equal([false, true]);
    expect(getDeepActiveElement()).to.equal(outside);
  });

  it('restores each trigger as the focused panels close', async () => {
    higher.open = false;
    await higher.updateComplete;
    await settle();
    expect(getDeepActiveElement()).to.equal(lowerAction);
    lower.open = false;
    await lower.updateComplete;
    await settle();
    expect(getDeepActiveElement()).to.equal(trigger);
  });

  it('focuses a remaining action when the lower panel trigger becomes disabled', async () => {
    lowerAction.disabled = true;
    const fallback = document.createElement('button');
    fallback.slot = 'body';
    fallback.textContent = 'Remaining action';
    lower.append(fallback);
    higher.open = false;
    await higher.updateComplete;
    await settle();
    expect(getDeepActiveElement()).to.equal(fallback);
  });

  it('focuses the remaining dialog when its trigger was its only control', async () => {
    lowerAction.remove();
    higher.open = false;
    await higher.updateComplete;
    await settle();
    const dialog =
      lower.shadowRoot!.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(getDeepActiveElement()).to.equal(dialog);
    expect(dialog.tabIndex).to.equal(-1);
  });
});

describe('Shell focus on a first open', () => {
  const modes = [
    { name: 'with an open animation', reducedMotion: 'no-preference' },
    { name: 'under reduced motion', reducedMotion: 'reduce' },
  ] as const;

  for (const mode of modes) {
    describe(mode.name, () => {
      let manager: PanelManager;
      let trigger: HTMLButtonElement;
      let lower: CDSAIChatPanel;
      let cover: CDSAIChatPanel;
      let lowerFirst: HTMLButtonElement;
      let lowerSecond: HTMLButtonElement;

      beforeEach(async () => {
        await emulateMedia({ reducedMotion: mode.reducedMotion });
        const host = await fixture<HTMLDivElement>(html`
          <div>
            <button slot="messages">Open panel</button>
            <div slot="panels">
              <cds-aichat-panel animation-on-open="fade-in"
                ><button slot="body">First action</button
                ><button slot="body">Second action</button></cds-aichat-panel
              >
              <cds-aichat-panel priority="10" animation-on-open="fade-in"
                ><div slot="body">Loading</div></cds-aichat-panel
              >
            </div>
          </div>
        `);
        const root = host.attachShadow({ mode: 'open' });
        root.innerHTML =
          '<div style="position: relative; width: 400px; height: 400px"><div data-panel-slot="messages"><slot name="messages"></slot></div><slot name="panels"></slot></div>';
        trigger = host.querySelector('[slot="messages"]')!;
        [lower, cover] = Array.from(
          host.querySelectorAll<CDSAIChatPanel>('cds-aichat-panel')
        );
        [lowerFirst, lowerSecond] = Array.from(
          lower.querySelectorAll('button')
        );
        manager = new PanelManager(
          root.querySelector('slot[name="panels"]')!,
          root.querySelector('div')!
        );
        manager.connect();
      });

      afterEach(async () => {
        manager.disconnect();
        await emulateMedia({ reducedMotion: null });
      });

      async function open(panel: CDSAIChatPanel, value = true) {
        const done = oneEvent(panel, value ? 'openend' : 'closeend');
        panel.open = value;
        await panel.updateComplete;
        await done;
        await settle();
      }

      /** Closes the cover and waits for the lower panel to show again. */
      async function uncover() {
        const shown = oneEvent(lower, 'openend');
        cover.open = false;
        const event = await shown;
        await settle();
        return event;
      }

      it('focuses the first control when the application sets none', async () => {
        trigger.focus();
        await open(lower);
        expect(getDeepActiveElement()).to.equal(lowerFirst);
      });

      it('moves focus into the panel as it covers the focused control, never to the page', async () => {
        trigger.focus();
        let toPage = 0;
        const onFocusOut = (event: FocusEvent) => {
          if (!event.relatedTarget) {
            toPage += 1;
          }
        };
        document.addEventListener('focusout', onFocusOut, true);
        try {
          await open(lower);
        } finally {
          document.removeEventListener('focusout', onFocusOut, true);
        }
        expect(toPage).to.equal(0);
        expect(getDeepActiveElement()).to.equal(lowerFirst);
      });

      it('keeps the control the application focuses in its openend handler', async () => {
        lower.addEventListener('openend', () => lowerSecond.focus());
        trigger.focus();
        await open(lower);
        expect(getDeepActiveElement()).to.equal(lowerSecond);
      });

      it('keeps the control the application focuses a frame after openend', async () => {
        lower.addEventListener('openend', () =>
          requestAnimationFrame(() => lowerSecond.focus())
        );
        trigger.focus();
        await open(lower);
        expect(getDeepActiveElement()).to.equal(lowerSecond);
      });

      it('moves nothing when nothing had focus before the open', async () => {
        (document.activeElement as HTMLElement | null)?.blur();
        await open(lower);
        expect(getDeepActiveElement()).to.equal(document.body);
      });

      it('focuses a cover with no controls, and its close restores the covered control', async () => {
        trigger.focus();
        await open(lower);
        lowerSecond.focus();
        await open(cover);
        const dialog =
          cover.shadowRoot!.querySelector<HTMLElement>('[role="dialog"]')!;
        expect(getDeepActiveElement()).to.equal(dialog);
        await uncover();
        expect(getDeepActiveElement()).to.equal(lowerSecond);
      });

      it('restores the covered control, not the first one, when a cover that held focus closes', async () => {
        const coverAction = document.createElement('button');
        coverAction.slot = 'body';
        coverAction.textContent = 'Cover action';
        cover.append(coverAction);
        trigger.focus();
        await open(lower);
        lowerSecond.focus();
        await open(cover);
        expect(getDeepActiveElement()).to.equal(coverAction);
        expect((await uncover()).detail.isReactivation).to.equal(true);
        expect(getDeepActiveElement()).to.equal(lowerSecond);
      });
    });
  }
});
