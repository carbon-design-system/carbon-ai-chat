/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import { resetMouse, sendMouse } from '../../../__tests__/browser/input.js';
import '@carbon/ai-chat-components/es/components/table/index.js';
import type CDSAIChatTable from '@carbon/ai-chat-components/es/components/table/src/table.js';
import {
  paintedBackground,
  textContrast,
} from '../../../globals/utils/__tests__/color-contrast.js';

/**
 * The theme tokens a table row and its links read, as `@carbon/themes`
 * defines them for White and Gray 90 at layer one. `@carbon/themes` can't be
 * imported here, because it loads a CommonJS dependency. Copied from
 * `@carbon/themes` 11.84.0; check them again when that version changes.
 */
const themes: Record<string, Record<string, string>> = {
  white: {
    layer: '#f4f4f4',
    'layer-01': '#f4f4f4',
    'layer-accent': '#e0e0e0',
    'layer-accent-01': '#e0e0e0',
    'layer-hover': '#e8e8e8',
    'layer-hover-01': '#e8e8e8',
    'background-hover': 'rgba(141, 141, 141, 0.12)',
    'link-primary': '#0f62fe',
    'link-primary-hover': '#0043ce',
    'link-secondary': '#0043ce',
  },
  g90: {
    layer: '#393939',
    'layer-01': '#393939',
    'layer-accent': '#525252',
    'layer-accent-01': '#525252',
    'layer-hover': '#474747',
    'layer-hover-01': '#474747',
    'background-hover': 'rgba(141, 141, 141, 0.16)',
    'link-primary': '#78a9ff',
    'link-primary-hover': '#a6c8ff',
    'link-secondary': '#a6c8ff',
  },
};

function themeStyle(tokens: Record<string, string>) {
  return [
    ...Object.entries(tokens).map(([name, value]) => `--cds-${name}:${value}`),
    `background:${tokens.layer}`,
  ].join(';');
}

const headers = [{ text: 'Name' }, { text: 'Notes' }];
const rows = [1, 2].map((index) => ({
  cells: [
    {
      text: `Link ${index}`,
      template: html`<a href="#row-${index}">Link ${index}</a>`,
    },
    { text: `Notes ${index}` },
  ],
}));

describe('aichat table link contrast', function () {
  afterEach(async () => {
    await resetMouse();
  });

  Object.entries(themes).forEach(([themeName, theme]) => {
    async function renderTable() {
      const wrapper = await fixture<HTMLDivElement>(
        html`<div style=${themeStyle(theme)}>
          <cds-aichat-table
            .headers=${headers}
            .rows=${rows}></cds-aichat-table>
        </div>`
      );
      const table = wrapper.querySelector<CDSAIChatTable>('cds-aichat-table')!;
      await waitUntil(
        () => table.shadowRoot!.querySelector('cds-table-row[even] a'),
        'the striped row did not render',
        // The table loads its Carbon parts lazily, which is slow on a cold run.
        { timeout: 5000 }
      );
      return table;
    }

    it(`keeps links at 4.5:1 on a striped row in ${themeName}`, async () => {
      const table = await renderTable();
      const link = table.shadowRoot!.querySelector<HTMLAnchorElement>(
        'cds-table-row[even] a'
      )!;

      expect(textContrast(link)).to.be.at.least(4.5);
    });

    it(`keeps links at 4.5:1 on a hovered row in ${themeName}`, async () => {
      const table = await renderTable();
      const row = table.shadowRoot!.querySelector('cds-table-row[odd]')!;
      const link = row.querySelector<HTMLAnchorElement>('a')!;
      const notesCell = row.querySelectorAll('cds-table-cell')[1];
      const restingBackground = JSON.stringify(paintedBackground(link));

      // Point at the row, not the link, so the link keeps its resting color.
      const rect = notesCell.getBoundingClientRect();
      await sendMouse({
        type: 'move',
        position: [
          Math.round(rect.x + rect.width / 2),
          Math.round(rect.y + rect.height / 2),
        ],
      });
      // Wait until the row has left its resting background and two reads in a
      // row agree, so the hover transition has finished.
      let previousBackground = restingBackground;
      await waitUntil(
        () => {
          const background = JSON.stringify(paintedBackground(link));
          const settled =
            background !== restingBackground &&
            background === previousBackground;
          previousBackground = background;
          return settled;
        },
        'the row did not settle on its hover background',
        { interval: 50, timeout: 5000 }
      );

      expect(textContrast(link)).to.be.at.least(4.5);
    });
  });
});
