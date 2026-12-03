/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The two ways an element reaches a registry: its family barrel, and
// `defineCustomElement` under a tag you choose. Prose lives in register.mdx.

import { html } from 'lit';
import CDSAIChatSystemMessage from '../../src/components/aichat-system-message/aichat-system-message';
import { defineCustomElement } from '../../src/globals/register';
import hostStyles from './register-story.scss?lit';

// Default registration through the family barrel.
import '../../src/components/aichat-system-message/index';

// The same element under a second tag. The subclass carries host styles for
// the new tag; without them the element loses its centered layout.
class AcmeSystemMessage extends CDSAIChatSystemMessage {
  static get is() {
    return 'acme-system-message';
  }

  static styles = [CDSAIChatSystemMessage.styles, hostStyles].flat();
}
defineCustomElement(AcmeSystemMessage);

export default {
  title: 'Introduction/Component registration',
  argTypes: {
    text: {
      control: 'text',
      description: 'Story-only. The text slotted into the default slot.',
    },
  },
  args: {
    text: 'The agent joined the conversation',
  },
};

export const DefaultRegistration = {
  render: (args) =>
    html`<cds-aichat-system-message>${args.text}</cds-aichat-system-message>`,
};

export const CustomTagName = {
  render: (args) =>
    html`<acme-system-message>${args.text}</acme-system-message>`,
};
