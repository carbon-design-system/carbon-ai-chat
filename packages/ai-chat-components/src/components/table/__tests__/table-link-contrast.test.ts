/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html, fixture, expect, waitUntil } from '@open-wc/testing';
import { resetMouse, sendMouse } from '@web/test-runner-commands';
import '@carbon/ai-chat-components/es/components/table/index.js';
import type CDSAIChatTable from '@carbon/ai-chat-components/es/components/table/src/table.js';

/**
 * axe misreads the backgrounds of Carbon's shadow-DOM table rows, so these
 * tests compute contrast from computed styles. The cell background is
 * composited up the flat tree, the way the browser paints it.
 */

type RGBA = { r: number; g: number; b: number; a: number };

function parseColor(value: string): RGBA {
  const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number);
  return { r, g, b, a };
}

function blend(top: RGBA, bottom: RGBA): RGBA {
  const mix = (front: number, back: number) =>
    front * top.a + back * (1 - top.a);
  return {
    r: mix(top.r, bottom.r),
    g: mix(top.g, bottom.g),
    b: mix(top.b, bottom.b),
    a: 1,
  };
}

function luminance({ r, g, b }: RGBA) {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function flatParent(node: Element): Element | null {
  return (
    node.assignedSlot ??
    node.parentElement ??
    ((node.getRootNode() as ShadowRoot).host || null)
  );
}

function paintedBackground(node: Element): RGBA {
  const layers: RGBA[] = [];
  for (let current: Element | null = node; current;) {
    const color = parseColor(getComputedStyle(current).backgroundColor);
    if (color.a > 0) {
      layers.push(color);
      if (color.a === 1) {
        break;
      }
    }
    current = flatParent(current);
  }
  return layers
    .reverse()
    .reduce(
      (bottom, top) => blend(top, bottom),
      parseColor('rgb(255,255,255)')
    );
}

function linkContrast(link: HTMLAnchorElement) {
  const text = luminance(parseColor(getComputedStyle(link).color));
  const background = luminance(paintedBackground(link));
  const ratio =
    (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);
  return Math.round(ratio * 100) / 100;
}

/**
 * The theme tokens a table row and its links read, as `@carbon/themes`
 * defines them for White and Gray 90 at layer one. `@carbon/themes` can't be
 * imported here, because it loads a CommonJS dependency.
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
        'the striped row did not render'
      );
      return table;
    }

    it(`keeps links at 4.5:1 on a striped row in ${themeName}`, async () => {
      const table = await renderTable();
      const link = table.shadowRoot!.querySelector<HTMLAnchorElement>(
        'cds-table-row[even] a'
      )!;

      expect(linkContrast(link)).to.be.at.least(4.5);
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
      await waitUntil(
        () => JSON.stringify(paintedBackground(link)) !== restingBackground,
        'the row did not take its hover background'
      );
      // Let the background transition settle.
      await new Promise((resolve) => setTimeout(resolve, 300));

      expect(linkContrast(link)).to.be.at.least(4.5);
    });
  });
});
