/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, fixture } from '@open-wc/testing';
import { css, html, LitElement, unsafeCSS } from 'lit';
import { defineCustomElement } from '../../globals/register.js';
import { stylesForHost } from '../../globals/utils/host-styles.js';
import Card from '../../components/aichat-card/aichat-card.js';
import {
  CDSAIChatButton,
  CDSAIChatButtonSkeleton,
} from '../../components/aichat-button/index.js';
import * as history from '../../components/aichat-history/index.js';
import * as workspace from '../../components/aichat-workspace-shell/index.js';

import InlineError from '../../components/aichat-inline-error/aichat-inline-error.js';
import MessageByline from '../../components/aichat-message-byline/aichat-message-byline.js';
import MessageItemShell from '../../components/aichat-message-item-shell/aichat-message-item-shell.js';
import MessagesShell from '../../components/aichat-messages-shell/aichat-messages-shell.js';
import SystemMessage from '../../components/aichat-system-message/aichat-system-message.js';
import UserAvatar from '../../components/aichat-user-avatar/aichat-user-avatar.js';
import UserMessageContent from '../../components/aichat-user-message-content/aichat-user-message-content.js';
import AudioPlayer from '../../components/aichat-audio-player/aichat-audio-player.js';
import Transcript from '../../components/aichat-audio-player/aichat-transcript.js';
import CardFooter from '../../components/aichat-card/aichat-card-footer.js';
import Feedback from '../../components/aichat-feedback/aichat-feedback.js';
import Launcher from '../../components/aichat-launcher/aichat-launcher.js';
import TruncatedText from '../../components/aichat-truncated-text/aichat-truncated-text.js';
import VideoPlayer from '../../components/aichat-video-player/aichat-video-player.js';

let sequence = 0;
const nextName = () => `custom-styles-${sequence++}`;

async function mount(clazz: typeof LitElement & { is: string }, name: string) {
  defineCustomElement(clazz, { name });
  return fixture<LitElement>(document.createElement(name));
}

const properties = [
  'display',
  'position',
  'flex-direction',
  'padding',
  'border-radius',
  'min-block-size',
  'font-weight',
  'background-color',
];

function appearance(element: Element) {
  const style = getComputedStyle(element);
  return properties.map((property) => style.getPropertyValue(property));
}

describe('custom tag styles', () => {
  it('keeps card styles when its custom name is registered first', async () => {
    const alias = await mount(Card, nextName());
    const normal = await mount(Card, Card.is);
    expect(getComputedStyle(alias).display).to.equal('block');
    expect(appearance(alias)).to.deep.equal(appearance(normal));
  });

  for (const clazz of [CDSAIChatButton, CDSAIChatButtonSkeleton]) {
    it(`keeps ${clazz.is} button shape under an alias`, async () => {
      const normal = await mount(clazz, clazz.is);
      const alias = await mount(clazz, nextName());
      const button = (element: LitElement) =>
        element.shadowRoot!.querySelector('button')!;
      expect(getComputedStyle(button(alias)).borderRadius).to.equal('24px');
      expect(appearance(button(alias))).to.deep.equal(
        appearance(button(normal))
      );
      normal.setAttribute('is-quick-action', '');
      alias.setAttribute('is-quick-action', '');
      await Promise.all([normal.updateComplete, alias.updateComplete]);
      expect(appearance(button(alias))).to.deep.equal(
        appearance(button(normal))
      );
    });
  }

  for (const clazz of [
    ...Object.values(history),
    ...Object.values(workspace),
    InlineError,
    MessageByline,
    MessageItemShell,
    MessagesShell,
    SystemMessage,
    UserAvatar,
    UserMessageContent,
    AudioPlayer,
    Transcript,
    CardFooter,
    Feedback,
    Launcher,
    TruncatedText,
    VideoPlayer,
  ]) {
    it(`keeps ${clazz.is} shared-sheet styles under an alias`, async () => {
      const normal = await mount(clazz, clazz.is);
      const alias = await mount(clazz, nextName());
      expect(appearance(alias)).to.deep.equal(appearance(normal));
      const normalButton = normal.shadowRoot!.querySelector('button');
      const aliasButton = alias.shadowRoot!.querySelector('button');
      if (normalButton) {
        expect(appearance(aliasButton!)).to.deep.equal(
          appearance(normalButton)
        );
      }
    });
  }

  it('preserves host specificity, states, plain host rules, and family isolation', async () => {
    const ownName = nextName();
    const siblingName = nextName();
    class Example extends LitElement {
      static is = ownName;
      static styles = stylesForHost(
        css`
          :host(${unsafeCSS(ownName)}) {
            color: rgb(1, 2, 3);
          }
          :host {
            color: rgb(4, 5, 6);
            display: block;
          }
          :host(${unsafeCSS(siblingName)}) {
            color: rgb(7, 8, 9);
          }
          :host(${unsafeCSS(ownName)}[selected]) span {
            padding: 12px;
          }
          :host([disabled]) span {
            opacity: 0.5;
          }
          :host(${unsafeCSS(ownName)}:focus) span {
            margin: 8px;
          }
        `,
        ownName
      );
      render() {
        return html`<span>Content</span>`;
      }
    }
    const alias = await mount(Example, siblingName);
    const span = alias.shadowRoot!.querySelector('span')!;
    expect(getComputedStyle(alias).color).to.equal('rgb(1, 2, 3)');
    expect(getComputedStyle(alias).display).to.equal('block');
    expect(getComputedStyle(span).padding).to.equal('0px');
    alias.setAttribute('selected', '');
    alias.setAttribute('disabled', '');
    alias.tabIndex = 0;
    alias.focus();
    expect(getComputedStyle(span).padding).to.equal('12px');
    expect(getComputedStyle(span).opacity).to.equal('0.5');
    expect(getComputedStyle(span).margin).to.equal('8px');
  });
});
