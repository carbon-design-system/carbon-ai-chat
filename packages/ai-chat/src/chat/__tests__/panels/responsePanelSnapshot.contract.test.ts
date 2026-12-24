// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need; every case here fails at its first click.
/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import {
  type ButtonItem,
  ButtonItemType,
  GenericItem,
  MessageResponseTypes,
  MessageState,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  pause,
  responseOf,
  shownText,
} from '../helpers/contract';

const TITLE = 'Snapshot panel';
const LABEL = 'Open snapshot panel';
const text = (value: string, id: string): GenericItem => ({
  response_type: MessageResponseTypes.TEXT,
  text: value,
  streaming_metadata: { id },
});
const footer = (label: string, id: string): ButtonItem => ({
  response_type: MessageResponseTypes.BUTTON,
  button_type: ButtonItemType.POST_BACK,
  label,
  value: { input: { text: label } },
  streaming_metadata: { id },
});

// @covers instance.messaging.upsertMessage response-type.button
// The panel shows its button's current panel content: children added, changed, moved, or removed
// after it opened, and a new title.
describe('response panel live content', () => {
  contractSetup();

  async function mountPanel(body: GenericItem[], buttons: ButtonItem[] = []) {
    const onError = vi.fn();
    const { instance } = await contractChat({
      openChatByDefault: true,
      strings: { aria_responsePanel: TITLE },
      messaging: { skipWelcome: true },
      onError,
    });
    async function update(
      nextBody: GenericItem[],
      nextFooter = buttons,
      label = LABEL,
      otherItems: GenericItem[] = [],
      title = TITLE
    ) {
      await act(() =>
        instance.messaging.upsertMessage(
          'snapshot-panel',
          MessageState.COMPLETE,
          () =>
            responseOf('snapshot-panel', [
              {
                response_type: MessageResponseTypes.BUTTON,
                button_type: ButtonItemType.SHOW_PANEL,
                label,
                streaming_metadata: { id: 'root' },
                panel: { title, body: nextBody, footer: nextFooter },
              },
              ...otherItems,
            ])
        )
      );
    }
    await update(body);
    await click(byRole('button', LABEL));
    await waitFor(() => expect(byRole('dialog', TITLE)).not.toBeNull());
    return { instance, update, onError };
  }

  it('shows body children updated and added after it opened', async () => {
    const { update, onError } = await mountPanel([
      text('One', 'one'),
      text('Two', 'two'),
    ]);
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Two')
    );
    await update([
      text('One', 'one'),
      text('Two updated', 'two'),
      text('Three added', 'three'),
    ]);
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Three added')
    );
    expect(shownText(byRole('dialog', TITLE))).toContain('Two updated');
    expect(onError).not.toHaveBeenCalled();
  });

  it('shows a new panel title', async () => {
    const { update, onError } = await mountPanel([text('Body', 'body')]);
    await update([text('Body', 'body')], [], LABEL, [], 'Renamed panel');
    await waitFor(() =>
      expect(shownText(byRole('dialog', 'Renamed panel'))).toContain(
        'Renamed panel'
      )
    );
    expect(shownText(byRole('dialog', 'Renamed panel'))).toContain('Body');
    expect(onError).not.toHaveBeenCalled();
  });

  it('skips a removed opening child without reporting a render error', async () => {
    const { update, onError } = await mountPanel([
      text('One', 'one'),
      text('Two', 'two'),
    ]);
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Two')
    );
    await update([text('One', 'one')]);
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).not.toContain('Two')
    );
    expect(shownText(byRole('dialog', TITLE))).toContain('One');
    await pause();
    expect(onError).not.toHaveBeenCalled();
  });

  it('stays open with its title when its button becomes an item with no panel', async () => {
    const { instance, onError } = await mountPanel([text('Body', 'body')]);
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Body')
    );
    // The text item takes the button's streaming ID, so it keeps the button's local ID.
    await act(() =>
      instance.messaging.upsertMessage(
        'snapshot-panel',
        MessageState.COMPLETE,
        () => responseOf('snapshot-panel', [text('No longer a button', 'root')])
      )
    );
    await waitFor(() => expect(allByRole('button', LABEL)).toHaveLength(0));
    await pause();
    // The body's children went with the button, but the panel keeps the button it opened from.
    expect(shownText(byRole('dialog', TITLE))).toContain(TITLE);
    expect(onError).not.toHaveBeenCalled();
  });

  // @covers instance.messaging.removeMessages
  it('closes when its message is removed', async () => {
    const { instance, onError } = await mountPanel([text('Body', 'body')]);
    await act(() => instance.messaging.removeMessages(['snapshot-panel']));
    await waitFor(() => expect(allByRole('dialog', TITLE)).toHaveLength(0));
    expect(instance.state.get().messages).toHaveLength(0);
    expect(onError).not.toHaveBeenCalled();
  });

  // @covers instance.messaging.removeMessages
  it('closes when its message is removed after an update removed its button', async () => {
    const { instance, onError } = await mountPanel([text('Body', 'body')]);
    await act(() =>
      instance.messaging.upsertMessage(
        'snapshot-panel',
        MessageState.COMPLETE,
        () => responseOf('snapshot-panel', [text('Other', 'other')])
      )
    );
    await waitFor(() => expect(allByRole('button', LABEL)).toHaveLength(0));
    expect(byRole('dialog', TITLE)).not.toBeNull();

    await act(() => instance.messaging.removeMessages(['snapshot-panel']));
    await waitFor(() => expect(allByRole('dialog', TITLE)).toHaveLength(0));
    expect(onError).not.toHaveBeenCalled();
  });

  it('shows a child that arrives in a body that opened empty', async () => {
    const { update, onError } = await mountPanel([]);
    await update([text('Later child', 'later')]);
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Later child')
    );
    expect(onError).not.toHaveBeenCalled();
  });

  it.each(['body', 'footer'])(
    'drops a %s child that moves out of the panel to another parent',
    async (slot) => {
      const body = slot === 'body' ? [text('Before move', 'moving')] : [];
      const buttons =
        slot === 'footer' ? [footer('Before move', 'moving')] : [];
      const { update, onError } = await mountPanel(body, buttons);
      await waitFor(() =>
        expect(shownText(byRole('dialog', TITLE))).toContain('Before move')
      );
      await update([], [], LABEL, [
        {
          response_type: MessageResponseTypes.CARD,
          body: slot === 'body' ? [text('After move', 'moving')] : [],
          footer: slot === 'footer' ? [footer('After move', 'moving')] : [],
        },
      ]);
      await waitFor(() =>
        expect(shownText(byRole('dialog', TITLE))).not.toContain('Before move')
      );
      await pause(250);
      expect(shownText(byRole('dialog', TITLE))).not.toContain('After move');
      expect(onError).not.toHaveBeenCalled();
    }
  );

  it('shows footer buttons updated and added after it opened', async () => {
    const { update, onError } = await mountPanel(
      [text('Body', 'body')],
      [footer('First', 'first'), footer('Second', 'second')]
    );
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Second')
    );
    await update(
      [text('Body', 'body')],
      [
        footer('First', 'first'),
        footer('Second updated', 'second'),
        footer('Third added', 'third'),
      ]
    );
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Third added')
    );
    expect(shownText(byRole('dialog', TITLE))).toContain('Second updated');
    expect(onError).not.toHaveBeenCalled();
  });

  // A cover hides the panel without changing its content, so it shows the update when the cover
  // closes.
  // @covers instance.customPanels.getPanel().open instance.customPanels.getPanel().close
  it('shows an update made while another panel covered it', async () => {
    const { instance, update, onError } = await mountPanel([
      text('Before cover', 'covered'),
    ]);
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Before cover')
    );
    const cover = instance.customPanels.getPanel();
    await act(() =>
      cover.open({ title: 'Cover panel', disableAnimation: true })
    );
    await waitFor(() => expect(byRole('dialog', 'Cover panel')).not.toBeNull());
    await update([text('During cover', 'covered'), text('Added', 'added')]);
    await act(() => cover.close());
    await waitFor(() =>
      expect(shownText(byRole('dialog', TITLE))).toContain('Added')
    );
    expect(shownText(byRole('dialog', TITLE))).toContain('During cover');
    expect(onError).not.toHaveBeenCalled();
  });
});
