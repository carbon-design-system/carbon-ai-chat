/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';
import ChatInput from '../../chat/components/input/ChatInput.js';
import type ChatShell from '../../chat/components/shell/ChatShell.js';
import type { ChatMountState } from '../../chat/services/chatMountState.js';
import * as customPromptLine from '../../chat/utils/customPromptLine.js';
import { ChatContainer } from '../ChatContainer.js';
import { ChatCustomElement } from '../ChatCustomElement.js';
import { bootModuleLoader } from '../../web-components/cds-aichat-container/cds-aichat-container.js';
import type { ChatContainerProps } from '../../types/component/ChatContainer.js';
import type { ChatInstance } from '../../types/instance/ChatInstance.js';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';

// A browser test can't spy on a module export directly. Spy on the whole
// module instead; each export keeps its real behavior.
vi.mock('../../chat/utils/customPromptLine.js', { spy: true });

const wrappers = [
  ['ChatContainer', ChatContainer],
  ['ChatCustomElement', ChatCustomElement],
] as const;

async function boot(
  Wrapper: (typeof wrappers)[number][1],
  props: Partial<ChatContainerProps>
) {
  let instance: ChatInstance;
  const after = vi.fn((chat: ChatInstance) => props.onAfterRender?.(chat));
  render(
    React.createElement(Wrapper, {
      ...createBaseConfig(),
      className: '',
      openChatByDefault: true,
      shouldTakeFocusIfOpensAutomatically: false,
      homescreen: { isOn: false },
      ...props,
      onBeforeRender: (chat: ChatInstance) => {
        instance = chat;
      },
      onAfterRender: after,
    })
  );
  await waitFor(() => expect(after).toHaveBeenCalledTimes(1), {
    timeout: 5000,
  });
  const container = deepQuerySelector(
    document,
    'cds-aichat-container'
  ) as HTMLElement;
  return { instance, root: container.shadowRoot };
}

let restoreFrames: (() => void) | undefined;

function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/** Whether `node` sits inside `container`, crossing shadow roots. */
function composedWithin(container: Node | null, node: Node | null): boolean {
  let current = node;
  while (current && container) {
    if (current === container) {
      return true;
    }
    current =
      current.parentNode instanceof ShadowRoot
        ? current.parentNode.host
        : current.parentNode;
  }
  return false;
}

/**
 * Runs animation frames as microtasks, so a focus frame fires as early as it
 * can. afterEach restores the real functions.
 */
function framesAsMicrotasks() {
  const requestFrame = window.requestAnimationFrame;
  const cancelFrame = window.cancelAnimationFrame;
  const cancelled = new Set<number>();
  let frames = 0;
  window.requestAnimationFrame = (callback) => {
    const id = ++frames;
    queueMicrotask(() => {
      if (!cancelled.delete(id)) {
        callback(performance.now());
      }
    });
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    cancelled.add(id);
  };
  restoreFrames = () => {
    window.requestAnimationFrame = requestFrame;
    window.cancelAnimationFrame = cancelFrame;
  };
}

/** The service manager the shell itself registers handles on. */
function shellViewState(shell: ChatShell) {
  return (shell as unknown as { viewState: ChatMountState }).viewState;
}

// The first wrapper boot in a file loads the boot modules on demand. Load
// them once up front so that cost stays out of every case's after-render wait.
beforeAll(() => bootModuleLoader.loadBootModules());
beforeEach(setupBeforeEach);
afterEach(() => {
  restoreFrames?.();
  restoreFrames = undefined;
  setupAfterEach();
  vi.restoreAllMocks();
});
describe.each(wrappers)('input configuration through %s', (_name, Wrapper) => {
  describe('composer focus moves', () => {
    function toggledComposer(initiallyVisible: boolean) {
      const control: { toggle?: () => void } = {};
      function Composer() {
        const [visible, setVisible] = React.useState(initiallyVisible);
        // A timer is not a discrete event, so React schedules this update.
        control.toggle = () => setTimeout(() => setVisible((v) => !v), 0);
        return visible ? (
          <input aria-label="Custom composer" data-testid="custom-composer" />
        ) : null;
      }
      return { control, element: <Composer /> };
    }

    async function bootWithComposer(initiallyVisible: boolean) {
      const composer = toggledComposer(initiallyVisible);
      const f = await boot(Wrapper, {
        renderWriteableElements: { customPromptLine: composer.element },
      });
      const shell = f.root.querySelector<ChatShell>('cds-aichat-chat-shell');
      const composerInput = () =>
        f.instance.writeableElements.customPromptLine.querySelector<HTMLInputElement>(
          '[data-testid="custom-composer"]'
        );
      const builtIn = () =>
        f.root.querySelector<ChatInput>('cds-aichat-chat-input');
      return {
        ...f,
        shell,
        toggle: composer.control.toggle,
        composerInput,
        builtIn,
      };
    }

    function outsideControl() {
      const outside = document.createElement('button');
      outside.textContent = 'Outside';
      document.body.appendChild(outside);
      return outside;
    }

    it('moves focus from a removed custom composer to the restored built-in input', async () => {
      framesAsMicrotasks();
      const f = await bootWithComposer(true);
      act(() => {
        f.composerInput().focus();
      });
      expect(document.activeElement).toBe(f.composerInput());

      f.toggle();
      await waitFor(() => expect(f.builtIn()).not.toBeNull());
      const input = f.builtIn();
      await waitFor(() =>
        expect(composedWithin(input, deepActiveElement())).toBe(true)
      );
      expect(deepActiveElement()).not.toBe(input);
      expect(
        composedWithin(
          f.shell.querySelector('cds-aichat-shell'),
          deepActiveElement()
        )
      ).toBe(true);
    });

    it('moves focus from the built-in input into an added custom composer', async () => {
      framesAsMicrotasks();
      const f = await bootWithComposer(false);
      const input = f.builtIn();
      expect(input).not.toBeNull();
      act(() => {
        shellViewState(f.shell).inputComponent.requestFocus();
      });
      await waitFor(() =>
        expect(composedWithin(input, deepActiveElement())).toBe(true)
      );
      const requestFocus = vi.mocked(customPromptLine.requestComposerFocus);
      requestFocus.mockClear();

      f.toggle();
      await waitFor(() => expect(f.composerInput()).not.toBeNull());
      await waitFor(() =>
        expect(document.activeElement).toBe(f.composerInput())
      );
      expect(f.builtIn()).toBeNull();
      // The module spy sees this move, so the no-focus case's
      // not.toHaveBeenCalled() can't pass because the spy is detached.
      expect(requestFocus).toHaveBeenCalled();
    });

    it('moves no focus when the composers swap while neither had focus', async () => {
      framesAsMicrotasks();
      const f = await bootWithComposer(true);
      const outside = outsideControl();
      act(() => {
        outside.focus();
      });
      // Count only calls from here on, as a spy created here would.
      const requestFocus = vi.mocked(customPromptLine.requestComposerFocus);
      requestFocus.mockClear();

      f.toggle();
      await waitFor(() => expect(f.builtIn()).not.toBeNull());
      await expect(f.shell.whenReady()).resolves.toBe(true);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(document.activeElement).toBe(outside);
      expect(requestFocus).not.toHaveBeenCalled();
      outside.remove();
    });

    it('leaves focus on another control chosen while the restored input is not yet ready', async () => {
      framesAsMicrotasks();
      const f = await bootWithComposer(true);
      act(() => {
        f.composerInput().focus();
      });
      let release: (ready: boolean) => void;
      const blocked = new Promise<boolean>((resolve) => {
        release = resolve;
      });
      const readiness = vi.spyOn(f.shell, 'whenReady').mockReturnValue(blocked);

      f.toggle();
      await waitFor(() => expect(f.builtIn()).not.toBeNull());
      await waitFor(() => expect(readiness).toHaveBeenCalled());
      const outside = outsideControl();
      act(() => {
        outside.focus();
      });
      await act(async () => {
        release(true);
        await blocked;
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(document.activeElement).toBe(outside);
      expect(composedWithin(f.builtIn(), deepActiveElement())).toBe(false);
      outside.remove();
    });
  });
});
