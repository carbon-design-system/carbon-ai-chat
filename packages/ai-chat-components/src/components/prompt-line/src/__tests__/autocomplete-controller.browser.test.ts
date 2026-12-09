/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Unit tests for the framework-agnostic `AutocompleteController`. Both the
 * React hook (`useChatAutocomplete`) and the `<cds-aichat-autocomplete-
 * controller>` Lit element wrap this class, so behavioral coverage lives
 * here.
 */

import { expect } from '@open-wc/testing';
import { Editor } from '@tiptap/core';
import DocumentNode from '@tiptap/extension-document';
import HardBreakNode from '@tiptap/extension-hard-break';
import ParagraphNode from '@tiptap/extension-paragraph';
import TextNode from '@tiptap/extension-text';

import {
  AutocompleteController,
  type AutocompleteControllerState,
} from '../autocomplete-controller.js';
import { carbonAutocomplete } from '../tiptap/carbon-autocomplete.js';
import { carbonCommand, carbonMention } from '../tiptap/carbon-mention.js';
import { carbonStarterTrigger } from '../tiptap/carbon-starter-trigger.js';
import { getRawText } from '../tiptap/json-utils.js';
import {
  dispatchTriggerChange,
  resetTriggerChangeState,
} from '../tiptap/trigger-utils.js';
import type {
  AutocompleteConfig,
  CustomListProps,
  StartersConfig,
  SuggestionItem,
  TriggerChangeEventDetail,
  TriggerSuggestionConfig,
} from '../tiptap/types.js';

const USERS: SuggestionItem[] = [
  { id: '1', label: 'Alice', value: '@alice' },
  { id: '2', label: 'Bob', value: '@bob' },
  { id: '3', label: 'Carol', value: '@carol' },
];

const COMMANDS: SuggestionItem[] = [
  { id: 'summarize', label: 'summarize' },
  { id: 'translate', label: 'translate' },
];

const STARTERS: StartersConfig = {
  items: [
    { id: 'hello', label: 'Say hello' },
    { id: 'intro', label: 'Introduce yourself' },
  ],
};

let releaseEditors: (() => void)[] = [];

afterEach(() => {
  releaseEditors.forEach((release) => release());
  releaseEditors = [];
});

/**
 * A real editor with the mention node, so a selection runs the transaction it
 * would in the prompt line. `editor.rawValue` reads the doc as `getRawText`.
 */
function makeEditorStub(): {
  editor: { readonly rawValue: string };
  promptLine: any;
} {
  const mount = document.createElement('div');
  document.body.appendChild(mount);
  const real = new Editor({
    element: mount,
    extensions: [
      DocumentNode,
      ParagraphNode,
      TextNode,
      HardBreakNode,
      carbonMention({ trigger: '@', items: USERS }),
    ],
    content: '',
  });
  releaseEditors.push(() => {
    real.destroy();
    mount.remove();
  });
  return {
    editor: {
      get rawValue() {
        return getRawText(real.getJSON());
      },
    },
    promptLine: { getEditor: () => real },
  };
}

function flush(): Promise<void> {
  // Two microtask ticks: one for the async resolver, one for state to settle.
  return Promise.resolve().then(() => Promise.resolve());
}

describe('AutocompleteController', () => {
  it('resolves mention items synchronously from an array config', async () => {
    let last: { trigger: any; items: SuggestionItem[] } | null = null;
    const controller = new AutocompleteController({
      mention: { trigger: '@', items: USERS } as TriggerSuggestionConfig,
      onChange: (state) => {
        last = { trigger: state.trigger, items: state.items };
      },
    });
    controller.handleTriggerChange({
      type: 'mention',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    expect(last).to.not.equal(null);
    expect(last!.items.length).to.equal(USERS.length);
  });

  it('filters items by case-insensitive substring on the query', async () => {
    let last: SuggestionItem[] = [];
    const controller = new AutocompleteController({
      mention: { trigger: '@', items: USERS },
      onChange: (state) => {
        last = state.items;
      },
    });
    controller.handleTriggerChange({
      type: 'mention',
      query: 'ar',
      triggerOffset: 0,
    });
    await flush();
    expect(last.map((i) => i.label)).to.deep.equal(['Carol']);
  });

  it('returns starters items for type=starter regardless of query', async () => {
    let last: SuggestionItem[] = [];
    const controller = new AutocompleteController({
      starters: STARTERS,
      onChange: (state) => {
        last = state.items;
      },
    });
    controller.handleTriggerChange({
      type: 'starter',
      query: 'anything',
      triggerOffset: 0,
    });
    await flush();
    expect(last.length).to.equal(STARTERS.items.length);
  });

  it('clears items when handleTriggerChange(null) is called', async () => {
    let last: { trigger: any; items: SuggestionItem[] } = {
      trigger: null,
      items: [],
    };
    const controller = new AutocompleteController({
      mention: { trigger: '@', items: USERS },
      onChange: (state) => {
        last = { trigger: state.trigger, items: state.items };
      },
    });
    controller.handleTriggerChange({
      type: 'mention',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    expect(last.items.length).to.equal(USERS.length);
    controller.handleTriggerChange(null);
    expect(last.trigger).to.equal(null);
    expect(last.items.length).to.equal(0);
  });

  it('dismiss() clears trigger and items', async () => {
    let last: any = null;
    const controller = new AutocompleteController({
      mention: { trigger: '@', items: USERS },
      onChange: (state) => {
        last = state;
      },
    });
    controller.handleTriggerChange({
      type: 'mention',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    controller.dismiss();
    expect(last.trigger).to.equal(null);
    expect(last.items.length).to.equal(0);
  });

  describe('dismiss(keepCoalesced)', () => {
    function makeEditorWithTriggerEvents(): {
      editor: any;
      promptLine: any;
      events: (TriggerChangeEventDetail | null)[];
      cleanup: () => void;
    } {
      // A real DOM node is needed so dispatchTriggerChange can fire events on it.
      const dom = document.createElement('div');
      document.body.appendChild(dom);
      const editorWrapper = {
        view: { dom },
        commands: { insertContent: () => {} },
        chain: () => ({
          focus: () => ({ insertContentAt: () => ({ run: () => {} }) }),
        }),
        state: { selection: { from: 0 } },
        getJSON: () => ({ type: 'doc', content: [] }),
      };
      const promptLine = { getEditor: () => editorWrapper };
      const events: (TriggerChangeEventDetail | null)[] = [];
      dom.addEventListener('cds-aichat-trigger-change', (e) => {
        events.push((e as CustomEvent<TriggerChangeEventDetail | null>).detail);
      });
      return {
        editor: editorWrapper,
        promptLine,
        events,
        cleanup: () => dom.remove(),
      };
    }

    it('dismiss() resets coalescing state so the same detail re-fires on next dispatchTriggerChange', async () => {
      const { editor, promptLine, events, cleanup } =
        makeEditorWithTriggerEvents();
      try {
        const controller = new AutocompleteController({
          starters: STARTERS,
          onChange: () => {},
        });
        controller.setPromptLine(promptLine);

        // Activate a trigger so dismiss() does not short-circuit on the
        // "no active trigger" guard.
        controller.handleTriggerChange({
          type: 'starter',
          query: '',
          triggerOffset: 0,
        });
        await flush();

        const detail: TriggerChangeEventDetail = {
          type: 'starter',
          query: '',
          triggerOffset: 0,
        };

        // Record the detail in the coalescing WeakMap.
        dispatchTriggerChange(editor, detail);
        const countAfterFirst = events.length;

        // dismiss() (keepCoalesced=false) resets coalescing; same detail re-fires.
        controller.dismiss();
        dispatchTriggerChange(editor, detail);
        expect(events.length).to.equal(countAfterFirst + 1);
      } finally {
        cleanup();
      }
    });

    it('dismiss(true) keeps coalescing state so the same detail is swallowed', async () => {
      const { editor, promptLine, events, cleanup } =
        makeEditorWithTriggerEvents();
      try {
        const controller = new AutocompleteController({
          starters: STARTERS,
          onChange: () => {},
        });
        controller.setPromptLine(promptLine);

        // Activate a trigger so dismiss() does not short-circuit.
        controller.handleTriggerChange({
          type: 'starter',
          query: '',
          triggerOffset: 0,
        });
        await flush();

        const detail: TriggerChangeEventDetail = {
          type: 'starter',
          query: '',
          triggerOffset: 0,
        };

        // Record the detail in the coalescing WeakMap.
        dispatchTriggerChange(editor, detail);
        const countAfterFirst = events.length;

        // dismiss(true) skips resetTriggerChangeState; same detail is coalesced.
        controller.dismiss(true);
        dispatchTriggerChange(editor, detail);
        expect(events.length).to.equal(countAfterFirst);

        // resetTriggerChangeState (simulating onBlur) unblocks the next dispatch.
        resetTriggerChangeState(editor);
        dispatchTriggerChange(editor, detail);
        expect(events.length).to.equal(countAfterFirst + 1);
      } finally {
        cleanup();
      }
    });
  });

  it('protects against stale async resolves clobbering a newer trigger', async () => {
    // Slow async config + fast follow-up: the older resolve must not win.
    const slowConfig: AutocompleteConfig = {
      items: async (q) => {
        await new Promise((r) => setTimeout(r, 30));
        return [{ id: q, label: `slow-${q}` }];
      },
    };
    const fastConfig: AutocompleteConfig = {
      items: async (q) => {
        await new Promise((r) => setTimeout(r, 1));
        return [{ id: q, label: `fast-${q}` }];
      },
    };
    let last: SuggestionItem[] = [];
    const controller = new AutocompleteController({
      autocomplete: slowConfig,
      onChange: (state) => {
        last = state.items;
      },
    });
    controller.handleTriggerChange({
      type: 'autocomplete',
      query: 'first',
      triggerOffset: 0,
    });
    controller.setConfigs({ autocomplete: fastConfig });
    controller.handleTriggerChange({
      type: 'autocomplete',
      query: 'second',
      triggerOffset: 0,
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(last.length).to.equal(1);
    expect(last[0].label).to.equal('fast-second');
  });

  it('select() inserts a mention that reads as its value, then a space', async () => {
    const { editor, promptLine } = makeEditorStub();
    const controller = new AutocompleteController({
      mention: { trigger: '@', items: USERS },
      onChange: () => {},
    });
    controller.setPromptLine(promptLine);
    controller.handleTriggerChange({
      type: 'mention',
      query: '',
      triggerOffset: 1,
    });
    await flush();
    controller.select(USERS[0]);
    expect(editor.rawValue).to.equal('@alice ');
  });

  it('select() inserts a starter and fires onStarterSelected with the text', async () => {
    const { editor, promptLine } = makeEditorStub();
    let starterText: string | null = null;
    const controller = new AutocompleteController({
      starters: STARTERS,
      isSendDisabled: false,
      onStarterSelected: (text) => {
        starterText = text;
      },
      onChange: () => {},
    });
    controller.setPromptLine(promptLine);
    controller.handleTriggerChange({
      type: 'starter',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    controller.select(STARTERS.items[0]);
    expect(editor.rawValue).to.equal('Say hello');
    expect(starterText).to.equal('Say hello');
  });

  it('select() inserts a starter value literally, with a line break for a newline', async () => {
    const { editor, promptLine } = makeEditorStub();
    const controller = new AutocompleteController({
      starters: {
        items: [{ id: 'multi', label: 'Two lines', value: '<b>one</b>\ntwo' }],
        disableDirectSend: true,
      },
      onChange: () => {},
    });
    controller.setPromptLine(promptLine);
    controller.handleTriggerChange({
      type: 'starter',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    controller.select({
      id: 'multi',
      label: 'Two lines',
      value: '<b>one</b>\ntwo',
    });
    expect(promptLine.getEditor().getJSON()).to.deep.equal({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: '<b>one</b>' },
            { type: 'hardBreak' },
            { type: 'text', text: 'two' },
          ],
        },
      ],
    });
    expect(editor.rawValue).to.equal('<b>one</b>\ntwo');
  });

  it('isSendDisabled=true suppresses onStarterSelected', async () => {
    const { promptLine } = makeEditorStub();
    let starterFired = false;
    const controller = new AutocompleteController({
      starters: STARTERS,
      isSendDisabled: true,
      onStarterSelected: () => {
        starterFired = true;
      },
      onChange: () => {},
    });
    controller.setPromptLine(promptLine);
    controller.handleTriggerChange({
      type: 'starter',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    controller.select(STARTERS.items[0]);
    expect(starterFired).to.equal(false);
  });

  it('disableDirectSend on starters inserts the starter without firing onStarterSelected', async () => {
    const { editor, promptLine } = makeEditorStub();
    let starterFired = false;
    const controller = new AutocompleteController({
      starters: { ...STARTERS, disableDirectSend: true },
      isSendDisabled: false,
      onStarterSelected: () => {
        starterFired = true;
      },
      onChange: () => {},
    });
    controller.setPromptLine(promptLine);
    controller.handleTriggerChange({
      type: 'starter',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    controller.select(STARTERS.items[0]);
    expect(editor.rawValue).to.equal('Say hello');
    expect(starterFired).to.equal(false);
  });

  it('setConfigs() updates configs and re-resolves the active trigger', async () => {
    let last: SuggestionItem[] = [];
    const controller = new AutocompleteController({
      command: { trigger: '/', items: COMMANDS },
      onChange: (state) => {
        last = state.items;
      },
    });
    controller.handleTriggerChange({
      type: 'command',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    expect(last.length).to.equal(COMMANDS.length);

    // Swap to a different list — the active trigger should resolve against
    // the new config without the consumer re-firing it.
    const NEXT = [{ id: 'x', label: 'x-only' }];
    controller.setConfigs({ command: { trigger: '/', items: NEXT } });
    await flush();
    expect(last.length).to.equal(1);
    expect(last[0].label).to.equal('x-only');
  });

  it("emits the active trigger's renderCustomList through state", async () => {
    let last: any = null;
    const renderCustomList = (_props: CustomListProps) => null;
    const controller = new AutocompleteController({
      autocomplete: { items: USERS, renderCustomList },
      onChange: (state) => {
        last = state;
      },
    });
    controller.handleTriggerChange({
      type: 'autocomplete',
      query: '',
      triggerOffset: 0,
    });
    await flush();
    expect(last.renderCustomList).to.equal(renderCustomList);
  });

  describe('editor-DOM key forwarding', () => {
    function makeEditorStubWithDom(): {
      editorDom: HTMLElement;
      promptLine: any;
    } {
      const editorDom = document.createElement('div');
      const editorWrapper = {
        view: { dom: editorDom },
        commands: { insertContent: () => {} },
        chain: () => ({
          focus: () => ({
            insertContentAt: () => ({ run: () => {} }),
          }),
        }),
        state: { selection: { from: 0 } },
      };
      const promptLine = { getEditor: () => editorWrapper };
      return { editorDom, promptLine };
    }

    function captureSyntheticKeys(el: HTMLElement): string[] {
      const received: string[] = [];
      el.addEventListener('keydown', (event) => {
        received.push((event as KeyboardEvent).key);
      });
      return received;
    }

    it('forwards ArrowDown/ArrowUp/Enter/Escape/Home/End on the editor to the list', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();
      const listEl = document.createElement('div');
      const received = captureSyntheticKeys(listEl);

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();

      for (const key of [
        'ArrowDown',
        'ArrowUp',
        'Enter',
        'Escape',
        'Home',
        'End',
      ]) {
        editorDom.dispatchEvent(
          new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
          })
        );
      }
      expect(received).to.deep.equal([
        'ArrowDown',
        'ArrowUp',
        'Enter',
        'Escape',
        'Home',
        'End',
      ]);
    });

    it('calls preventDefault on the original editor event', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();
      const listEl = document.createElement('div');

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();

      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      });
      editorDom.dispatchEvent(event);
      expect(event.defaultPrevented).to.equal(true);
    });

    it('does not forward non-navigation keys (e.g. "a")', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();
      const listEl = document.createElement('div');
      const received = captureSyntheticKeys(listEl);

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();

      editorDom.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', bubbles: true })
      );
      expect(received).to.deep.equal([]);
    });

    it('forwards Tab key to the list element when a trigger is active', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();
      const listEl = document.createElement('div');
      const received = captureSyntheticKeys(listEl);

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();

      editorDom.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Tab',
          bubbles: true,
          cancelable: true,
        })
      );
      expect(received).to.deep.equal(['Tab']);
    });

    it('does not intercept Enter and calls dismiss() when list hasNavigated() returns false', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();

      // A mock list element that reports hasNavigated() = false
      const listEl = document.createElement('div');
      (listEl as any).hasNavigated = () => false;

      let dismissCalled = false;
      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      // Patch dismiss to track calls without replacing internal state logic
      const originalDismiss = controller.dismiss.bind(controller);
      (controller as any).dismiss = () => {
        dismissCalled = true;
        originalDismiss();
      };

      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();

      const event = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      });
      editorDom.dispatchEvent(event);

      // The controller must NOT preventDefault — it lets carbonChatEnter fire.
      expect(event.defaultPrevented).to.equal(false);
      // dismiss() must have been called to close the dropdown.
      expect(dismissCalled).to.equal(true);
    });

    it('does not forward keys when no trigger is active', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();
      const listEl = document.createElement('div');
      const received = captureSyntheticKeys(listEl);

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      // No handleTriggerChange — listener should not be attached.

      editorDom.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      );
      expect(received).to.deep.equal([]);
    });

    it('does not forward keys when no list element is registered', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();

      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      });
      // No listener registered — dispatching should not throw, and the
      // event should pass through (no preventDefault).
      editorDom.dispatchEvent(event);
      expect(event.defaultPrevented).to.equal(false);
    });

    it('forwards Enter and calls preventDefault when list hasNavigated() returns true', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();

      const listEl = document.createElement('div');
      (listEl as any).hasNavigated = () => true;
      const received = captureSyntheticKeys(listEl);

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();

      const event = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      });
      editorDom.dispatchEvent(event);

      // Event was forwarded to the list so it can handle the selection.
      expect(received).to.deep.equal(['Enter']);
      // The original editor event must be cancelled so ProseMirror doesn't also act on it.
      expect(event.defaultPrevented).to.equal(true);
    });

    it('detaches the editor listener on dismiss', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();
      const listEl = document.createElement('div');
      const received = captureSyntheticKeys(listEl);

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: USERS },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();
      controller.dismiss();

      editorDom.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      );
      expect(received).to.deep.equal([]);
    });

    it('does not intercept Tab or Escape when trigger is active but items resolved to zero', async () => {
      const { editorDom, promptLine } = makeEditorStubWithDom();
      const listEl = document.createElement('div');
      const received = captureSyntheticKeys(listEl);
      const editorEvents: string[] = [];
      editorDom.addEventListener('keydown', (e) => {
        // Capture events that were NOT stopped (i.e. not intercepted)
        if (!e.cancelBubble) {
          editorEvents.push((e as KeyboardEvent).key);
        }
      });

      const controller = new AutocompleteController({
        mention: { trigger: '@', items: () => [] },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.setListElement(listEl);
      controller.handleTriggerChange({
        type: 'mention',
        query: 'xyz',
        triggerOffset: 0,
      });
      // Wait for the async resolve to settle (items = [])
      await flush();

      for (const key of ['Tab', 'Escape', 'ArrowDown', 'Home']) {
        const event = new KeyboardEvent('keydown', {
          key,
          bubbles: true,
          cancelable: true,
        });
        editorDom.dispatchEvent(event);
        // The event must NOT have been prevented — key forwarding should be inactive
        expect(event.defaultPrevented).to.equal(
          false,
          `${key} should not be intercepted when items is empty`
        );
      }
      // Nothing was forwarded to the list element
      expect(received).to.deep.equal([]);
    });
  });

  it('destroy() stops further updates', async () => {
    let lastEmittedAfterDestroy = false;
    const controller = new AutocompleteController({
      mention: {
        trigger: '@',
        items: async () => {
          await new Promise((r) => setTimeout(r, 5));
          return USERS;
        },
      },
      onChange: () => {
        if ((controller as any)._destroyed) {
          lastEmittedAfterDestroy = true;
        }
      },
    });
    controller.handleTriggerChange({
      type: 'mention',
      query: '',
      triggerOffset: 0,
    });
    controller.destroy();
    await new Promise((r) => setTimeout(r, 20));
    expect(lastEmittedAfterDestroy).to.equal(false);
  });

  describe('starters isOn flag', () => {
    function makeStarterPromptLineStub() {
      const storage: { carbonStarterTrigger: { isOn: boolean } } = {
        carbonStarterTrigger: { isOn: true },
      };
      let dispatchCount = 0;
      const view = {
        dispatch(_tr: unknown) {
          dispatchCount++;
        },
      };
      const state = { tr: {} };
      const editorWrapper = {
        storage,
        view,
        state,
        commands: { insertContent: () => {} },
        chain: () => ({
          focus: () => ({ insertContentAt: () => ({ run: () => {} }) }),
        }),
        isEmpty: true,
        isFocused: true,
        isEditable: true,
      };
      const promptLine = { getEditor: () => editorWrapper };
      return { promptLine, storage, getDispatchCount: () => dispatchCount };
    }

    it('isOn:false suppresses the trigger while empty and focused', async () => {
      const controller = new AutocompleteController({
        starters: { ...STARTERS, isOn: false },
        onChange: () => {},
      });

      const { promptLine, storage, getDispatchCount } =
        makeStarterPromptLineStub();
      storage.carbonStarterTrigger.isOn = true; // starts enabled

      controller.setPromptLine(promptLine as any);
      controller.setConfigs({ starters: { ...STARTERS, isOn: false } });

      expect(storage.carbonStarterTrigger.isOn).to.equal(false);
      expect(getDispatchCount()).to.equal(1);
    });

    it('toggling isOn false → true writes to storage and dispatches', () => {
      const controller = new AutocompleteController({
        starters: { ...STARTERS, isOn: false },
        onChange: () => {},
      });
      const { promptLine, storage, getDispatchCount } =
        makeStarterPromptLineStub();
      storage.carbonStarterTrigger.isOn = false;

      controller.setPromptLine(promptLine as any);
      controller.setConfigs({ starters: { ...STARTERS, isOn: true } });

      expect(storage.carbonStarterTrigger.isOn).to.equal(true);
      expect(getDispatchCount()).to.equal(1);
    });

    it('toggling isOn true → true (no change) does not dispatch', () => {
      const controller = new AutocompleteController({
        starters: { ...STARTERS, isOn: true },
        onChange: () => {},
      });
      const { promptLine, storage, getDispatchCount } =
        makeStarterPromptLineStub();
      storage.carbonStarterTrigger.isOn = true;

      controller.setPromptLine(promptLine as any);
      // same value — prevIsOn === isOn, so no dispatch expected
      controller.setConfigs({ starters: { ...STARTERS, isOn: true } });

      expect(getDispatchCount()).to.equal(0);
    });

    it('isOn:undefined is treated as true (same as omitting the flag)', () => {
      const controller = new AutocompleteController({
        starters: { ...STARTERS, isOn: false }, // starts false
        onChange: () => {},
      });
      const { promptLine, storage, getDispatchCount } =
        makeStarterPromptLineStub();
      storage.carbonStarterTrigger.isOn = false;

      controller.setPromptLine(promptLine as any);
      controller.setConfigs({ starters: { ...STARTERS, isOn: undefined } });

      expect(storage.carbonStarterTrigger.isOn).to.equal(true);
      expect(getDispatchCount()).to.equal(1);
    });
  });

  describe('disableDirectSend derivation', () => {
    async function emitFor(
      options: ConstructorParameters<typeof AutocompleteController>[0],
      type: string
    ) {
      let last: AutocompleteControllerState | null = null;
      const controller = new AutocompleteController({
        ...options,
        onChange: (state) => {
          last = state;
        },
      });
      controller.handleTriggerChange({ type, query: '', triggerOffset: 0 });
      await flush();
      return last!;
    }

    it('is always true for mention and command, whatever the config says', async () => {
      // TriggerSuggestionConfig omits the field: a chip insertion is never a
      // send, so a host cannot opt out of it.
      const mention = await emitFor(
        { mention: { trigger: '@', items: USERS } },
        'mention'
      );
      const command = await emitFor(
        { command: { trigger: '/', items: USERS } },
        'command'
      );
      expect(mention.disableDirectSend).to.equal(true);
      expect(command.disableDirectSend).to.equal(true);
    });

    it("forwards the starters config's value for a starter trigger", async () => {
      const on = await emitFor(
        { starters: { ...STARTERS, disableDirectSend: true } },
        'starter'
      );
      const off = await emitFor(
        { starters: { ...STARTERS, disableDirectSend: false } },
        'starter'
      );
      expect(on.disableDirectSend).to.equal(true);
      expect(off.disableDirectSend).to.equal(false);
    });

    it("forwards the autocomplete config's value for an autocomplete trigger", async () => {
      const on = await emitFor(
        { autocomplete: { items: USERS, disableDirectSend: true } },
        'autocomplete'
      );
      const off = await emitFor(
        { autocomplete: { items: USERS, disableDirectSend: false } },
        'autocomplete'
      );
      expect(on.disableDirectSend).to.equal(true);
      expect(off.disableDirectSend).to.equal(false);
    });

    it("does not read one trigger type's config for another", async () => {
      // The lookup is keyed on the active trigger type, so an autocomplete
      // config cannot color a starter trigger's answer.
      const state = await emitFor(
        {
          starters: STARTERS,
          autocomplete: { items: USERS, disableDirectSend: true },
        },
        'starter'
      );
      expect(state.disableDirectSend).to.equal(undefined);
    });
  });

  describe('starters renderCustomList', () => {
    it('emits the starters renderCustomList through state when trigger type is starter', async () => {
      let last: any = null;
      const renderCustomList = (_props: CustomListProps) => null;
      const controller = new AutocompleteController({
        starters: { ...STARTERS, renderCustomList },
        onChange: (state) => {
          last = state;
        },
      });
      controller.handleTriggerChange({
        type: 'starter',
        query: '',
        triggerOffset: 0,
      });
      await flush();
      expect(last.renderCustomList).to.equal(renderCustomList);
    });

    it('does not leak starters renderCustomList when the active trigger is a different type', async () => {
      let last: any = null;
      const starterRender = (_props: CustomListProps) => null;
      const controller = new AutocompleteController({
        starters: { ...STARTERS, renderCustomList: starterRender },
        mention: { trigger: '@', items: USERS },
        onChange: (state) => {
          last = state;
        },
      });
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 0,
      });
      await flush();
      // The mention config has no renderCustomList, so it must be undefined.
      expect(last.renderCustomList).to.equal(undefined);
    });
  });

  describe('Escape / dismiss does not re-open the starter overlay', () => {
    function makeEditorWithController(items = STARTERS.items) {
      const mount = document.createElement('div');
      // Must be in the document and have layout for focus() to work.
      mount.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;';
      document.body.appendChild(mount);

      const editor = new Editor({
        element: mount,
        extensions: [
          DocumentNode,
          ParagraphNode,
          TextNode,
          carbonStarterTrigger(items),
        ],
        content: '',
      });

      const editorEvents: (TriggerChangeEventDetail | null)[] = [];
      editor.view.dom.addEventListener('cds-aichat-trigger-change', (e) => {
        editorEvents.push(
          (e as CustomEvent<TriggerChangeEventDetail | null>).detail
        );
      });

      const states: Array<{ trigger: TriggerChangeEventDetail | null }> = [];
      const controller = new AutocompleteController({
        starters: STARTERS,
        onChange: (state) => {
          states.push({ trigger: state.trigger });
        },
      });

      // Wire the real editor into the controller through a minimal promptLine
      // stub — `getEditor()` must expose `view.dom` (for resetTriggerChangeState)
      // and the Tiptap `Editor` satisfies that interface.
      const promptLine = { getEditor: () => editor as any };
      controller.setPromptLine(promptLine as any);

      // Feed trigger-change events from the real editor into the controller.
      editor.view.dom.addEventListener('cds-aichat-trigger-change', (e) => {
        controller.handleTriggerChangeEvent(
          e as CustomEvent<TriggerChangeEventDetail | null>
        );
      });

      return {
        editor,
        mount,
        controller,
        states,
        editorEvents,
        cleanup: () => {
          controller.destroy();
          editor.destroy();
          mount.remove();
        },
      };
    }

    it('dismiss() leaves trigger null and emits no further starter detail', async () => {
      const { editor, controller, states, editorEvents, cleanup } =
        makeEditorWithController();
      try {
        // Focus the real editor — carbonStarterTrigger.onFocus fires synchronously
        // and the controller receives the starter detail via the DOM listener.
        editor.view.dom.focus();
        await flush();

        const lastStateBeforeDismiss = states[states.length - 1];
        expect(lastStateBeforeDismiss?.trigger?.type).to.equal('starter');

        // Snapshot the event count before dismissing.
        const editorEventCountBeforeDismiss = editorEvents.length;
        states.length = 0;

        // Simulate what happens when the overlay's Escape handler calls dismiss().
        controller.dismiss();

        // Controller state must be null immediately.
        expect(states[states.length - 1]?.trigger).to.equal(null);

        // Allow any microtask / macrotask queue to drain.
        await new Promise<void>((resolve) => setTimeout(resolve));

        // The real editor is still focused and still empty — but no new
        // starter detail should have been dispatched by the extension.  The
        // coalescing state was reset by dismiss(), so if the extension fired
        // again it would appear in editorEvents.
        const newStarterEvents = editorEvents
          .slice(editorEventCountBeforeDismiss)
          .filter((d) => d?.type === 'starter');
        expect(newStarterEvents).to.have.lengthOf(0);

        // And the controller must not have re-opened the overlay.
        const reopenedStates = states.filter(
          (s) => s.trigger?.type === 'starter'
        );
        expect(reopenedStates).to.have.lengthOf(0);
      } finally {
        cleanup();
      }
    });
  });

  describe('editor identity across isOn flip', () => {
    it('does not recreate the editor when isOn is toggled', () => {
      const controller = new AutocompleteController({
        starters: { ...STARTERS, isOn: true },
        onChange: () => {},
      });

      const storage: { carbonStarterTrigger: { isOn: boolean } } = {
        carbonStarterTrigger: { isOn: true },
      };
      const view = { dispatch: (_tr: unknown) => {} };
      const state = { tr: {} };
      const editorInstance = {
        storage,
        view,
        state,
        commands: { insertContent: () => {} },
        chain: () => ({
          focus: () => ({ insertContentAt: () => ({ run: () => {} }) }),
        }),
      };
      // promptLine always returns the same editorInstance — if setConfigs were
      // to recreate the editor, it would swap out the reference we hold.
      const promptLine = {
        getEditor() {
          return editorInstance;
        },
      };

      controller.setPromptLine(promptLine as any);
      // Record the editor reference before the toggle.
      const editorBefore = promptLine.getEditor();

      controller.setConfigs({ starters: { ...STARTERS, isOn: false } });

      // setConfigs must NOT replace the editor — so the reference afterwards is identical.
      const editorAfter = promptLine.getEditor();
      expect(editorBefore).to.equal(editorAfter);
      // The dispatch was called (no recreation side-effect).
      expect(storage.carbonStarterTrigger.isOn).to.equal(false);
    });
  });

  it('calls items() exactly once per query change, not twice', async () => {
    let callCount = 0;
    const controller = new AutocompleteController({
      mention: {
        trigger: '@',
        items: async (query: string) => {
          callCount++;
          return USERS.filter((u) => u.label.toLowerCase().includes(query));
        },
      } as TriggerSuggestionConfig,
      onChange: () => {},
    });

    controller.handleTriggerChange({
      type: 'mention',
      query: 'al',
      triggerOffset: 0,
    });
    await flush();
    // Pinned per query, not as a running total: a path that resolved zero
    // times here and twice below still lands on 2.
    expect(callCount).to.equal(1);

    controller.handleTriggerChange({
      type: 'mention',
      query: 'ali',
      triggerOffset: 0,
    });
    await flush();

    expect(callCount).to.equal(2);
  });

  describe('minQueryLength gates every trigger type through one resolver', () => {
    const CONFIGS = [
      [
        'mention',
        { mention: { trigger: '@', items: USERS, minQueryLength: 3 } },
      ],
      [
        'command',
        { command: { trigger: '/', items: USERS, minQueryLength: 3 } },
      ],
      ['autocomplete', { autocomplete: { items: USERS, minQueryLength: 3 } }],
    ] as const;

    CONFIGS.forEach(([type, options]) => {
      it(`gates ${type} below minQueryLength and releases it at the boundary`, async () => {
        const states: AutocompleteControllerState[] = [];
        const controller = new AutocompleteController({
          ...(options as ConstructorParameters<
            typeof AutocompleteController
          >[0]),
          onChange: (state) => {
            states.push(state);
          },
        });

        controller.handleTriggerChange({ type, query: 'al', triggerOffset: 0 });
        await flush();
        expect(states[states.length - 1].items).to.deep.equal([]);

        controller.handleTriggerChange({
          type,
          query: 'ali',
          triggerOffset: 0,
        });
        await flush();
        expect(states[states.length - 1].items.length).to.be.greaterThan(0);
      });
    });
  });

  describe('onSelect fires for every trigger type', () => {
    it('fires the mention config onSelect with the selected item (via lifecycle plugin)', async () => {
      const mount = document.createElement('div');
      document.body.appendChild(mount);
      let selected: SuggestionItem | null = null;
      const editor = new Editor({
        element: mount,
        extensions: [
          DocumentNode,
          ParagraphNode,
          TextNode,
          carbonMention({
            trigger: '@',
            items: USERS,
            onSelect: (item) => {
              selected = item;
            },
          }),
        ],
        content: '',
      });
      try {
        const promptLine = { getEditor: () => editor };
        const controller = new AutocompleteController({
          mention: { trigger: '@', items: USERS },
          onChange: () => {},
        });
        controller.setPromptLine(promptLine as any);
        controller.handleTriggerChange({
          type: 'mention',
          query: '',
          triggerOffset: 1,
        });
        await flush();
        controller.select(USERS[0]);
        expect(selected).to.deep.equal({
          id: USERS[0].id,
          label: USERS[0].label,
          value: USERS[0].value,
        });
      } finally {
        editor.destroy();
        mount.remove();
      }
    });

    it('fires the command config onSelect with the selected item (via lifecycle plugin)', async () => {
      const mount = document.createElement('div');
      document.body.appendChild(mount);
      let selected: SuggestionItem | null = null;
      const editor = new Editor({
        element: mount,
        extensions: [
          DocumentNode,
          ParagraphNode,
          TextNode,
          carbonCommand({
            trigger: '/',
            items: COMMANDS,
            onSelect: (item) => {
              selected = item;
            },
          }),
        ],
        content: '',
      });
      try {
        const promptLine = { getEditor: () => editor };
        const controller = new AutocompleteController({
          command: { trigger: '/', items: COMMANDS },
          onChange: () => {},
        });
        controller.setPromptLine(promptLine as any);
        controller.handleTriggerChange({
          type: 'command',
          query: '',
          triggerOffset: 1,
        });
        await flush();
        controller.select(COMMANDS[0]);
        expect(selected).to.deep.equal({
          id: COMMANDS[0].id,
          label: COMMANDS[0].label,
          value: COMMANDS[0].label,
        });
      } finally {
        editor.destroy();
        mount.remove();
      }
    });

    it('fires the autocomplete config onSelect and inserts plain text', async () => {
      const { editor, promptLine } = makeEditorStub();
      let selected: SuggestionItem | null = null;
      const controller = new AutocompleteController({
        autocomplete: {
          items: USERS,
          onSelect: (item) => {
            selected = item;
          },
        },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.handleTriggerChange({
        type: 'autocomplete',
        query: 'al',
        triggerOffset: 1,
      });
      await flush();
      controller.select(USERS[0]);
      // The autocomplete branch inserts the item's value as text, with no
      // chip node — the range arithmetic @tiptap/suggestion used to supply.
      expect(selected).to.equal(USERS[0]);
      expect(editor.rawValue).to.equal('@alice');
    });

    it('inserts an autocomplete value with a newline as a line break', async () => {
      const { editor, promptLine } = makeEditorStub();
      const item = { id: 'two', label: 'Two lines', value: 'one\ntwo' };
      const controller = new AutocompleteController({
        autocomplete: { items: [item] },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.handleTriggerChange({
        type: 'autocomplete',
        query: 'on',
        triggerOffset: 1,
      });
      await flush();
      controller.select(item);
      const [paragraph] = promptLine.getEditor().getJSON().content;
      expect(
        paragraph.content.map((node: { type: string }) => node.type)
      ).to.deep.equal(['text', 'hardBreak', 'text']);
      expect(editor.rawValue).to.equal('one\ntwo');
    });

    it('fires the autocomplete config onSelect for an item reported as sent', async () => {
      const { promptLine } = makeEditorStub();
      const selected: SuggestionItem[] = [];
      const controller = new AutocompleteController({
        autocomplete: { items: USERS, onSelect: (item) => selected.push(item) },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.handleTriggerChange({
        type: 'autocomplete',
        query: 'al',
        triggerOffset: 0,
      });
      await flush();
      controller.reportSent(USERS[0]);
      expect(selected).to.deep.equal([USERS[0]]);
    });

    it('logs a throw from onSelect for an item reported as sent, and returns', async () => {
      const { promptLine } = makeEditorStub();
      const failure = new Error('host onSelect failed');
      const controller = new AutocompleteController({
        autocomplete: {
          items: USERS,
          onSelect: () => {
            throw failure;
          },
        },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.handleTriggerChange({
        type: 'autocomplete',
        query: 'al',
        triggerOffset: 0,
      });
      await flush();
      const logged: unknown[][] = [];
      const originalError = console.error;
      console.error = (...args: unknown[]) => logged.push(args);
      try {
        expect(() => controller.reportSent(USERS[0])).not.to.throw();
      } finally {
        console.error = originalError;
      }
      expect(logged).to.have.length(1);
      expect(logged[0][1]).to.equal(failure);
    });

    it('does not fire onSelect for a starter reported as sent', async () => {
      const { promptLine } = makeEditorStub();
      const selected: SuggestionItem[] = [];
      const controller = new AutocompleteController({
        autocomplete: { items: USERS, onSelect: (item) => selected.push(item) },
        starters: STARTERS,
        onChange: () => {},
      });
      controller.setPromptLine(promptLine);
      controller.handleTriggerChange({
        type: 'starter',
        query: '',
        triggerOffset: 0,
      });
      await flush();
      controller.reportSent(STARTERS.items[0]);
      expect(selected).to.deep.equal([]);
    });
  });
});

describe('extension factories leave resolution to the controller', () => {
  it('carbonMention never calls the host items() resolver on its own', async () => {
    const mount = document.createElement('div');
    document.body.appendChild(mount);

    let editor: Editor | null = null;
    try {
      let callCount = 0;
      const details: (TriggerChangeEventDetail | null)[] = [];

      editor = new Editor({
        element: mount,
        extensions: [
          DocumentNode,
          ParagraphNode,
          TextNode,
          carbonMention({
            trigger: '@',
            items: () => {
              callCount += 1;
              return USERS;
            },
          }),
        ],
        content: '',
      });

      editor.view.dom.addEventListener('cds-aichat-trigger-change', (event) => {
        details.push((event as CustomEvent).detail);
      });

      editor.commands.insertContent('@al');
      await flush();

      // Without an active trigger, callCount === 0 would prove nothing.
      expect(details.some((detail) => detail?.type === 'mention')).to.equal(
        true
      );
      expect(callCount).to.equal(0);
    } finally {
      editor?.destroy();
      mount.remove();
    }
  });

  it('carbonAutocomplete reports the trigger and resolves nothing', async () => {
    // The factory takes no config at all now, so it has no resolver to call —
    // the type system carries that half. What it still owes the controller is
    // the trigger-change event, which is what this pins.
    const mount = document.createElement('div');
    document.body.appendChild(mount);

    let editor: Editor | null = null;
    try {
      const details: (TriggerChangeEventDetail | null)[] = [];

      editor = new Editor({
        element: mount,
        extensions: [
          DocumentNode,
          ParagraphNode,
          TextNode,
          carbonAutocomplete(),
        ],
        content: '',
      });

      editor.view.dom.addEventListener('cds-aichat-trigger-change', (event) => {
        details.push((event as CustomEvent).detail);
      });

      // No trigger character — any non-empty text is an autocomplete query.
      editor.commands.insertContent('al');
      await flush();

      const autocomplete = details.filter(
        (detail) => detail?.type === 'autocomplete'
      );
      expect(autocomplete).to.have.length.greaterThan(0);
      expect(autocomplete[autocomplete.length - 1]?.query).to.equal('al');
    } finally {
      editor?.destroy();
      mount.remove();
    }
  });
});

describe('select() → onRemove custom-field round-trip', () => {
  it('a chip inserted via controller.select() carries custom fields back through onRemove', async () => {
    // Real Tiptap editor so the ProseMirror removal plugin fires.
    const mount = document.createElement('div');
    document.body.appendChild(mount);

    let editor: Editor | null = null;
    try {
      const removed: SuggestionItem[] = [];
      const itemWithCustomField = {
        id: 'u1',
        label: 'Alice',
        value: '@alice',
        team: 'design', // custom field — must survive the round-trip
      } as SuggestionItem & { team: string };

      editor = new Editor({
        element: mount,
        extensions: [
          DocumentNode,
          ParagraphNode,
          TextNode,
          carbonMention({
            trigger: '@',
            items: [itemWithCustomField],
            onRemove: (item) => removed.push(item),
          }),
        ],
        content: '',
      });

      const promptLine = { getEditor: () => editor };
      const controller = new AutocompleteController({
        mention: {
          trigger: '@',
          items: [itemWithCustomField],
        },
        onChange: () => {},
      });
      controller.setPromptLine(promptLine as any);

      // triggerOffset: 1 — first valid inline position in an empty doc
      controller.handleTriggerChange({
        type: 'mention',
        query: '',
        triggerOffset: 1,
      });
      await flush();

      // select() inserts the chip via the controller path (not the extension command).
      controller.select(itemWithCustomField);

      // Re-query the live state after select() — chain().focus().insertContentAt().run()
      // is synchronous, so the state reflects the insertion immediately.
      const positions: number[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'mention') {
          positions.push(pos);
        }
      });
      expect(positions).to.have.lengthOf(1);
      // deep.equal, not deep.include: include() would also hold if id, label,
      // and value leaked into the attr alongside the custom field.
      expect(editor.state.doc.nodeAt(positions[0])?.attrs.data).to.deep.equal({
        team: 'design',
      });

      editor
        .chain()
        .deleteRange({ from: positions[0], to: positions[0] + 1 })
        .run();

      expect(removed).to.have.lengthOf(1);
      expect((removed[0] as any).team).to.equal('design');
    } finally {
      editor?.destroy();
      mount.remove();
    }
  });
});
