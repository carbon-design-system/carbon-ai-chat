# Register a leaf element in a private scope

Carbon AI Chat 2.0 exposes `defineCustomElement` with a `registry` option. Use it to register a standalone leaf element in a private custom element registry. For a whole component tree or multiple chat versions on one page, use a [prefixed build](prefix-build.md).

The [scoped-registry example](../examples/web-components/scoped-registry/README.md) renders one Processing class under a global name and a private name. It has separate native and polyfill modes.

## Use the native shadow-root option

Import the class module to control registration. A family barrel such as `aichat-processing/index.js` also registers its default tags globally.

```js
// Requires the 2.0 class exports and native scoped-registry support.
import Processing from '@carbon/ai-chat-components/es/components/aichat-processing/aichat-processing.js';
import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';

const registry = new CustomElementRegistry();
defineCustomElement(Processing, { name: 'app-processing', registry });

const host = document.createElement('div');
document.body.append(host);
const root = host.attachShadow({
  mode: 'open',
  customElementRegistry: registry,
});
root.innerHTML = `
  <span>Working…</span>
  <app-processing quick-load aria-hidden="true"></app-processing>
`;

console.assert(customElements.get('app-processing') === undefined);
```

Create the element inside the scoped root so it uses that root's registry. A plain `document.createElement('app-processing')` uses the global registry. Appending that node to the root does not select the private definition.

Native browsers use `customElementRegistry` in `attachShadow`. The helper's `registry` option selects where to define the class; it does not configure a shadow root. These are two separate API calls. [Chrome's native API guide](https://developer.chrome.com/blog/scoped-registries) shows the platform options.

## Load the polyfill before Lit

The chat packages do not ship the polyfill as a runtime dependency. If your app needs it, install it in your app:

```sh
npm install @webcomponents/scoped-custom-element-registry
```

Load it before Lit or any custom element class. Use dynamic imports to preserve that order:

```js
// Choose this path before loading elements, in a fresh page.
await import('@webcomponents/scoped-custom-element-registry');
const [{ default: Processing }, { defineCustomElement }] = await Promise.all([
  import('@carbon/ai-chat-components/es/components/aichat-processing/aichat-processing.js'),
  import('@carbon/ai-chat-components/es/globals/register.js'),
]);

const registry = new CustomElementRegistry();
defineCustomElement(Processing, { name: 'app-processing', registry });
const host = document.createElement('div');
document.body.append(host);
const root = host.attachShadow({ mode: 'open', registry });
root.innerHTML =
  '<span>Working…</span><app-processing quick-load aria-hidden="true"></app-processing>';
```

The polyfill uses `registry` in `attachShadow`. Native browsers use `customElementRegistry`. A wrong key can leave the tag unupgraded, or throw when native and polyfill objects mix. Choose one path before importing elements. See the [polyfill's setup and limits](https://github.com/webcomponents/polyfills/tree/master/packages/scoped-custom-element-registry).

## Composite components keep their own child registrations

Registering a composite in a private registry only registers that class there. It does not change the tags in its Lit templates or forward the registry into each child shadow root. Carbon AI Chat components do not propagate a private registry through their child trees.

A privately registered composite can therefore still use globally registered children. It does not isolate versions of those children. Use the [standalone components prefix command](prefix-build.md#for-standalone-components) to rename a component tree and its Carbon children together.

## React creates elements through the page registry

React creates host elements with `document.createElement`. It does not pass the native registry option or use the polyfill's scoped creation methods. Inserting those nodes into a scoped shadow root does not change their registry.

The polyfill exposes scoped `createElement`, `createElementNS`, and `importNode` methods on shadow roots. Lit can use its `renderOptions.creationScope`; React has no matching seam. [React's scoped-registry request](https://github.com/facebook/react/issues/28938) closed without that support.

The prebuilt `@carbon/ai-chat` app mounts React inside shadow roots. A scoped registration therefore does not isolate its internal component tree. Use the [coordinated chat prefix command](prefix-build.md#for-chat) for multiple versions on one page.
