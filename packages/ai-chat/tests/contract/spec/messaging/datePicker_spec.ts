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
  MessageResponseTypes,
  MessageSendSource,
  PageObjectId,
} from '../../../../src/aiChatEntry';
import {
  byTestId,
  contractChat,
  contractSetup,
  fakeBackend,
  pause,
  responseOf,
  sendSources,
} from '../../helpers';

const ERROR = 'Enter a valid date (mm/dd/yyyy)';

/** Every element under `root`, through open shadow roots. */
function* walk(root: ParentNode): Generator<Element> {
  for (const element of Array.from(root.querySelectorAll('*'))) {
    yield element;
    if (element.shadowRoot) {
      yield* walk(element.shadowRoot);
    }
  }
}

const panel = () => byTestId(PageObjectId.MAIN_PANEL) as HTMLElement;

/** The date text box the date response renders. */
const dateBox = () =>
  [...walk(panel())].find(
    (element) => element instanceof HTMLInputElement && element.type === 'text'
  ) as HTMLInputElement;

/** The confirm button, or undefined while the date response hides it. */
const confirmButton = () =>
  [...walk(panel())].find(
    (element) =>
      element.textContent?.trim() === 'Confirm date' &&
      element.tagName.toLowerCase().includes('button')
  ) as HTMLElement | undefined;

/** The text the box's description points at, which is how a screen reader reaches the error. */
function describedError(box: HTMLInputElement) {
  const id = box.getAttribute('aria-describedby');
  const node = id ? (box.getRootNode() as ShadowRoot).getElementById(id) : null;
  return node?.textContent?.replace(/\s+/g, ' ').trim();
}

/** Everything the assertive live regions have been told. */
const assertiveText = () =>
  [...walk(document.body)]
    .filter((element) => element.getAttribute('aria-live') === 'assertive')
    .map((region) => region.textContent?.trim())
    .filter(Boolean)
    .join(' ');

/** Types into the box and commits with Enter, as a person would. */
async function typeAndEnter(box: HTMLInputElement, text: string) {
  await act(async () => {
    box.focus();
    box.value = text;
    box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    box.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        composed: true,
      })
    );
  });
  await pause(20);
}

async function showDatePicker(
  backend = fakeBackend({ autoResolve: true }),
  locale?: string
) {
  const { instance } = await contractChat({
    openChatByDefault: true,
    locale,
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
  });
  await act(() =>
    instance.messaging.addMessage(
      responseOf('r-date', [{ response_type: MessageResponseTypes.DATE }])
    )
  );
  await waitFor(() => expect(dateBox()).toBeTruthy());
  return { backend, box: dateBox() };
}

// @covers response-type.date
describe('date response typed input', () => {
  contractSetup();

  it.each(['14/40/2025', '02/30/2025'])(
    'flags %s instead of confirming the date flatpickr rolls it into',
    async (typed) => {
      const { box } = await showDatePicker();
      await typeAndEnter(box, typed);

      expect(box.getAttribute('aria-invalid')).toBe('true');
      expect(describedError(box)).toBe(ERROR);
      expect(confirmButton()).toBeUndefined();
      expect(box.value).toBe(typed);
    }
  );

  it('flags typed text when focus leaves the field', async () => {
    const { box } = await showDatePicker();
    await act(async () => {
      box.focus();
      box.value = '14/40/2025';
      box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      box.blur();
    });
    await pause(20);

    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(describedError(box)).toBe(ERROR);
    expect(confirmButton()).toBeUndefined();
  });

  it('announces the error assertively', async () => {
    const { box } = await showDatePicker();
    await typeAndEnter(box, '14/40/2025');
    await waitFor(() => expect(assertiveText()).toContain(ERROR));
  });

  it('announces the error once when Enter is followed by blur', async () => {
    const { box } = await showDatePicker();
    // The announcer rotates regions and clears the others, so count the writes rather than the text.
    let writes = 0;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        writes += Array.from(record.addedNodes).filter((node) =>
          node.textContent?.includes(ERROR)
        ).length;
      }
    });
    [...walk(document.body)]
      .filter((element) => element.getAttribute('aria-live') === 'assertive')
      .forEach((region) => observer.observe(region, { childList: true }));

    await typeAndEnter(box, '14/40/2025');
    await waitFor(() => expect(assertiveText()).toContain(ERROR));
    await act(async () => box.blur());
    await pause(400);
    observer.disconnect();

    expect(writes).toBe(1);
  });

  it('confirms a valid date typed with the locale’s own separator', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { box } = await showDatePicker(backend, 'de');
    await typeAndEnter(box, '17.11.2026');

    expect(box.getAttribute('aria-invalid')).toBeNull();
    await waitFor(() => expect(confirmButton()).toBeDefined());
    await act(async () => confirmButton().click());
    await waitFor(() => expect(backend.requests).toHaveLength(1));

    expect(backend.requests[0].request.input.text).toBe('2026-11-17');
  });

  it('takes the confirm button away when text replaces a valid date', async () => {
    const { box } = await showDatePicker();
    await typeAndEnter(box, '11/17/2026');
    await waitFor(() => expect(confirmButton()).toBeDefined());

    await typeAndEnter(box, 'test');

    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(confirmButton()).toBeUndefined();
  });

  it('confirms a valid typed date and sends it in ISO form', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { box } = await showDatePicker(backend);
    await typeAndEnter(box, '11/17/2026');

    expect(box.getAttribute('aria-invalid')).toBeNull();
    await waitFor(() => expect(confirmButton()).toBeDefined());
    await act(async () => confirmButton().click());
    await waitFor(() => expect(backend.requests).toHaveLength(1));

    expect(backend.requests[0].request.input.text).toBe('2026-11-17');
    expect(sendSources(backend)).toEqual([MessageSendSource.DATE_PICKER]);
  });

  it('clears the error once a valid date is typed', async () => {
    const { box } = await showDatePicker();
    await typeAndEnter(box, '14/40/2025');
    expect(box.getAttribute('aria-invalid')).toBe('true');

    await typeAndEnter(box, '11/17/2026');

    await waitFor(() => expect(box.getAttribute('aria-invalid')).toBeNull());
    expect(describedError(box)).toBeUndefined();
    await waitFor(() => expect(confirmButton()).toBeDefined());
  });

  it('shows no error when the field is cleared', async () => {
    const { box } = await showDatePicker();
    await typeAndEnter(box, '11/17/2026');
    await typeAndEnter(box, '');

    expect(box.getAttribute('aria-invalid')).toBeNull();
    await waitFor(() => expect(confirmButton()).toBeUndefined());
  });
});
