/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A carousel shows one card at a time in both text directions, and its buttons
 * bring the next card in from the end side. The checks read where the cards
 * are drawn and where focus lands, so they run in a browser.
 */

import { act } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';

import {
  ButtonItemType,
  GenericItem,
  MessageResponseTypes,
} from '../../../aiChatEntry';
import { byRole, responseOf, textItem } from '../helpers/contract';
import {
  DIRECTIONS,
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  openChat,
} from '../helpers/browserFocus';
import { emulateReducedMotion } from '../helpers/browserMedia';

const CARDS = ['One', 'Two', 'Three'];

const CAROUSEL = {
  response_type: MessageResponseTypes.CAROUSEL,
  items: CARDS.map((name) => ({
    response_type: MessageResponseTypes.CARD,
    body: [textItem(`Card ${name}`)],
    footer: [
      {
        response_type: MessageResponseTypes.BUTTON,
        label: `Pick ${name}`,
        button_type: ButtonItemType.CUSTOM_EVENT,
      },
    ],
  })),
} as GenericItem;

const SEARCH = {
  response_type: MessageResponseTypes.CONVERSATIONAL_SEARCH,
  text: 'An answer',
  citations: CARDS.map((name) => ({ title: name, text: `Source ${name}` })),
} as GenericItem;

const STRINGS = {
  carousel_nextNavButton: 'Next card',
  carousel_prevNavButton: 'Previous card',
  conversationalSearch_toggleCitations: 'Sources',
};

const next = () => byRole('button', STRINGS.carousel_nextNavButton);
const previous = () => byRole('button', STRINGS.carousel_prevNavButton);

/** The cards, in order, once the carousel has started. */
function slides(): HTMLElement[] {
  const carousel = deepQuerySelector(document.body, 'cds-aichat-carousel');
  return [...(carousel?.querySelectorAll<HTMLElement>('[data-index]') ?? [])];
}

/**
 * How far a card's end edge sits from the end edge of the view, in view
 * widths: 0 in view, above 0 past the end side, below 0 toward the start.
 */
function offset(slide: HTMLElement): number {
  const box = slide.getBoundingClientRect();
  const view = slide.parentElement.getBoundingClientRect();
  return document.documentElement.dir === 'rtl'
    ? (view.left - box.left) / view.width
    : (box.right - view.right) / view.width;
}

/** The names of the cards that show in the view. */
function cardsInView(): string[] {
  return CARDS.filter((_name, index) => {
    const slide = slides()[index];
    return (
      slide &&
      slide.getBoundingClientRect().height > 0 &&
      getComputedStyle(slide).visibility === 'visible' &&
      Math.abs(offset(slide)) < 0.01
    );
  });
}

const untilInView = (name: string) =>
  expect.poll(cardsInView, FOCUS_WAIT).toEqual([name]);

const cardAnimations = () => slides().flatMap((slide) => slide.getAnimations());

/** Holds the first two cards half way through a move, and reads their sides. */
function sidesHalfWay(): string[] {
  const animations = cardAnimations();
  for (const animation of animations) {
    animation.pause();
    animation.currentTime =
      Number(animation.effect.getComputedTiming().duration) / 2;
  }
  const sides = slides()
    .slice(0, 2)
    .map((slide) => {
      const side = Math.sign(offset(slide));
      return ['start', 'in view', 'end'][side + 1];
    });
  animations.forEach((animation) => animation.play());
  return sides;
}

/** Waits until every card has finished its move. */
const untilStill = () =>
  expect.poll(cardAnimations, FOCUS_WAIT).toHaveLength(0);

async function openCarousel(
  host: (typeof HOSTS)[number],
  direction: (typeof DIRECTIONS)[number],
  item = CAROUSEL
) {
  const instance = await openChat(host, direction, { strings: STRINGS });
  await act(() => instance.messaging.addMessage(responseOf('r1', [item])));
  if (item === SEARCH) {
    await userEvent.click(
      byRole('button', STRINGS.conversationalSearch_toggleCitations)
    );
  }
  await expect.poll(slides, FOCUS_WAIT).toHaveLength(CARDS.length);
}

focusSetup();

afterEach(() => emulateReducedMotion(null));

describe.each(
  HOSTS.flatMap((host) => DIRECTIONS.map((dir) => ({ host, dir })))
)('a carousel in $host, $dir', ({ host, dir }) => {
  it.each(['no-preference', 'reduce'] as const)(
    'shows one card at a time as its buttons are clicked, with motion set to %s',
    async (motion) => {
      await emulateReducedMotion(motion);
      await openCarousel(host, dir);
      await untilInView('One');
      await userEvent.click(next());
      await untilInView('Two');
      await userEvent.click(next());
      await untilInView('Three');
      await userEvent.click(previous());
      await untilInView('Two');
    }
  );

  it('shows the first source under a search answer', async () => {
    await openCarousel(host, dir, SEARCH);
    await untilInView('One');
  });

  it('moves the cards toward the start on Next, and toward the end on Previous', async () => {
    await emulateReducedMotion('no-preference');
    await openCarousel(host, dir);
    await untilInView('One');
    // Half way, the card on the start side is still leaving or arriving
    // there, and so is the other one on the end side.
    await act(async () => next().click());
    expect(sidesHalfWay()).toEqual(['start', 'end']);
    await untilStill();
    expect(cardsInView()).toEqual(['Two']);
    await act(async () => previous().click());
    expect(sidesHalfWay()).toEqual(['start', 'end']);
    await untilStill();
    expect(cardsInView()).toEqual(['One']);
  });

  it('moves by keyboard and keeps focus on the button', async () => {
    await openCarousel(host, dir);
    await untilInView('One');
    act(() => previous().focus());
    await userEvent.keyboard('{Tab}');
    expect(hasFocus(next())).toBe(true);
    await userEvent.keyboard('{Enter}');
    await untilInView('Two');
    expect(hasFocus(next())).toBe(true);
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(hasFocus(previous())).toBe(true);
    await userEvent.keyboard(' ');
    await untilInView('One');
    expect(hasFocus(previous())).toBe(true);
  });

  it('takes focus from the buttons to the card in view, and no other', async () => {
    await openCarousel(host, dir);
    await untilInView('One');
    await userEvent.click(next());
    await untilInView('Two');
    act(() => previous().focus());
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(hasFocus(byRole('button', 'Pick Two'))).toBe(true);
    // Focus must not scroll the cards out of place.
    expect(cardsInView()).toEqual(['Two']);
  });
});
