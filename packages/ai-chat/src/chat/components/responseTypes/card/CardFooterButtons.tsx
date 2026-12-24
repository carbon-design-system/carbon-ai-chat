/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';

import { CardFooter } from '../../carbon/Card';

/**
 * The footer of a card that holds buttons. Carbon's `cds-card-footer` lays its children out in one row, so the
 * buttons sit in a row of their own that wraps. Each button keeps its own width and moves to a new row instead of
 * overflowing a narrow card.
 */
function CardFooterButtons({ children }: { children: React.ReactNode }) {
  return (
    <CardFooter>
      <div className="cds-aichat--card-footer-buttons">{children}</div>
    </CardFooter>
  );
}

export { CardFooterButtons };
