/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Shows one Processing class under a global name and a private name. Start at
 * the polyfill import: it must finish before Lit or any element class loads.
 * This leaf-only example does not mount the composite React chat application.
 */
import '@carbon/styles/css/styles.css';

const requestedMode = new URLSearchParams(location.search).get('mode');
const nativeAvailable = 'customElementRegistry' in ShadowRoot.prototype;
const polyfill =
  requestedMode === 'polyfill' ||
  (requestedMode !== 'native' && !nativeAvailable);

if (polyfill) {
  await import('@webcomponents/scoped-custom-element-registry');
}

// Class-only imports avoid the family barrel's automatic global registration.
const [{ default: Processing }, { defineCustomElement }] = await Promise.all([
  import('@carbon/ai-chat-components/es/components/aichat-processing/aichat-processing.js'),
  import('@carbon/ai-chat-components/es/globals/register.js'),
]);

const modeLabel = document.querySelector<HTMLOutputElement>('#mode')!;
modeLabel.textContent = polyfill
  ? 'Polyfill (registry)'
  : 'Native (customElementRegistry)';

if (!polyfill && !nativeAvailable) {
  document.querySelector('#result')!.textContent =
    'This browser does not support native scoped registries. Use the polyfill link.';
} else {
  const registry = new CustomElementRegistry();
  defineCustomElement(Processing, { name: 'demo-global-processing' });
  defineCustomElement(Processing, {
    name: 'demo-private-processing',
    registry,
  });

  const global = document.createElement(
    'demo-global-processing'
  ) as InstanceType<typeof Processing>;
  global.setAttribute('aria-hidden', 'true');
  global.quickLoad = true;
  global.loop = true;
  document.querySelector('#global')!.append(global);

  // These option names belong to different APIs and are not interchangeable.
  const scopedRoot = document
    .querySelector('#scoped')!
    .attachShadow(
      polyfill
        ? ({ mode: 'open', registry } as ShadowRootInit)
        : { mode: 'open', customElementRegistry: registry }
    );
  // Parsing in the scoped root selects its registry; document.createElement does not.
  scopedRoot.innerHTML =
    '<demo-private-processing loop quick-load aria-hidden="true"></demo-private-processing>';
  const scoped = scopedRoot.firstElementChild as InstanceType<
    typeof Processing
  >;
  await Promise.all([global.updateComplete, scoped.updateComplete]);
  document.querySelector('#result')!.textContent =
    customElements.get('demo-private-processing') === undefined
      ? 'The private tag is absent from the global registry.'
      : 'The private tag was registered globally.';

  const toggle = document.querySelector<HTMLButtonElement>('#toggle')!;
  toggle.addEventListener('click', () => {
    const loop = toggle.getAttribute('aria-pressed') !== 'true';
    global.loop = loop;
    scoped.loop = loop;
    toggle.setAttribute('aria-pressed', String(loop));
  });
  toggle.disabled = false;
}
