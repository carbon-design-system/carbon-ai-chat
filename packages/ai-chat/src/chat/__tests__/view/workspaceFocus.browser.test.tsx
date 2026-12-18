/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';

import {
  BusEventType,
  type BusEventWorkspacePreOpen,
  ChatInstance,
  MessageResponseTypes,
  PageObjectId,
  PanelType,
  ViewType,
  type WorkspaceCustomPanelOpenOptions,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  byTestId,
  changeView,
  contractElement,
  focusHostButton,
  responseOf,
} from '../helpers/contract';
import {
  FOCUS_WAIT,
  HOSTS,
  focusPath,
  focusSetup,
  hasFocus,
  isVisible,
  openChat,
} from '../helpers/browserFocus';

/**
 * Where focus goes while the workspace shows. Both `HOSTS` are too narrow to
 * show it beside the messages, so it covers them as a panel, and the input
 * beneath it can't take focus. The cases after them are wide enough to show it
 * inline.
 */

focusSetup();

/** Puts one button in the workspace's slotted content, and opens it. */
async function openWorkspace(
  instance: ChatInstance,
  options: WorkspaceCustomPanelOpenOptions = {}
) {
  const button = document.createElement('button');
  button.textContent = 'Workspace action';
  instance.writeableElements.workspacePanelElement.replaceChildren(button);
  await act(async () => {
    await instance.customPanels
      .getPanel(PanelType.WORKSPACE)
      .open({ title: 'Focus proof', ...options });
  });
  await expect.poll(() => isVisible(button), FOCUS_WAIT).toBe(true);
  return button;
}

describe.each(HOSTS)('workspace focus on %s', (host) => {
  it('moves focus from the input into the workspace when it opens', async () => {
    const instance = await openChat(host, 'ltr');
    const button = await openWorkspace(instance);
    await expect.poll(() => hasFocus(button), FOCUS_WAIT).toBe(true);
  });

  it('requestFocus focuses into the open workspace and resolves true', async () => {
    const instance = await openChat(host, 'ltr');
    const button = await openWorkspace(instance);
    const pageControl = focusHostButton();
    let found: boolean;
    await act(async () => {
      found = await instance.requestFocus();
    });
    expect(found).toBe(true);
    expect(hasFocus(button)).toBe(true);
    expect(hasFocus(pageControl)).toBe(false);
  });

  it('requestFocus resolves false when the open workspace has nothing to focus', async () => {
    const instance = await openChat(host, 'ltr');
    const button = await openWorkspace(instance);
    button.remove();
    const pageControl = focusHostButton();
    let found: boolean;
    await act(async () => {
      found = await instance.requestFocus();
    });
    expect(found).toBe(false);
    expect(hasFocus(pageControl)).toBe(true);
  });
});

const VIEW_DETAILS = 'Open the plan';

/** Mounts the chat wide enough to show the workspace beside the messages. */
async function openWideChat() {
  await page.viewport(1600, 900);
  const { instance } = await contractElement('cds-aichat-custom-element', {
    properties: {
      launcher: { isOn: false },
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      strings: { previewCard_viewDetails: VIEW_DETAILS },
    },
    attributes: { style: 'display: block; width: 1500px; height: 800px' },
  });
  await expect
    .poll(() => hasFocus(byTestId(PageObjectId.INPUT)), FOCUS_WAIT)
    .toBe(true);
  return instance;
}

/** Waits a few frames, past the frame the workspace would move focus in. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 300));
}

/**
 * Adds two preview cards, and shows one button in the workspace for whichever
 * card opens it, named for that card's workspace.
 */
async function addTwoCards(instance: ChatInstance) {
  instance.on({
    type: BusEventType.WORKSPACE_PRE_OPEN,
    handler: (event: BusEventWorkspacePreOpen) => {
      const action = document.createElement('button');
      action.textContent = `Action for ${event.data.workspaceId}`;
      instance.writeableElements.workspacePanelElement.replaceChildren(action);
    },
  });
  await act(async () => {
    await instance.messaging.addMessage(
      responseOf('cards-response', [
        {
          response_type: MessageResponseTypes.PREVIEW_CARD,
          title: 'Plan A',
          workspace_id: 'a',
        },
        {
          response_type: MessageResponseTypes.PREVIEW_CARD,
          title: 'Plan B',
          workspace_id: 'b',
        },
      ])
    );
  });
  await expect.poll(() => allByRole('button', VIEW_DETAILS).length).toBe(2);
  const [cardA, cardB] = allByRole('button', VIEW_DETAILS);
  return { cardA, cardB };
}

/** The workspace's button, once it shows the given workspace. */
function workspaceAction(instance: ChatInstance, workspaceId: string) {
  const action =
    instance.writeableElements.workspacePanelElement.querySelector('button');
  return action?.textContent === `Action for ${workspaceId}` ? action : null;
}

describe('inline workspace focus', () => {
  const input = () => byTestId(PageObjectId.INPUT);

  it('moves focus into the workspace when a preview card opens it', async () => {
    const instance = await openWideChat();
    const action = document.createElement('button');
    action.textContent = 'Workspace action';
    instance.writeableElements.workspacePanelElement.replaceChildren(action);
    await act(async () => {
      await instance.messaging.addMessage(
        responseOf('card-response', [
          {
            response_type: MessageResponseTypes.PREVIEW_CARD,
            title: 'A plan',
            workspace_id: 'plan',
          },
        ])
      );
    });
    const card = byRole('button', VIEW_DETAILS);
    card.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => hasFocus(action), FOCUS_WAIT).toBe(true);
    expect(
      byTestId(PageObjectId.CHAT_WIDGET).hasAttribute('workspace-in-container')
    ).toBe(true);

    // Closing it gives focus back to the card's button.
    await act(async () => {
      await instance.customPanels.getPanel(PanelType.WORKSPACE).close();
    });
    await expect.poll(() => hasFocus(card), FOCUS_WAIT).toBe(true);
  });

  it('moves focus into the workspace when host code opens it with focus: true', async () => {
    const instance = await openWideChat();
    const button = await openWorkspace(instance, { focus: true });
    await expect.poll(() => hasFocus(button), FOCUS_WAIT).toBe(true);
    expect(
      byTestId(PageObjectId.CHAT_WIDGET).hasAttribute('workspace-in-container')
    ).toBe(true);
    // The option steers that open only; it isn't part of the workspace's state.
    expect(instance.state.get().workspace.options).not.toHaveProperty('focus');
  });

  it('leaves focus in the input when host code opens the workspace', async () => {
    const instance = await openWideChat();
    const button = await openWorkspace(instance);
    await settle();
    expect(hasFocus(input())).toBe(true);
    expect(hasFocus(button)).toBe(false);
  });

  it('focuses the input, and only the input, when the chat reopens', async () => {
    const instance = await openWideChat();
    const button = await openWorkspace(instance);
    await changeView(instance, ViewType.LAUNCHER);
    // Give the hidden chat time to measure its new size.
    await settle();
    // Every element that has focus, frame by frame, as the chat opens again.
    const focused = new Set<Element>();
    let recording = true;
    const record = () => {
      focusPath().forEach((element) => focused.add(element));
      if (recording) {
        requestAnimationFrame(record);
      }
    };
    record();
    await changeView(instance, ViewType.MAIN_WINDOW);
    await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
    await settle();
    recording = false;
    expect(hasFocus(input())).toBe(true);
    expect(focused.has(button)).toBe(false);
    expect(
      [...focused].some((element) => element.localName === 'cds-aichat-panel')
    ).toBe(false);
  });

  it('returns focus to the input when an inline workspace closes with focus inside it', async () => {
    const instance = await openWideChat();
    const button = await openWorkspace(instance);
    // Beside the messages, opening it leaves focus in the input.
    expect(hasFocus(input())).toBe(true);
    button.focus();
    await act(async () => {
      await instance.customPanels.getPanel(PanelType.WORKSPACE).close();
    });
    await expect.poll(() => hasFocus(input()), FOCUS_WAIT).toBe(true);
  });

  it('moves focus into the workspace when a second preview card replaces the open one', async () => {
    const instance = await openWideChat();
    const { cardA, cardB } = await addTwoCards(instance);
    cardA.focus();
    await userEvent.keyboard('{Enter}');
    await expect
      .poll(() => hasFocus(workspaceAction(instance, 'a')), FOCUS_WAIT)
      .toBe(true);

    cardB.focus();
    await userEvent.keyboard('{Enter}');
    await expect
      .poll(() => hasFocus(workspaceAction(instance, 'b')), FOCUS_WAIT)
      .toBe(true);
    expect(instance.state.get().workspace.workspaceID).toBe('b');

    // Closing it gives focus back to card B's button, which opened it.
    await act(async () => {
      await instance.customPanels.getPanel(PanelType.WORKSPACE).close();
    });
    await expect.poll(() => hasFocus(cardB), FOCUS_WAIT).toBe(true);
  });

  it('moves focus into an open workspace that host code reopens with focus: true', async () => {
    const instance = await openWideChat();
    const panel = instance.customPanels.getPanel(PanelType.WORKSPACE);
    await openWorkspace(instance);
    await settle();
    expect(hasFocus(input())).toBe(true);

    const next = document.createElement('button');
    next.textContent = 'Next workspace action';
    instance.writeableElements.workspacePanelElement.replaceChildren(next);
    await act(async () => {
      await panel.open({ title: 'Next', focus: true });
    });
    await expect.poll(() => hasFocus(next), FOCUS_WAIT).toBe(true);
  });
});
