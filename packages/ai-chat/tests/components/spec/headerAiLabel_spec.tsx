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
import { enLanguagePack } from '../../../src/types/config/LanguagePack';
import {
  createBaseConfig,
  getChatShadowRoot,
  renderChatAndGetInstance,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

describe('Header AI label', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it('exposes one button, named from the language pack', async () => {
    await renderChatAndGetInstance({
      ...createBaseConfig(),
      openChatByDefault: true,
    });

    const aiLabel = await waitFor(() => {
      const element =
        getChatShadowRoot()?.querySelector<CDSAILabel>('cds-ai-label');
      expect(element).toBeTruthy();
      return element;
    });
    await aiLabel.updateComplete;

    // Carbon renders the label's own button, so the host adds no second one.
    expect(aiLabel.hasAttribute('role')).toBe(false);
    expect(aiLabel.hasAttribute('aria-label')).toBe(false);

    const button = aiLabel.shadowRoot?.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe(
      `AI - ${enLanguagePack.ai_slug_label}`
    );
  });
});
