/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ContextProvider } from '@lit/context';
import { LitElement, nothing } from 'lit';
import '../InputActions';
import type InputActions from '../InputActions';
import {
  connectInputActionsMenu,
  connectInputActionsOverflow,
} from '../../../../utils/inputActionsLayout';
import { ChatMountState } from '../../../../services/chatMountState';
import type { ServiceManager } from '../../../../../sdk/services/ServiceManager';
import { chatMountStateContext } from '../../../../../web-components/shared/chat-mount-state-context';
import { createIntl } from '../../../../../sdk/utils/i18n';
import type { ToolbarAction } from '../../../../../types/config/HeaderConfig';
import {
  makeConfigStore,
  setupAfterEach,
  setupBeforeEach,
} from '../../../../__tests__/helpers/chat';
import '../../../register';

vi.mock('../../../../utils/inputActionsLayout', () => ({
  connectInputActionsMenu: vi.fn(() => vi.fn()),
  connectInputActionsOverflow: vi.fn(() => vi.fn()),
}));

class ActionsProvider extends LitElement {
  readonly provider = new ContextProvider(this, {
    context: chatMountStateContext,
  });
  render() {
    return nothing;
  }
}
customElements.define('test-native-input-actions-provider', ActionsProvider);
const states = new Set<ChatMountState>();
const icon = {
  elem: 'svg',
  name: 'test-action',
  size: 16,
  attrs: { viewBox: '0 0 16 16', width: 16, height: 16 },
  content: [{ elem: 'path', attrs: { d: 'M1 1h14v14H1z' } }],
};

async function fixture(actions: ToolbarAction[], expanded = false) {
  const store = makeConfigStore({});
  const errorOccurred = vi.fn();
  const manager = {
    store,
    intl: createIntl({ locale: 'en', messages: store.getState().languagePack }),
    actions: { errorOccurred },
  } as unknown as ServiceManager;
  const state = new ChatMountState(manager, { width: 800, height: 600 });
  state.connect();
  states.add(state);
  const provider = document.createElement(
    'test-native-input-actions-provider'
  ) as ActionsProvider;
  provider.provider.setValue(state);
  document.body.appendChild(provider);
  await provider.updateComplete;
  const view = document.createElement('cds-aichat-input-actions');
  view.actions = actions;
  view.expanded = expanded;
  view.menuLabel = 'Actions';
  view.transformIcon = vi.fn(() => icon);
  provider.shadowRoot.appendChild(view);
  await view.updateComplete;
  return { view, provider, errorOccurred };
}
function action(
  text: string,
  extra: Partial<ToolbarAction> = {}
): ToolbarAction {
  return { text, icon, id: text, ...extra };
}
async function click(view: InputActions, selector: string) {
  const element = view.querySelector<HTMLElement>(selector);
  expect(element).not.toBeNull();
  element.click();
  await view.updateComplete;
}
/** The text of an action, shown as an icon button or as a menu item. */
function actionText(node: Element): string {
  return node.localName === 'cds-menu-item'
    ? (node as HTMLElement & { label: string }).label
    : node.textContent.trim();
}
function findAction(
  view: InputActions,
  text: string,
  tag = 'cds-icon-button, cds-menu-item'
) {
  const element = [...view.querySelectorAll<HTMLElement>(tag)].find(
    (node) => actionText(node) === text
  );
  expect(element, text).toBeDefined();
  return element;
}
async function clickAction(view: InputActions, text: string, tag?: string) {
  findAction(view, text, tag).click();
  await view.updateComplete;
}

beforeEach(() => {
  setupBeforeEach();
});
afterEach(() => {
  document.body.innerHTML = '';
  states.forEach((state) => state.disconnect());
  states.clear();
  setupAfterEach();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

it('keeps compact labels, icons, disabled rules and action callback behavior', async () => {
  const selected = vi.fn();
  const { view } = await fixture([
    action('Select', { onClick: selected }),
    action('Disabled', { disabled: true }),
  ]);
  expect(view.style.display).toBe('contents');
  const trigger = view.querySelector<HTMLElement>(
    '[data-input-actions-trigger]'
  );
  expect(trigger.querySelector('[slot="tooltip-content"]').textContent).toBe(
    'Actions'
  );
  expect(trigger.hasAttribute('data-offset')).toBe(false);
  await click(view, '[data-input-actions-trigger]');
  const menu = view.querySelector('cds-menu') as HTMLElement & {
    label: string;
  };
  expect(menu.label).toBe('Actions');
  expect(findAction(view, 'Disabled').hasAttribute('disabled')).toBe(true);
  expect(view.transformIcon).toHaveBeenCalledWith(icon, 16);
  await clickAction(view, 'Select');
  expect(selected).toHaveBeenCalledTimes(1);
  expect(view.querySelector('cds-menu')).toBe(null);
  view.disabled = true;
  await view.updateComplete;
  expect(trigger.hasAttribute('disabled')).toBe(true);
});

it.each([undefined, '_blank'])(
  'keeps compact link target %s and skips its callback',
  async (target) => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const callback = vi.fn();
    const { view } = await fixture([
      action('Link', { href: '/target', target, onClick: callback }),
    ]);
    await click(view, '[data-input-actions-trigger]');
    await clickAction(view, 'Link');
    expect(open).toHaveBeenCalledWith('/target', target || '_self');
    expect(callback).not.toHaveBeenCalled();
  }
);

it('keeps fixed actions after the mounted overflow trigger and only trailing ordinary actions in overflow', async () => {
  const { view } = await fixture(
    [
      action('One'),
      action('Fixed', { fixed: true }),
      action('Two'),
      action('Three'),
    ],
    true
  );
  const row = view.querySelector('.cds-aichat-input-inline-actions');
  expect([...row.children].map(actionText)).toEqual([
    'One',
    'Two',
    'Three',
    // The overflow trigger.
    'Actions',
    'Fixed',
  ]);
  expect(findAction(view, 'Fixed').hasAttribute('data-fixed')).toBe(true);
  expect(row.hasAttribute('data-measuring')).toBe(true);
  const call = vi.mocked(connectInputActionsOverflow).mock.calls[0];
  expect(call[1]).toBe(3);
  call[2](2);
  call[3](false);
  await view.updateComplete;
  expect(row.hasAttribute('data-measuring')).toBe(false);
  await click(view, '[data-input-actions-trigger]');
  expect(
    [...view.querySelectorAll('cds-menu-item')].map(
      (item) => (item as HTMLElement & { label: string }).label
    )
  ).toEqual(['Two', 'Three']);
  call[2](0);
  await view.updateComplete;
  expect(view.querySelector('cds-menu')).toBe(null);
  expect(
    view
      .querySelector('[data-input-actions-trigger]')
      .hasAttribute('data-hidden')
  ).toBe(true);
});

it('keeps inline and overflow links, global disabling, and per-action disabling', async () => {
  const open = vi.spyOn(window, 'open').mockImplementation(() => null);
  const { view } = await fixture(
    [
      action('Inline', { href: '/inline' }),
      action('Overflow', { href: '/overflow', target: '_blank' }),
      action('Disabled', { disabled: true }),
    ],
    true
  );
  await clickAction(view, 'Inline');
  expect(open).toHaveBeenCalledWith('/inline', '_self');
  const overflow = vi.mocked(connectInputActionsOverflow).mock.calls[0];
  overflow[2](2);
  await view.updateComplete;
  await click(view, '[data-input-actions-trigger]');
  await clickAction(view, 'Overflow', 'cds-menu-item');
  expect(open).toHaveBeenCalledWith('/overflow', '_blank');
  view.disabled = true;
  await view.updateComplete;
  expect(
    [...view.querySelectorAll('cds-icon-button')].every((button) =>
      button.hasAttribute('disabled')
    )
  ).toBe(true);
});

it('releases each layout owner on menu close, count changes, detach, and reconnect', async () => {
  const { view, provider } = await fixture([action('One')], true);
  const initialOverflow = vi.mocked(connectInputActionsOverflow).mock.results[0]
    .value;
  view.actions = [action('Other')];
  await view.updateComplete;
  expect(connectInputActionsOverflow).toHaveBeenCalledTimes(1);
  view.actions = [action('One'), action('Two')];
  await view.updateComplete;
  expect(initialOverflow).toHaveBeenCalledTimes(1);
  const overflowCall = vi.mocked(connectInputActionsOverflow).mock.calls[1];
  overflowCall[2](1);
  await view.updateComplete;
  await click(view, '[data-input-actions-trigger]');
  const releaseMenu = vi.mocked(connectInputActionsMenu).mock.results[0].value;
  view
    .querySelector('cds-menu')
    .dispatchEvent(new CustomEvent('cds-menu-closed'));
  await view.updateComplete;
  expect(releaseMenu).toHaveBeenCalledTimes(1);
  const releaseOverflow = vi.mocked(connectInputActionsOverflow).mock.results[1]
    .value;
  view.remove();
  expect(releaseOverflow).toHaveBeenCalledTimes(1);
  provider.shadowRoot.appendChild(view);
  await view.updateComplete;
  expect(connectInputActionsOverflow).toHaveBeenCalledTimes(3);
});

it('returns focus to the trigger after Escape closes the menu and leaves a blur alone', async () => {
  const { view } = await fixture([action('One')]);
  const trigger = view.querySelector<HTMLElement>(
    '[data-input-actions-trigger]'
  );
  const focusTrigger = vi.spyOn(trigger, 'focus');
  const closeWith = async (triggerEventType: string, before = () => {}) => {
    await click(view, '[data-input-actions-trigger]');
    const menu = view.querySelector('cds-menu') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    expect(menu).not.toBeNull();
    // Let the menu finish opening, including its own initial focus.
    await menu.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    before();
    // Carbon fires the close event twice when the first isn't canceled.
    for (let count = 0; count < 2; count++) {
      menu.dispatchEvent(
        new CustomEvent('cds-menu-closed', { detail: { triggerEventType } })
      );
    }
    await view.updateComplete;
    expect(view.querySelector('cds-menu')).toBeNull();
  };

  await closeWith('keydown');
  expect(focusTrigger).toHaveBeenCalled();

  focusTrigger.mockClear();
  const outside = document.createElement('button');
  document.body.appendChild(outside);
  // A blur closes the menu after focus has already moved elsewhere.
  await closeWith('focusout', () => outside.focus());
  expect(focusTrigger).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(outside);
});

it.each([false, true])(
  'preserves callback exceptions with expanded=%s and ignores detached action nodes',
  async (expanded) => {
    const failure = new Error('action failed');
    const selected = vi.fn(() => {
      throw failure;
    });
    const { view, errorOccurred } = await fixture(
      [action('One', { onClick: selected })],
      expanded
    );
    if (!expanded) {
      await click(view, '[data-input-actions-trigger]');
    }
    const button = findAction(view, 'One');
    const uncaught = vi.fn((event: ErrorEvent) => {
      if (event.error === failure) {
        event.preventDefault();
      }
    });
    window.addEventListener('error', uncaught);
    try {
      button.click();
      await view.updateComplete;
      expect(uncaught).toHaveBeenCalledTimes(1);
      expect(uncaught.mock.calls[0][0].error).toBe(failure);
      expect(errorOccurred).not.toHaveBeenCalled();
      expect(view.querySelector('[data-input-actions-trigger]')).not.toBeNull();
      expect(view.querySelector('cds-menu')).toBeNull();
      view.remove();
      button.click();
      expect(selected).toHaveBeenCalledTimes(1);
      expect(errorOccurred).not.toHaveBeenCalled();
      expect(uncaught).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('error', uncaught);
    }
  }
);
