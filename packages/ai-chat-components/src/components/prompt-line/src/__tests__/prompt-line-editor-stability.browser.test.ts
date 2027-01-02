/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Regression coverage for issue #2152 — a host config update rebuilt an
 * equivalent extension set, which recreated the live Tiptap editor and reset
 * its undo history mid-typing.
 */

import { expect, fixture, html, nextFrame, oneEvent } from '@open-wc/testing';
import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';

import '../prompt-line.js';
import { TYPING_TIMEOUT_MS } from '../prompt-line-constants.js';
import type PromptLineElement from '../prompt-line.js';
import { preloadPromptLineRich } from '../prompt-line-rich-loader.js';
import { buildCarbonExtensions } from '../tiptap/build-extensions.js';
import { carbonMention } from '../tiptap/carbon-mention.js';
import {
  readStarterStorage,
  type StarterTriggerStorage,
} from '../tiptap/carbon-starter-trigger.js';
import type {
  SuggestionItem,
  TriggerChangeEventDetail,
} from '../tiptap/types.js';
import { waitForRich } from './wait-for-rich.js';

const PEOPLE: SuggestionItem[] = [{ id: 'u1', label: 'Alice' }];
const STARTERS: SuggestionItem[] = [{ id: 's1', label: 'Summarize this' }];

async function makeRichPromptLine(
  extensions: Extension[] = []
): Promise<PromptLineElement> {
  const el = await fixture<PromptLineElement>(html`
    <cds-aichat-prompt-line
      rich
      aria-label="test prompt"></cds-aichat-prompt-line>
  `);
  el.extensions = extensions;
  await el.updateComplete;
  await waitForRich(el);
  return el;
}

/** Type through ProseMirror so the edit lands in undo history like a keystroke. */
function type(el: PromptLineElement, text: string): void {
  const editor = el.getEditor()!;
  editor.view.dispatch(editor.state.tr.insertText(text));
}

async function setExtensions(
  el: PromptLineElement,
  extensions: Extension[]
): Promise<void> {
  el.extensions = extensions;
  await el.updateComplete;
  await Promise.resolve();
}

/**
 * Let the recreate withheld for a composition run. It is deferred by a
 * macrotask so ProseMirror's own post-`compositionend` flush lands first.
 */
async function flushComposition(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve);
  });
}

/** Let the deferred teardown scheduled by `disconnectedCallback` run. */
async function flushTeardown(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function starterStorage(el: PromptLineElement): StarterTriggerStorage {
  return readStarterStorage(el.getEditor())!;
}

describe('<cds-aichat-prompt-line> editor stability', function () {
  it('keeps the editor and its undo history when an equivalent set is rebuilt', async () => {
    const configs = { mention: { trigger: '@', items: PEOPLE } };
    const el = await makeRichPromptLine(buildCarbonExtensions(configs));
    const editor = el.getEditor();

    type(el, 'hello');
    // The host rebuilds its config mid-typing (the #2152 trigger).
    await setExtensions(el, buildCarbonExtensions(configs));
    type(el, ' world');

    expect(el.getEditor()).to.equal(editor);
    expect(el.getEditor()!.getText()).to.equal('hello world');

    // Undo must walk all the way back — history was previously truncated at
    // the rebuild, stranding the field on its first chunk of text.
    while (el.undo()) {
      /* drain the history stack */
    }
    expect(el.getEditor()!.getText()).to.equal('');
  });

  it('recreates the editor when the set genuinely differs, preserving content', async () => {
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ mention: { trigger: '@', items: PEOPLE } })
    );
    const editor = el.getEditor();
    type(el, 'keep me');

    await setExtensions(
      el,
      buildCarbonExtensions({ mention: { trigger: '#', items: PEOPLE } })
    );

    expect(el.getEditor()).to.not.equal(editor);
    expect(el.getEditor()!.getText()).to.equal('keep me');
  });

  it('keeps the editor when the starters list is toggled or swapped', async () => {
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ starters: { items: STARTERS, isOn: true } })
    );
    const editor = el.getEditor();
    type(el, 'typing');
    expect(starterStorage(el).isOn).to.equal(true);

    // Toggling the list off is the example app's action; it must not cost the
    // user their undo history.
    await setExtensions(
      el,
      buildCarbonExtensions({ starters: { items: STARTERS, isOn: false } })
    );
    expect(el.getEditor()).to.equal(editor);
    expect(starterStorage(el).isOn).to.equal(false);

    const nextItems: SuggestionItem[] = [{ id: 's2', label: 'Draft an email' }];
    await setExtensions(
      el,
      buildCarbonExtensions({ starters: { items: nextItems, isOn: false } })
    );
    expect(el.getEditor()).to.equal(editor);
    expect(starterStorage(el).items).to.equal(nextItems);

    while (el.undo()) {
      /* drain the history stack */
    }
    expect(el.getEditor()!.getText()).to.equal('');
  });

  it('keeps the editor when the starters list empties', async () => {
    // Emptying `items` used to drop the extension from the built set, so the
    // length changed and the editor was recreated — the last starters change
    // that still cost the user their undo history.
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ starters: { items: STARTERS } })
    );
    const editor = el.getEditor();
    type(el, 'typing');

    await setExtensions(el, buildCarbonExtensions({ starters: { items: [] } }));

    expect(el.getEditor()).to.equal(editor);
    expect(starterStorage(el).items).to.deep.equal([]);
    while (el.undo()) {
      /* drain the history stack */
    }
    expect(el.getEditor()!.getText()).to.equal('');
  });

  it('recreates when a host extension identity changes', async () => {
    const el = await makeRichPromptLine([
      Extension.create({ name: 'hostThing' }),
    ]);
    const editor = el.getEditor();

    await setExtensions(el, [Extension.create({ name: 'hostThing' })]);

    expect(el.getEditor()).to.not.equal(editor);
  });

  it('applies a content update that arrives alongside an equivalent set', async () => {
    // The old guard skipped setContent whenever extensions also changed,
    // relying on the recreate to reseed. With the recreate gone, the content
    // update would otherwise be dropped.
    const configs = { mention: { trigger: '@', items: PEOPLE } };
    const el = await makeRichPromptLine(buildCarbonExtensions(configs));
    const editor = el.getEditor();
    const events: Event[] = [];
    el.addEventListener('cds-aichat-prompt-change', (event) =>
      events.push(event)
    );

    el.content = 'from the host';
    el.extensions = buildCarbonExtensions(configs);
    await el.updateComplete;
    await Promise.resolve();

    expect(el.getEditor()).to.equal(editor);
    expect(el.getEditor()!.getText()).to.equal('from the host');
    // A post-mount content update is a real change and does notify the host.
    expect(events).to.have.lengthOf(1);
  });

  it('defers a recreate until an IME composition commits', async () => {
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ mention: { trigger: '@', items: PEOPLE } })
    );
    const editor = el.getEditor();
    const host = el.querySelector('[slot="editor"]') as HTMLElement;

    host.dispatchEvent(new CompositionEvent('compositionstart'));
    await setExtensions(
      el,
      buildCarbonExtensions({ mention: { trigger: '#', items: PEOPLE } })
    );
    // Tearing the editor down here would strand the IME's pending candidate.
    expect(el.getEditor()).to.equal(editor);

    host.dispatchEvent(new CompositionEvent('compositionend'));
    await flushComposition();

    expect(el.getEditor()).to.not.equal(editor);
    const triggers = el
      .getEditor()!
      .extensionManager.extensions.filter((ext) => ext.name === 'mention');
    expect(triggers[0].options.suggestion.char).to.equal('#');
  });

  it('keeps a segment committed after compositionend', async () => {
    // ProseMirror commits the last composed segment in a microtask after
    // compositionend (`compositionPendingChanges` → `domObserver.flush()`).
    // Rebuilding inside that window snapshots the doc without it. Synthetic
    // events never reach PM's own handlers, so the microtask below stands in
    // for that flush, dispatched against the editor PM would still be holding.
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ mention: { trigger: '@', items: PEOPLE } })
    );
    const live = el.getEditor()!;
    const host = el.querySelector('[slot="editor"]') as HTMLElement;
    type(el, 'hi ');

    host.dispatchEvent(new CompositionEvent('compositionstart'));
    await setExtensions(
      el,
      buildCarbonExtensions({ mention: { trigger: '#', items: PEOPLE } })
    );

    host.dispatchEvent(new CompositionEvent('compositionend'));
    void Promise.resolve().then(() => {
      // A synchronous rebuild has already destroyed it by now, and the
      // committed segment is lost with it.
      if (!live.isDestroyed) {
        live.view.dispatch(live.state.tr.insertText('X'));
      }
    });
    await flushComposition();

    expect(el.getEditor()).to.not.equal(live);
    expect(el.getEditor()!.getText()).to.equal('hi X');
  });

  it('does not rebuild while a second composition is still open', async () => {
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ mention: { trigger: '@', items: PEOPLE } })
    );
    const editor = el.getEditor();
    const host = el.querySelector('[slot="editor"]') as HTMLElement;

    host.dispatchEvent(new CompositionEvent('compositionstart'));
    await setExtensions(
      el,
      buildCarbonExtensions({ mention: { trigger: '#', items: PEOPLE } })
    );

    host.dispatchEvent(new CompositionEvent('compositionend'));
    host.dispatchEvent(new CompositionEvent('compositionstart'));
    await flushComposition();
    // The second composition owns the editor now; rebuilding would strand it.
    expect(el.getEditor()).to.equal(editor);

    host.dispatchEvent(new CompositionEvent('compositionend'));
    await flushComposition();
    expect(el.getEditor()).to.not.equal(editor);
  });

  it('preserves keyboard-focus state across a recreate', async () => {
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ mention: { trigger: '@', items: PEOPLE } })
    );
    // Focus directly (no preceding pointer event) so the rich controller latches
    // keyboard origin. Await a frame so Tiptap registers isFocused before the
    // recreate reads it.
    const preFocus = oneEvent(
      el,
      'cds-aichat-prompt-focus'
    ) as Promise<CustomEvent>;
    el.getEditor()!.view.dom.focus();
    await nextFrame();
    expect((await preFocus).detail.keyboard).to.equal(true);

    // Trigger a recreate while the editor is focused; the new editor should
    // report keyboard focus, not silently reset to mouse.
    const postFocus = oneEvent(
      el,
      'cds-aichat-prompt-focus'
    ) as Promise<CustomEvent>;
    await setExtensions(
      el,
      buildCarbonExtensions({ mention: { trigger: '#', items: PEOPLE } })
    );
    await nextFrame();
    expect(el.getEditor()!.isFocused).to.equal(true);
    expect((await postFocus).detail.keyboard).to.equal(true);
  });

  it('preserves mouse-focus state (no ring) across a recreate', async () => {
    const el = await makeRichPromptLine(
      buildCarbonExtensions({ mention: { trigger: '@', items: PEOPLE } })
    );
    // Simulate a pointer-driven focus: dispatch mousedown before focusing so
    // the controller latches mouse origin.
    const preFocus = oneEvent(
      el,
      'cds-aichat-prompt-focus'
    ) as Promise<CustomEvent>;
    el.getEditor()!.view.dom.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true })
    );
    el.getEditor()!.view.dom.focus();
    await nextFrame();
    expect((await preFocus).detail.keyboard).to.equal(false);

    // Trigger a recreate; the new editor should still report mouse focus.
    const postFocus = oneEvent(
      el,
      'cds-aichat-prompt-focus'
    ) as Promise<CustomEvent>;
    await setExtensions(
      el,
      buildCarbonExtensions({ mention: { trigger: '#', items: PEOPLE } })
    );
    await nextFrame();
    expect(el.getEditor()!.isFocused).to.equal(true);
    expect((await postFocus).detail.keyboard).to.equal(false);
  });

  it('keeps the editor when the host reverts the config mid-composition', async () => {
    // A→B→A while composing: the pending rebuild is latched against B, but by
    // the time the composition commits nothing differs from what is installed.
    // Rebuilding anyway would cost the undo history for no change.
    const configs = { mention: { trigger: '@', items: PEOPLE } };
    const el = await makeRichPromptLine(buildCarbonExtensions(configs));
    const editor = el.getEditor();
    type(el, 'composing');
    const host = el.querySelector('[slot="editor"]') as HTMLElement;

    host.dispatchEvent(new CompositionEvent('compositionstart'));
    await setExtensions(
      el,
      buildCarbonExtensions({ mention: { trigger: '#', items: PEOPLE } })
    );
    await setExtensions(el, buildCarbonExtensions(configs));

    host.dispatchEvent(new CompositionEvent('compositionend'));
    await flushComposition();

    expect(el.getEditor()).to.equal(editor);
    while (el.undo()) {
      /* drain the history stack */
    }
    expect(el.getEditor()!.getText()).to.equal('');
  });

  it('applies a starters toggle made during a reverted config change', async () => {
    // Same drop branch as above, but the reverted set also carries a starters
    // change. Nothing rebuilds, so the drop has to write it through to storage
    // or the toggle is lost with no recreate left to reinstall it.
    const el = await makeRichPromptLine(
      buildCarbonExtensions({
        mention: { trigger: '@', items: PEOPLE },
        starters: { items: STARTERS, isOn: true },
      })
    );
    const editor = el.getEditor();
    const host = el.querySelector('[slot="editor"]') as HTMLElement;

    host.dispatchEvent(new CompositionEvent('compositionstart'));
    await setExtensions(
      el,
      buildCarbonExtensions({
        mention: { trigger: '#', items: PEOPLE },
        starters: { items: STARTERS, isOn: true },
      })
    );
    await setExtensions(
      el,
      buildCarbonExtensions({
        mention: { trigger: '@', items: PEOPLE },
        starters: { items: STARTERS, isOn: false },
      })
    );

    host.dispatchEvent(new CompositionEvent('compositionend'));
    await flushComposition();

    expect(el.getEditor()).to.equal(editor);
    expect(starterStorage(el).isOn).to.equal(false);
  });

  it('applies a placeholder change to the live editor', async () => {
    // Placeholder used to reach the editor only via a recreate; with recreates
    // gone it has to be written through.
    const el = await makeRichPromptLine();
    const editor = el.getEditor();

    el.placeholder = 'Ask anything';
    await el.updateComplete;
    await Promise.resolve();

    expect(el.getEditor()).to.equal(editor);
    const paragraph = editor!.view.dom.querySelector('p');
    expect(paragraph?.getAttribute('data-placeholder')).to.equal(
      'Ask anything'
    );
  });

  it('keeps the editor across a same-frame detach and reattach', async () => {
    // A host reparenting the node (or a framework remounting it for one frame)
    // must not cost the user their editor or its history.
    const el = await makeRichPromptLine();
    const editor = el.getEditor();
    const parent = el.parentElement!;
    type(el, 'still here');

    parent.removeChild(el);
    parent.appendChild(el);
    await flushTeardown();

    expect(el.getEditor()).to.equal(editor);
    expect(el.getEditor()!.getText()).to.equal('still here');
    type(el, ' and typing');
    expect(el.getEditor()!.getText()).to.equal('still here and typing');
    while (el.undo()) {
      /* drain the history stack */
    }
    expect(el.getEditor()!.getText()).to.equal('');
  });

  it('keeps a pending ensureEditor() alive across a same-frame remount', async () => {
    const el = await fixture<PromptLineElement>(html`
      <cds-aichat-prompt-line aria-label="test prompt"></cds-aichat-prompt-line>
    `);
    const pending = el.ensureEditor();
    const parent = el.parentElement!;

    parent.removeChild(el);
    parent.appendChild(el);
    await flushTeardown();

    const editor = await pending;
    expect(editor).to.equal(el.getEditor());
  });

  for (const rich of [false, true]) {
    for (const keyboard of [false, true]) {
      it(`restores ${keyboard ? 'keyboard' : 'pointer'} focus after moving a ${rich ? 'rich' : 'textarea'} prompt between shadow roots`, async () => {
        const el = await fixture<PromptLineElement>(html`
          <cds-aichat-prompt-line ?rich=${rich}></cds-aichat-prompt-line>
        `);
        if (rich) {
          await waitForRich(el);
        }
        const origin = await fixture<HTMLDivElement>(html`<div></div>`);
        const innerHost = document.createElement('div');
        origin.attachShadow({ mode: 'open' }).appendChild(innerHost);
        innerHost.attachShadow({ mode: 'open' }).appendChild(el);
        const surface = rich
          ? el.getEditor()!.view.dom
          : el.querySelector('textarea')!;
        const focusOrigins: boolean[] = [];
        el.addEventListener('cds-aichat-prompt-focus', (event) => {
          focusOrigins.push((event as CustomEvent).detail.keyboard);
        });
        if (!keyboard) {
          surface.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        }
        surface.focus();
        expect(focusOrigins).to.deep.equal([keyboard]);

        const destination = await fixture<HTMLDivElement>(html`<div></div>`);
        const root = destination.attachShadow({ mode: 'open' });
        root.appendChild(el);
        await nextFrame();

        expect(root.activeElement === surface).to.equal(true);
        expect(el.hasFocus()).to.equal(true);
        expect(focusOrigins).to.deep.equal([keyboard, keyboard]);

        const parent = destination.parentElement!;
        destination.remove();
        parent.appendChild(destination);
        await nextFrame();

        expect(root.activeElement === surface).to.equal(true);
        expect(el.hasFocus()).to.equal(true);
        expect(focusOrigins).to.deep.equal([keyboard, keyboard, keyboard]);
      });
    }

    it(`does not restore a ${rich ? 'rich' : 'textarea'} prompt after a connected blur`, async () => {
      const el = await fixture<PromptLineElement>(html`
        <cds-aichat-prompt-line ?rich=${rich}></cds-aichat-prompt-line>
      `);
      if (rich) {
        await waitForRich(el);
      }
      const surface = rich
        ? el.getEditor()!.view.dom
        : el.querySelector('textarea')!;
      const parent = el.parentElement!;

      surface.focus();
      surface.blur();
      await Promise.resolve();
      el.remove();
      parent.appendChild(el);
      await nextFrame();
      expect(el.hasFocus()).to.equal(false);

      surface.focus();
      el.blur();
      el.remove();
      parent.appendChild(el);
      await nextFrame();
      expect(document.activeElement === surface).to.equal(false);
    });

    it(`does not steal focus chosen before or after reconnecting a ${rich ? 'rich' : 'textarea'} prompt`, async () => {
      const el = await fixture<PromptLineElement>(html`
        <cds-aichat-prompt-line ?rich=${rich}></cds-aichat-prompt-line>
      `);
      if (rich) {
        await waitForRich(el);
      }
      const surface = rich
        ? el.getEditor()!.view.dom
        : el.querySelector('textarea')!;
      const parent = el.parentElement!;
      const otherHost = await fixture<HTMLDivElement>(html`<div></div>`);
      const otherRoot = otherHost.attachShadow({ mode: 'open' });
      const button = document.createElement('button');
      button.textContent = 'Other control';
      otherRoot.appendChild(button);

      surface.focus();
      el.remove();
      button.focus();
      parent.appendChild(el);
      await nextFrame();
      expect(otherRoot.activeElement).to.equal(button);

      surface.focus();
      el.remove();
      parent.appendChild(el);
      button.focus();
      await nextFrame();
      expect(otherRoot.activeElement).to.equal(button);
    });

    it(`does not restore focus after a ${rich ? 'rich' : 'textarea'} prompt is really unmounted`, async () => {
      const el = await fixture<PromptLineElement>(html`
        <cds-aichat-prompt-line ?rich=${rich}></cds-aichat-prompt-line>
      `);
      if (rich) {
        await waitForRich(el);
      }
      const surface = rich
        ? el.getEditor()!.view.dom
        : el.querySelector('textarea')!;
      const parent = el.parentElement!;
      surface.focus();
      el.remove();
      await flushTeardown();
      parent.appendChild(el);
      await nextFrame();

      expect(el.hasFocus()).to.equal(false);
    });
  }

  it('retries a rich upgrade declined while the prompt was detached', async () => {
    // Once loaded, the runtime answers at once, so the upgrade is declined
    // while detached. A first load would finish after the reattach instead.
    await preloadPromptLineRich();
    const el = await fixture<PromptLineElement>(html`
      <cds-aichat-prompt-line></cds-aichat-prompt-line>
    `);
    const parent = el.parentElement!;
    el.remove();
    el.rich = true;
    await el.updateComplete;
    expect(el.getEditor()).to.equal(null);

    parent.appendChild(el);
    await waitForRich(el);
    expect(el.getEditor()).to.not.equal(null);
  });

  it('does not steal focus after reconnect retries a rich upgrade', async () => {
    // Loaded first, so the upgrade is declined while detached and retried on
    // reconnect, as in the case above.
    await preloadPromptLineRich();
    const el = await fixture<PromptLineElement>(html`
      <cds-aichat-prompt-line></cds-aichat-prompt-line>
    `);
    const parent = el.parentElement!;
    const button = document.createElement('button');
    button.textContent = 'Other control';
    parent.appendChild(button);

    el.querySelector('textarea')!.focus();
    el.remove();
    el.rich = true;
    await el.updateComplete;
    parent.appendChild(el);
    button.focus();
    await nextFrame();

    expect(el.getEditor() !== null).to.equal(true);
    expect(document.activeElement === button).to.equal(true);
  });

  it('recovers a working surface when reattached after teardown', async () => {
    // `firstUpdated` never runs twice, so without an explicit re-init the
    // element used to come back with no controller and ignore every prop.
    const el = await makeRichPromptLine();
    const parent = el.parentElement!;

    parent.removeChild(el);
    await flushTeardown();
    expect(el.getEditor()).to.equal(null);

    parent.appendChild(el);
    await waitForRich(el);

    expect(el.getEditor()).to.not.equal(null);

    // Props used to be ignored after a reattach, so assert one actually lands.
    // Placeholder decorations only render on an empty doc, hence before typing.
    el.placeholder = 'still wired';
    await el.updateComplete;
    await Promise.resolve();
    expect(
      el
        .getEditor()!
        .view.dom.querySelector('p')
        ?.getAttribute('data-placeholder')
    ).to.equal('still wired');

    type(el, 'back in business');
    expect(el.getEditor()!.getText()).to.equal('back in business');
  });

  it('clears in-flight composition state on a real teardown', async () => {
    // The old host div (with its composition listeners) is discarded at
    // teardown, so its `compositionend` can never arrive. Stale flags would
    // park the first upgrade after a reattach forever.
    const el = await fixture<PromptLineElement>(html`
      <cds-aichat-prompt-line aria-label="test prompt"></cds-aichat-prompt-line>
    `);
    await el.updateComplete;
    const host = el.querySelector<HTMLElement>('[data-aichat-editor-host]')!;
    host.dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true })
    );
    const parent = el.parentElement!;

    parent.removeChild(el);
    await flushTeardown();
    parent.appendChild(el);

    const editor = await el.ensureEditor();
    expect(editor).to.equal(el.getEditor());
  });

  it('rejects ensureEditor() called while in the deferred-teardown window', async () => {
    // After disconnect, _pendingTeardownTimer is set but the surface is still
    // alive (_editorHost / _controller not yet null). ensureEditor() must
    // reject with the documented error rather than resolving a pending call
    // from inside _requestRichUpgrade via _swapToRich, and must not mount a
    // new editor on the detached host.
    const el = await fixture<PromptLineElement>(html`
      <cds-aichat-prompt-line aria-label="test prompt"></cds-aichat-prompt-line>
    `);
    await el.updateComplete;

    // Disconnect — starts the deferred-teardown timer.
    el.parentElement?.removeChild(el);

    // ensureEditor() is called while in the window: the timer is pending but
    // the surface fields are still set.
    const pending = el.ensureEditor().catch((error: Error) => error);

    // The deferred teardown fires, clearing the controller.
    await flushTeardown();

    // The promise must have rejected, not resolved.
    const caught = await pending;
    expect(caught instanceof Error).to.equal(true);
    expect((caught as Error).message).to.equal(
      'Input is not currently rendered'
    );
    // The teardown cleared the controller; no editor should be mounted.
    expect(el.getEditor()).to.equal(null);
  });

  it('rejects ensureEditor() during pending teardown when already rich', async () => {
    const el = await makeRichPromptLine();
    el.remove();
    const caught = await el.ensureEditor().catch((error: Error) => error);
    expect(caught instanceof Error).to.equal(true);
    expect((caught as Error).message).to.equal(
      'Input is not currently rendered'
    );
    await flushTeardown();
  });

  it('destroys the editor when the element is really unmounted', async () => {
    const el = await makeRichPromptLine();
    const editor = el.getEditor()!;
    el.parentElement!.removeChild(el);

    await flushTeardown();

    expect(el.getEditor()).to.equal(null);
    expect(editor.isDestroyed).to.equal(true);
  });

  it('leaves no editor mounted on a detached node when append and remove happen in one task', async () => {
    // Lit schedules its first update as a microtask. If the element is appended
    // and removed synchronously before that microtask runs, `firstUpdated`
    // fires after `disconnectedCallback` while the element is no longer
    // connected. Without the `isConnected` guard in `_initializeSurface`, an
    // editor mounts on the detached host with nothing left to tear it down.
    const container = await fixture<HTMLDivElement>(html`<div></div>`);
    const el = document.createElement(
      'cds-aichat-prompt-line'
    ) as PromptLineElement;
    el.setAttribute('rich', '');
    el.setAttribute('aria-label', 'test prompt');

    // Append then immediately remove — all in the same synchronous block so
    // Lit's microtask-scheduled first update has not yet run.
    container.appendChild(el);
    container.removeChild(el);

    // Allow the first update (and the deferred teardown timer) to run.
    await flushTeardown();

    // No controller should have been created on the detached host.
    expect(el.getEditor()).to.equal(null);

    // The element should be fully functional if reattached afterward.
    container.appendChild(el);
    await waitForRich(el);
    expect(el.getEditor()).to.not.equal(null);
  });

  it('does not re-apply the content seed after a reattach', async () => {
    // Every mount seeds `content`, not just the first, so the guard has to be
    // per-mount. React's order is assign-props-then-insert, which lands the new
    // value in the re-init's seed and again in the queued `updated()`.
    const el = await makeRichPromptLine();
    const parent = el.parentElement!;

    parent.removeChild(el);
    await flushTeardown();

    const events: Event[] = [];
    el.addEventListener('cds-aichat-prompt-change', (event) =>
      events.push(event)
    );
    el.content = 'restored draft';
    parent.appendChild(el);
    await waitForRich(el);

    expect(el.getEditor()!.getText()).to.equal('restored draft');
    expect(events).to.have.lengthOf(0);
  });

  it('does not emit a change event for the mount-time content seed', async () => {
    // `content` present before the first update is the mount seed, already
    // applied by the controller's init — re-applying it in `updated()` would
    // fire a spurious host-origin change.
    const container = await fixture<HTMLDivElement>(html`<div></div>`);
    const el = document.createElement(
      'cds-aichat-prompt-line'
    ) as PromptLineElement;
    el.rich = true;
    el.content = 'seeded';
    const events: Event[] = [];
    el.addEventListener('cds-aichat-prompt-change', (event) =>
      events.push(event)
    );

    container.appendChild(el);
    await el.updateComplete;
    await waitForRich(el);

    expect(el.getEditor()!.getText()).to.equal('seeded');
    expect(events).to.have.lengthOf(0);
  });

  it('applies a content update that returns to the seeded value', async () => {
    // The seed is skipped once, not for the life of the surface: suppressing
    // every update equal to it silently drops the third step here and leaves
    // the editor showing 'b'.
    const el = await fixture<PromptLineElement>(html`
      <cds-aichat-prompt-line
        rich
        aria-label="test prompt"></cds-aichat-prompt-line>
    `);
    el.content = 'a';
    await el.updateComplete;
    await waitForRich(el);
    expect(el.getEditor()!.getText()).to.equal('a');

    el.content = 'b';
    await el.updateComplete;
    expect(el.getEditor()!.getText()).to.equal('b');

    el.content = 'a';
    await el.updateComplete;
    expect(el.getEditor()!.getText()).to.equal('a');
  });

  it('resets undo and redo history after resetHistory() while preserving editor instance and focus', async () => {
    const el = await makeRichPromptLine();
    el.focus();
    await nextFrame();
    expect(el.hasFocus()).to.equal(true);

    const editor = el.getEditor()!;
    type(el, 'hello world');
    expect(editor.getText()).to.equal('hello world');

    el.clearContent();
    expect(editor.getText()).to.equal('');

    el.resetHistory();

    // Editor instance and focus survive
    expect(el.getEditor()).to.equal(editor);
    expect(el.hasFocus()).to.equal(true);

    // Undo and redo do nothing and never restore the cleared/sent text
    expect(el.undo()).to.equal(false);
    expect(editor.getText()).to.equal('');
    expect(el.redo()).to.equal(false);
    expect(editor.getText()).to.equal('');
  });

  it('clears a populated redo stack on resetHistory()', async () => {
    const el = await makeRichPromptLine();
    const editor = el.getEditor()!;
    type(el, 'hello');
    expect(el.undo()).to.equal(true);
    expect(editor.getText()).to.equal('');

    el.resetHistory();

    expect(el.redo()).to.equal(false);
    expect(editor.getText()).to.equal('');
  });

  it('keeps every other plugin view alive across resetHistory()', async () => {
    let builds = 0;
    let destroys = 0;
    const Probe = Extension.create({
      name: 'resetHistoryProbe',
      addProseMirrorPlugins() {
        return [
          new Plugin({
            view: () => {
              builds += 1;
              return {
                destroy: () => {
                  destroys += 1;
                },
              };
            },
          }),
        ];
      },
    });
    const el = await makeRichPromptLine([Probe]);
    type(el, 'hello');
    el.clearContent();
    builds = 0;
    destroys = 0;

    el.resetHistory();

    expect(builds).to.equal(0);
    expect(destroys).to.equal(0);
  });

  it('keeps an open mention query open across resetHistory()', async () => {
    const el = await makeRichPromptLine([
      carbonMention({ trigger: '@', items: PEOPLE }),
    ]);
    const editor = el.getEditor()!;
    const details: (TriggerChangeEventDetail | null)[] = [];
    el.addEventListener('cds-aichat-trigger-change', (event) => {
      details.push((event as CustomEvent).detail);
    });
    editor.commands.insertContent('@al');
    await nextFrame();
    expect(details.at(-1)?.type).to.equal('mention');
    details.length = 0;

    el.resetHistory();
    await nextFrame();

    expect(details).to.deep.equal([]);
    expect(editor.getText()).to.equal('@al');
  });

  it('still ends the typing indicator after a send within the typing window', async () => {
    const el = await makeRichPromptLine();
    const typing: boolean[] = [];
    el.addEventListener('cds-aichat-prompt-typing', (event) => {
      typing.push((event as CustomEvent).detail.isTyping);
    });

    // Intercept only the typing timer so the test need not wait it out.
    const realSetTimeout = window.setTimeout;
    const realClearTimeout = window.clearTimeout;
    const pending = new Map<number, () => void>();
    let nextId = -1;
    window.setTimeout = ((fn: () => void, delay?: number, ...rest: []) => {
      if (delay !== TYPING_TIMEOUT_MS) {
        return realSetTimeout(fn, delay, ...rest);
      }
      nextId -= 1;
      pending.set(nextId, fn);
      return nextId;
    }) as typeof window.setTimeout;
    window.clearTimeout = ((id?: number) => {
      if (id !== undefined && pending.has(id)) {
        pending.delete(id);
        return;
      }
      realClearTimeout(id);
    }) as typeof window.clearTimeout;

    try {
      type(el, 'hello');
      el.clearContent();
      el.resetHistory();
      for (const fn of pending.values()) {
        fn();
      }
    } finally {
      window.setTimeout = realSetTimeout;
      window.clearTimeout = realClearTimeout;
    }

    expect(typing).to.deep.equal([true, false]);
  });
});
