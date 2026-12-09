/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import Processing from '@carbon/ai-chat-components/es/components/aichat-processing/aichat-processing.js';
import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';

export async function proveReactScopedRegistryBoundary() {
  const registry = new CustomElementRegistry();
  const globalName = 'caic-react-global-processing';
  const privateName = 'caic-react-private-processing';
  defineCustomElement(Processing, { name: globalName });
  defineCustomElement(Processing, { name: privateName, registry });
  const reactHost = document.createElement('div');
  const parserHost = document.createElement('div');
  document.body.append(reactHost, parserHost);
  const reactShadow = reactHost.attachShadow({
    mode: 'open',
    customElementRegistry: registry,
  });
  const parserShadow = parserHost.attachShadow({
    mode: 'open',
    customElementRegistry: registry,
  });
  const root = createRoot(reactShadow);
  try {
    flushSync(() =>
      root.render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(globalName),
          React.createElement(privateName)
        )
      )
    );
    parserShadow.innerHTML = `<${privateName}></${privateName}>`;
    const global = reactShadow.querySelector(globalName);
    const privateReact = reactShadow.querySelector(privateName);
    const privateParsed = parserShadow.firstElementChild;
    await Promise.all([global.updateComplete, privateParsed.updateComplete]);
    const result = {
      reactGlobalRendered:
        global instanceof Processing &&
        global.shadowRoot.querySelector('svg') !== null,
      reactPrivateRendered:
        privateReact instanceof Processing || privateReact.shadowRoot !== null,
      parsedPrivateRendered:
        privateParsed instanceof Processing &&
        privateParsed.shadowRoot.querySelector('svg') !== null,
      privateDefinedGlobally: customElements.get(privateName) !== undefined,
    };
    if (
      !result.reactGlobalRendered ||
      result.reactPrivateRendered ||
      !result.parsedPrivateRendered ||
      result.privateDefinedGlobally
    ) {
      throw new Error(
        `React scoped registry boundary changed: ${JSON.stringify(result)}`
      );
    }
    return result;
  } finally {
    flushSync(() => root.unmount());
    reactHost.remove();
    parserHost.remove();
  }
}
