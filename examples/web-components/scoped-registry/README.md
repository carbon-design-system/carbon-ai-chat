# Scoped registry

Render one Processing leaf class under separate global and private tag names.

## What this example shows

- A global indicator and a scoped indicator render on the same page.
- Both indicators respond to the same keyboard-accessible toggle.
- The private tag stays absent from the global registry.
- Native and polyfill modes run on separate page loads with their own shadow-root options.

## When to use this pattern

- Register a standalone leaf component in a shadow root you control.
- Check scoped registration without assuming it isolates a full component tree.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `CDSAIChatProcessing` | element class | Renders the same leaf under two tag names. |
| `defineCustomElement` | function | Registers a class with an explicit name and registry. |
| `CustomElementRegistry` | browser API | Holds the private tag definition. |
| `Element.attachShadow` | browser API | Uses `customElementRegistry` natively or `registry` with the polyfill. |
| `ShadowRoot.innerHTML` | browser API | Parses the private tag inside its registry's scope. |
| `loop` | property | Switches both indicators to their looping variant. |
| `quick-load` | attribute | Removes the indicators' entry delay. |

## Run it

From the repository root:

```bash
npm install
npm run aiChat:build
npm run start --workspace=@carbon/ai-chat-examples-web-components-scoped-registry
```

The example uses native scoped registries when available and loads the polyfill otherwise. Use the mode links to choose explicitly. Each link reloads the page: the polyfill patches browser globals and must load before Lit or any element class. The polyfill is a development dependency of this example and the component tests, not a runtime dependency of either published chat package.

Start reading at `src/main.ts`. Its class-only import avoids a family barrel, which registers tags globally as a side effect. The example uses a leaf rather than the full chat host because scoped registration is the concern being shown.

## Scope limits

The native `customElementRegistry` option and the polyfill's `registry` option are not interchangeable. An unknown option can be ignored and leave a private tag unupgraded. Passing a polyfill registry to the native option on a browser with native support can throw instead. A registry lookup alone does not prove rendering works.

A component that creates its own shadow root without a registry uses the global registry for that root. Registering only the outer component privately does not isolate its children. Register each child and bind every root yourself if you own that entire rendering path.

React creates custom elements through `document.createElement`. Mounting React inside a scoped shadow root does not make that call use the root's registry. Native browser APIs also offer an explicit `document.createElement` registry option, but React does not supply it.

For full chat trees or multiple package versions on one page, use the [build-time prefix commands](../../../docs/prefix-build.md). This example does not propagate a registry through chat internals.
