/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The chat's clickable cards are Carbon's `cds-card` in its `href` and
 * `clickable` modes. Carbon renders the link or button in the card's shadow
 * root. A real browser shows where focus lands, whether it's visible, and
 * what the control is named.
 */

import React from 'react';
import { act, render } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import { CitationCard } from '../CitationCard';
import { Image } from '../../../image/Image';
import { TestChatContext } from '../../../../../__tests__/helpers/context';
import { makeConfigStore } from '../../../../../__tests__/helpers/store';
import {
  accessibleName,
  deepActiveElement,
  roleOf,
} from '../../../../../__tests__/helpers/contract/dom';

const IMAGE =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/%3E';

function renderInChat(children: React.ReactNode) {
  const serviceManager = {
    store: { ...makeConfigStore({}), dispatch: vi.fn() },
  } as any;
  return render(
    <>
      <button type="button">Before</button>
      <TestChatContext serviceManager={serviceManager}>
        {children}
      </TestChatContext>
    </>
  );
}

/** Tabs from the button before the card, and returns what took focus. */
async function tabToCard(container: HTMLElement) {
  container.querySelector<HTMLButtonElement>('button').focus();
  await userEvent.keyboard('{Tab}');
  return deepActiveElement() as HTMLElement;
}

function expectVisibleFocus(control: HTMLElement, card: Element) {
  expect((control.getRootNode() as ShadowRoot).host).toBe(card);
  expect(control.matches(':focus-visible')).toBe(true);
  // Carbon's card shows the browser's focus ring on its link or button.
  expect(getComputedStyle(control).outlineStyle).not.toBe('none');
}

async function settle() {
  await act(async () => {
    await customElements.whenDefined('cds-card');
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

describe('clickable cards on Carbon card', () => {
  it('linked citation: focus lands on the card link, shows, and selects', async () => {
    const onSelectCitation = vi.fn();
    const { container } = renderInChat(
      <CitationCard
        citation={{
          title: 'Linked source',
          text: 'Linked excerpt',
          url: 'https://example.com/page',
        }}
        onSelectCitation={onSelectCitation}
      />
    );
    await settle();
    const card = container.querySelector('cds-card');
    const control = await tabToCard(container);
    expect(roleOf(control)).toBe('link');
    expectVisibleFocus(control, card);
    expect(onSelectCitation).toHaveBeenCalled();
    // Named by the card's text, not the title alone.
    expect(accessibleName(control)).toContain('Linked source');
    expect(accessibleName(control)).toContain('Linked excerpt');
  });

  it('expandable citation: focus lands on the card button, shows, and returns to it', async () => {
    const { container } = renderInChat(
      <CitationCard
        citation={{
          title: 'Expandable source',
          text: 'Expandable excerpt',
          search_result_idx: 0,
        }}
        relatedSearchResult={{ body: 'More of the source' }}
      />
    );
    await settle();
    const card = container.querySelector<HTMLElement>('cds-card[clickable]');
    expect(card).toHaveAttribute('aria-label', 'Expandable source');
    const control = await tabToCard(container);
    expect(roleOf(control)).toBe('button');
    expectVisibleFocus(control, card);
    // Carbon doesn't pass the card's aria-label to its button yet, so the
    // card's text names it.
    expect(accessibleName(control)).toContain('Expandable source');
    expect(accessibleName(control)).toContain('Expandable excerpt');

    container.querySelector<HTMLButtonElement>('button').focus();
    card.focus();
    expect(deepActiveElement()).toBe(control);
  });

  it('image choice: focus lands on the card button and shows', async () => {
    const onClick = vi.fn();
    const { container } = renderInChat(
      <Image
        source={IMAGE}
        title="Blue"
        altText="A blue square"
        onClick={onClick}
      />
    );
    await settle();
    const card = container.querySelector<HTMLElement>('cds-card[clickable]');
    const control = await tabToCard(container);
    expect(roleOf(control)).toBe('button');
    expectVisibleFocus(control, card);
    expect(control).not.toHaveAttribute('aria-pressed');
    expect(accessibleName(control)).toContain('Blue');

    await userEvent.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('disabled image choice: takes no focus and ignores clicks', async () => {
    const onClick = vi.fn();
    const { container } = renderInChat(
      <Image
        source={IMAGE}
        title="Blue"
        altText="A blue square"
        onClick={onClick}
        disabled
      />
    );
    await settle();
    const card = container.querySelector<HTMLElement>('cds-card[clickable]');
    const control =
      card.shadowRoot.querySelector<HTMLElement>('[role="button"]');
    expect(control).toHaveAttribute('aria-disabled', 'true');
    expect(control.tabIndex).toBe(-1);
    control.click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('linked image: focus lands on the card link and shows', async () => {
    const { container } = renderInChat(
      <Image
        source={IMAGE}
        title="Docs"
        altText="Docs preview"
        displayURL="https://example.com/docs"
        isLink
        target="_blank"
      />
    );
    await settle();
    const card = container.querySelector('cds-card[href]');
    const control = await tabToCard(container);
    expect(roleOf(control)).toBe('link');
    expectVisibleFocus(control, card);
    expect(control).toHaveAttribute('href', 'https://example.com/docs');
    expect(control).toHaveAttribute('target', '_blank');
    expect(accessibleName(control)).toContain('Docs');
  });
});
