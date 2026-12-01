/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { unsafeCSS, type CSSResult } from 'lit';

export function stylesForHost(styles: CSSResult, host: string): CSSResult {
  return unsafeCSS(
    styles.cssText.replace(
      /:host\(([\w-]+)(?=[^\w-])/g,
      (selector, tag: string) => {
        // :is keeps the tag's specificity while matching any registered name.
        // Other hosts in a shared sheet must stay inactive, even under aliases.
        return tag === host ? `:host(:is(*, ${tag})` : `${selector}:not(*)`;
      }
    )
  );
}
