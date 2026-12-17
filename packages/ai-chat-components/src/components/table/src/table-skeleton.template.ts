/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '@carbon/web-components/es/components/data-table/table-skeleton.js';

import { html } from 'lit';

/**
 * Table skeleton view logic.
 */
function tableSkeletonTemplate(rowCount = 5) {
  // Can add header names to the skeleton if we want to
  // https://web-components.carbondesignsystem.com/?path=/docs/components-datatable-skeleton--overview#custom-headers.
  // Carbon's skeleton puts role="table" on a host that renders a native table,
  // so screen readers would find empty nested tables. The placeholder carries
  // no content, so hide it.
  return html`<div class="cds-ai-chat-table-container" aria-hidden="true">
    <cds-table-skeleton
      row-count=${rowCount}
      column-count="2"
      .showHeader=${false}>
    </cds-table-skeleton>
  </div>`;
}

export { tableSkeletonTemplate };
