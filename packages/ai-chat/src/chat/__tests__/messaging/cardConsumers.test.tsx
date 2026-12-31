// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need; Carbon's card and button render their controls in shadow roots.
/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// The response types that draw a card render Carbon's `cds-card` and its
// parts. These checks read the markup, so they're internal tests, not contract
// tests.

import { act, waitFor } from '@testing-library/react';
import {
  ButtonItemType,
  MessageResponseTypes,
  type GenericItem,
} from '../../../aiChatEntry';
import {
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  responseOf,
  shownText,
  textItem,
} from '../helpers/contract';

const IMAGE = 'https://example.com/image.png';

/** Every element under `root` matching `selector`, through shadow roots. */
function deepAll(selector: string, root: ParentNode = document): Element[] {
  const found: Element[] = [];
  for (const element of Array.from(root.querySelectorAll('*'))) {
    if (element.matches(selector)) {
      found.push(element);
    }
    if (element.shadowRoot) {
      found.push(...deepAll(selector, element.shadowRoot));
    }
  }
  return found;
}

function cardWith(text: string): HTMLElement {
  return deepAll('cds-card').find((card) =>
    shownText(card).includes(text)
  ) as HTMLElement;
}

async function mountWith(items: GenericItem[]) {
  const backend = fakeBackend({ autoResolve: true });
  const mount = await contractChat({
    openChatByDefault: true,
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
    strings: {
      previewCard_viewDetails: 'Open details',
      previewCard_viewing: 'Showing details',
    },
  });
  await act(() =>
    mount.instance.messaging.addMessage(responseOf('cards', items))
  );
  return { ...mount, backend };
}

function postBack(label: string, imageURL?: string): GenericItem {
  return {
    response_type: MessageResponseTypes.BUTTON,
    button_type: ButtonItemType.POST_BACK,
    label,
    image_url: imageURL,
    value: { input: { text: label.toLowerCase() } },
  } as GenericItem;
}

describe('card consumers on Carbon card', () => {
  contractSetup();

  it('card response: nested items in the body, footer buttons in a wrapping row in the footer', async () => {
    const { backend, unmount } = await mountWith([
      {
        response_type: MessageResponseTypes.CARD,
        body: [textItem('First nested'), textItem('Second nested')],
        footer: [postBack('Go'), postBack('Wait')],
      } as GenericItem,
    ]);
    try {
      const card = await waitFor(() => {
        const found = cardWith('First nested');
        expect(found).toBeDefined();
        return found;
      });
      const body = card.querySelector('cds-card-body');
      expect(shownText(body)).toContain('First nested');
      expect(shownText(body)).toContain('Second nested');
      const footer = card.querySelector('cds-card-footer');
      const buttons = Array.from(
        footer.querySelector(':scope > .cds-aichat--card-footer-buttons')
          .children
      );
      expect(buttons.map((button) => button.localName)).toEqual([
        'cds-button',
        'cds-button',
      ]);
      expect(buttons.map((button) => button.textContent.trim())).toEqual([
        'Go',
        'Wait',
      ]);
      expect(card.querySelector('cds-card-action')).toBeNull();
      expect(footer).not.toHaveAttribute('has-actions');
      expect(deepAll('cds-aichat-card')).toHaveLength(0);

      await click(buttons[0] as HTMLElement);
      await waitFor(() => expect(backend.requests).toHaveLength(1));
      expect(backend.requests[0].request.input.text).toBe('go');
    } finally {
      await act(async () => unmount());
    }
  });

  it('preview card: a heading title, and a ghost button that shows the viewing state', async () => {
    const { unmount } = await mountWith([
      {
        response_type: MessageResponseTypes.PREVIEW_CARD,
        title: 'Quarterly report',
        subtitle: 'Draft',
        workspace_id: 'report',
      } as GenericItem,
    ]);
    try {
      const card = await waitFor(() => {
        const found = cardWith('Quarterly report');
        expect(found).toBeDefined();
        return found;
      });
      // Carbon's title draws the heading itself, so the title text is its
      // only content: a heading of our own would nest inside Carbon's.
      const title = card.querySelector(
        'cds-card-header cds-card-title'
      ) as HTMLElement;
      expect(title).toHaveProperty('titleLevel', 'h5');
      expect(title).toHaveTextContent('Quarterly report');
      expect(title.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
      await waitFor(() =>
        expect(title.shadowRoot?.querySelector('h5')).not.toBeNull()
      );
      expect(title).toHaveProperty('description', 'Draft');
      const button = card.querySelector(
        'cds-card-footer > .cds-aichat--card-footer-buttons > cds-button'
      ) as HTMLElement & { disabled: boolean };
      expect(button).toHaveAttribute('kind', 'ghost');
      expect(button).toHaveTextContent('Open details');
      expect(button.disabled).toBe(false);

      await click(button);
      await waitFor(() => expect(button).toHaveTextContent('Showing details'));
      expect(button.disabled).toBe(true);
    } finally {
      await act(async () => unmount());
    }
  });

  it('image choice: a clickable card with an aria-label, no pressed state, that still sends', async () => {
    const { backend, unmount } = await mountWith([
      {
        response_type: MessageResponseTypes.OPTION,
        title: 'Pick one',
        options: [],
      } as GenericItem,
      postBack('Blue', IMAGE),
    ]);
    try {
      const card = await waitFor(() => {
        const found = deepAll('cds-card[clickable]')[0] as HTMLElement;
        expect(found).toBeDefined();
        return found;
      });
      expect(card).toHaveAttribute('aria-label', 'Blue');
      expect(card).not.toHaveAttribute('href');
      expect(card.querySelector('cds-card-media img')).toHaveAttribute(
        'src',
        IMAGE
      );
      expect(deepAll('[aria-pressed]', card)).toHaveLength(0);

      await click(card);
      await waitFor(() => expect(backend.requests).toHaveLength(1));
      expect(backend.requests[0].request.input.text).toBe('blue');
    } finally {
      await act(async () => unmount());
    }
  });

  it('linked image: an href card with the link target and rel', async () => {
    const { unmount } = await mountWith([
      {
        response_type: MessageResponseTypes.BUTTON,
        button_type: ButtonItemType.URL,
        label: 'Docs',
        url: 'https://example.com/docs',
        target: '_blank',
        image_url: IMAGE,
      } as GenericItem,
    ]);
    try {
      const card = await waitFor(() => {
        const found = deepAll('cds-card[href]')[0] as HTMLElement;
        expect(found).toBeDefined();
        return found;
      });
      expect(card).toHaveAttribute('href', 'https://example.com/docs');
      expect(card).toHaveAttribute('target', '_blank');
      expect(card).toHaveAttribute('rel', 'noopener noreferrer');
      expect(card).not.toHaveAttribute('clickable');
    } finally {
      await act(async () => unmount());
    }
  });

  it('audio: the player in the card media with its label, the transcript in the body', async () => {
    const { unmount } = await mountWith([
      {
        response_type: MessageResponseTypes.AUDIO,
        source: 'https://example.com/clip.mp3',
        title: 'Clip title',
        alt_text: 'Clip label',
        file_accessibility: {
          transcript: { text: 'Spoken words' },
        },
      } as GenericItem,
    ]);
    try {
      const card = await waitFor(() => {
        const found = deepAll('cds-card').find((each) =>
          each.querySelector('cds-card-media')
        ) as HTMLElement;
        expect(found).toBeDefined();
        return found;
      });
      expect(
        card.querySelector('cds-card-media > [aria-label="Clip label"]')
      ).not.toBeNull();
      expect(
        card.querySelector('cds-card-header cds-card-title')
      ).toHaveTextContent('Clip title');
      expect(
        card.querySelector('cds-card-body cds-aichat-transcript')
      ).not.toBeNull();
    } finally {
      await act(async () => unmount());
    }
  });
});
