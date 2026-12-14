/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { waitFor } from '@testing-library/react';
import type CDSAILabel from '@carbon/web-components/es/components/ai-label/ai-label.js';
import { enLanguagePack } from '../../../../types/config/LanguagePack.js';
import {
  createBaseConfig,
  applyConfigChange,
  getChatShadowRoot,
  renderChatAndGetInstanceWithStore,
  setupAfterEach,
  setupBeforeEach,
} from '../../../__tests__/helpers/chat.js';

describe('Header AI label', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  async function renderAILabel(strings?: { ai_slug_label: string }) {
    const { store } = await renderChatAndGetInstanceWithStore({
      ...createBaseConfig(),
      openChatByDefault: true,
      ...(strings ? { strings } : {}),
    });

    const aiLabel = await waitFor(() => {
      const element =
        getChatShadowRoot()?.querySelector<CDSAILabel>('cds-ai-label');
      expect(element).toBeTruthy();
      return element;
    });
    await aiLabel.updateComplete;
    return { aiLabel, store };
  }

  it('exposes one button, named from the language pack', async () => {
    const { aiLabel } = await renderAILabel();

    // Carbon renders the label's own button, so the host adds no second one.
    expect(aiLabel.hasAttribute('role')).toBe(false);
    expect(aiLabel.hasAttribute('aria-label')).toBe(false);

    const button = aiLabel.shadowRoot?.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe(
      `AI - ${enLanguagePack.ai_slug_label}`
    );
  });

  it("falls back to Carbon's button name when the label is empty", async () => {
    const { aiLabel } = await renderAILabel({ ai_slug_label: '' });
    const carbonDefault = (document.createElement('cds-ai-label') as CDSAILabel)
      .buttonLabel;

    const button = aiLabel.shadowRoot?.querySelector('button');
    expect(carbonDefault).toBeTruthy();
    expect(button?.getAttribute('aria-label')).toBe(`AI - ${carbonDefault}`);
  });

  it("restores Carbon's button name when a live label becomes empty", async () => {
    const { aiLabel, store } = await renderAILabel({
      ai_slug_label: 'Custom label',
    });
    const button = aiLabel.shadowRoot?.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('AI - Custom label');
    const carbonDefault = (document.createElement('cds-ai-label') as CDSAILabel)
      .buttonLabel;

    applyConfigChange(store, { strings: { ai_slug_label: '' } });
    await waitFor(() => expect(aiLabel.buttonLabel).toBe(carbonDefault));
    await aiLabel.updateComplete;
    expect(button?.getAttribute('aria-label')).toBe(`AI - ${carbonDefault}`);
  });
});
