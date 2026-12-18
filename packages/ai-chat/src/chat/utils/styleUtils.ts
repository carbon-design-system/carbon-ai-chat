/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Chooses the theme classes for the chat's render container.
 */

import { ThemeState } from '../../types/state/ThemeState';
import { CarbonTheme } from '../../types/config/CarbonTheme';

/**
 * Returns the classes for the "cds-aichat--container--render" element. The chat inherits its Carbon theme from
 * the host page, so it adds no Carbon theme class: only a light or dark marker for the theme the page resolves
 * to, and the AI class when AI styling is on.
 */
function getThemeClassNames(themeState: ThemeState) {
  let themeClassnames =
    themeState?.derivedCarbonTheme === CarbonTheme.G90 ||
    themeState?.derivedCarbonTheme === CarbonTheme.G100
      ? 'cds-aichat--dark'
      : 'cds-aichat--light';

  if (themeState?.aiEnabled) {
    themeClassnames += ' cds-aichat--ai-theme';
  }

  return themeClassnames;
}

export { getThemeClassNames };
