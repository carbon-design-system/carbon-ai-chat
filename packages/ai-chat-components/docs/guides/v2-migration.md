# Carbon AI Chat Components: 2.0 migration guide

This guide is for apps that import `@carbon/ai-chat-components` directly. If you use the prebuilt chat from `@carbon/ai-chat`, read the `@carbon/ai-chat` 2.0 migration guide on the docs site first. It covers the changes that reach you through the chat.

2.0 moves to the registration model of Carbon Web Components v3. Importing a class file no longer registers its tag. Registration is explicit: you import a barrel, or you call `defineCustomElement`.

Little of this is available in 1.x. Family barrels, such as `components/card/index.js`, already register their elements in 1.x, so you can switch your imports to them today. `defineCustomElement`, the prefixed build command, and the `aichat-*` folders are new in 2.0. Nothing below is deprecated in 1.x.

For the registration API with running examples, see the Component registration page in this package's Storybook, under Introduction.

## What changes

In 1.x, every element class registered itself when its file loaded. A decorator, `carbonElement`, called `customElements.define()` as the module evaluated.

In 2.0 the class files are pure. Importing one gives you the class and registers nothing for it. Registration moves to the family's barrel, which registers the elements that family renders:

```diff
- import '@carbon/ai-chat-components/es/components/card/src/card.js';
+ import '@carbon/ai-chat-components/es/components/aichat-card/index.js';
```

Some class files import Carbon's own barrels, such as `@carbon/web-components/es/components/button/index.js`. Those imports still register the Carbon `cds-*` children globally, even when you import only the pure class.

To register every element in the package, import the root entry. Like Carbon's package, it has no bare `@carbon/ai-chat-components` export:

```js
import '@carbon/ai-chat-components/es';
```

The package now declares `sideEffects`. Bundlers keep the root entry, the family barrels, and the styles. They can drop class files you import but don't use.

### Find what to change

Search your code for imports that end in a class file instead of `index.js`:

```sh
grep -rnE "@carbon/ai-chat-components/es/components/[^'\"]+/[^/'\"]+\.js" src \
  | grep -v "/index\.js"
```

For each hit, pick by how you use the import:

- **For its side effect only:** import the family's `index.js` instead.
- **For the class:** keep the import, and also import the family's `index.js` or call `defineCustomElement`. The barrels export named classes only, with no default export.
- **A helper or type file,** such as `defs.js`, `types.js`, or a `tiptap/` module: leave it. It never registered anything.

Anything you miss shows up in the browser: an element that matches `:not(:defined)` isn't registered.

### The aichat-\* folders are canonical

Each family now lives in a folder named `aichat-<name>`. The 1.x paths still work: they forward to the new files, and the 1.x barrels still register. The exception is `chain-of-thought/`, which is removed (see [Chain of thought is removed](#chain-of-thought-is-removed)). `custom-elements.json` lists modules only under the `aichat-*` paths.

Most files follow one rule:

| 1.x path under `es/components/` | 2.0 path under `es/components/`     |
| ------------------------------- | ----------------------------------- |
| `<name>/index.js`               | `aichat-<name>/index.js`            |
| `<name>/src/<element>.js`       | `aichat-<name>/aichat-<element>.js` |
| `<name>/src/<helper>.js`        | `aichat-<name>/<helper>.js`         |
| `<name>/src/<dir>/<file>.js`    | `aichat-<name>/<dir>/<file>.js`     |

These folders and files don't follow it:

| 1.x path under `es/components/` | 2.0 path under `es/components/` |
| --- | --- |
| `chat-button/` | `aichat-button/`, with `aichat-button.js` and `aichat-button-skeleton.js` |
| `chat-history/` | `aichat-history/` |
| `chat-history/src/history-<part>.js` | `aichat-history/aichat-history-<part>.js` |
| `chat-shell/` | `aichat-shell/` |
| `chat-shell/src/shell.js` | `aichat-shell/aichat-shell.js` |
| `chat-shell/src/chat-header.js` | `aichat-shell/aichat-chat-header.js` |
| `chat-shell/src/panel.js` | `aichat-shell/aichat-panel.js` |
| `prompt-line/autocomplete/` | `aichat-autocomplete/` |
| `prompt-line/src/autocomplete-controller-element.js` | `aichat-prompt-line/aichat-autocomplete-controller.js` |
| `prompt-line/src/send-control.js` | `aichat-prompt-line/aichat-input-send-control.js` |

## Carbon 12 is required

The package depends on the Carbon 12 prereleases. These are `dependencies`, not peer dependencies:

| Package                  | 1.x        | 2.0              |
| ------------------------ | ---------- | ---------------- |
| `@carbon/web-components` | `^2.58.1`  | `^3.0.0-beta.14` |
| `@carbon/styles`         | `^1.106.0` | `^2.0.0-beta.11` |
| `@carbon/icons`          | `^11.53.0` | `^12.0.0-beta.0` |
| `@carbon/icon-helpers`   | `^10.47.0` | `^11.0.0-beta.0` |
| `@carbon/utilities`      | `^0.30.0`  | `^1.0.0-beta.0`  |

Both copies of Carbon register the same `cds-*` tags, and only the first definition of a tag wins. So if your app uses Carbon web components itself, move it to Carbon 12 too. If you can't, keep this package's Carbon apart with a [prefixed build](#a-prefixed-build-for-the-whole-package).

For your own Carbon code, follow Carbon's [v3 migration guide](https://github.com/carbon-design-system/carbon/blob/next/docs/guides/cwc-v3-migration.md). Its codemods rewrite `@carbon/web-components` imports only. They don't change imports of this package.

What you'll see after the move:

- Menu items with an `href` still navigate, but lose the native link role, middle-click, and "Copy link address".
- The copy button's `aria-label` reads the feedback text while "Copied!" shows.
- Sortable tables sort numeric text by value, so 9 comes before 10.
- This package doesn't load font files. If you load IBM Plex through `@carbon/styles` with `$use-per-family-plex: true`, text renders in IBM Plex Sans 2.0. The default `@ibm/plex` path is unchanged.

## The carbonElement decorator is removed

In 1.x the package exported a self-registering class decorator:

```js
// 1.x
import { carbonElement } from '@carbon/ai-chat-components/es/globals/decorators/index.js';
```

2.0 removes `es/globals/decorators/`. Migrate with one of the options below.

### Option A: use Lit's customElement

If your elements extend `LitElement`, Lit ships an equivalent decorator. Only the import changes:

```diff
- import { carbonElement as customElement } from '@carbon/ai-chat-components/es/globals/decorators/index.js';
+ import { customElement } from 'lit/decorators.js';

  @customElement('my-component')
  class MyComponent extends LitElement {
    // ...
  }
```

`carbonElement` ignored a second `define()` of the same tag. Lit's `customElement` throws a `NotSupportedError` if the tag or class is already registered. If the same module can load twice in your app, drop the decorator and guard the define call, or use Option B, which ignores a repeat:

```js
if (!customElements.get('my-component')) {
  customElements.define('my-component', MyComponent);
}
```

### Option B: pure class and defineCustomElement

Drop the decorator, name the tag in a static `is` getter, and register the class yourself. This is how the package's own elements work in 2.0:

```diff
- import { carbonElement as customElement } from '@carbon/ai-chat-components/es/globals/decorators/index.js';
+ import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';

- @customElement('my-component')
  class MyComponent extends LitElement {
+   static get is() {
+     return 'my-component';
+   }
    // ...
  }
+ defineCustomElement(MyComponent);
```

`defineCustomElement(clazz, { name?, registry? })` takes the tag from `clazz.is` and uses the global `customElements` unless you pass others. Registering the same class under the same tag again does nothing. If another class already owns the tag, the first one stays, and development builds log a warning. The call returns the class, so a barrel can register and re-export it in one step.

## The Sass and TypeScript prefix is cds

The package's `$prefix` Sass variable and the `prefix` export of `es/globals/settings.js` drop the `-aichat` part. If you build selectors or tag names from either one, add the `aichat` segment yourself:

```diff
  @use '@carbon/ai-chat-components/scss/utilities' as *;

- :host(#{$prefix}-card) {
+ :host(#{$prefix}-aichat-card) {
```

```diff
  import prefix from '@carbon/ai-chat-components/es/globals/settings.js';

- const tag = `${prefix}-card`;
+ const tag = `${prefix}-aichat-card`;
```

Tag names and styles keep their values. The `get-name()` and `get-var()` Sass functions still return `--cds-aichat-*` names.

## The es-custom build is removed

1.x published `es-custom/`, a full copy of the package under the fixed `cds-custom` prefix. 2.0 removes it, and `@carbon/ai-chat-components/es-custom/*` imports fail. Three options replace it. Start with the prefixed build.

### A prefixed build, for the whole package

The `create-ai-chat-components-prefixed-build` command writes a copy of this package and of Carbon's web components into your project. It deletes whatever the `--out` folder held before, so give it a folder of its own. It renames every element under your prefix, inner elements included, and rewrites the JavaScript and the styles together:

```sh
npx -p @carbon/ai-chat-components create-ai-chat-components-prefixed-build --prefix acme --out ./vendor/ai-chat-components-acme
```

```diff
- import '@carbon/ai-chat-components/es-custom/components/card/index.js'; // 1.x: <cds-custom-aichat-card>
+ import './vendor/ai-chat-components-acme/ai-chat-components/components/aichat-card/index.js'; // <acme-aichat-card>
```

This package's command has its own name, so it doesn't clash with Carbon's `create-prefixed-build`. Its output has two folders, `ai-chat-components/` and `web-components/`, because it copies Carbon too. Each keeps its source filenames.

- **The prefix** uses lowercase letters, digits, and hyphens, and starts with a letter. The command rejects `cds` and any prefix that starts with `cds-`, so `cds-custom` can't be recreated. Pick a new one, such as `acme`.
- **What takes the prefix:** tag names (`<acme-aichat-card>`, `<acme-button>`), event names (`acme-aichat-…`), and Carbon's `cds--` classes. Design tokens keep `--cds-*`, so your Carbon theme still applies.
- **The copied files import Lit, React, and other packages.** Install them as direct dependencies of the project that holds the output. If the output can't reach one, the command stops and names the package and version to install.
- **Rerun the command** after each upgrade of this package, from a package script or by hand before you commit the output. The ["Keep the generated folder current"](https://chat.carbondesignsystem.com/tag/alpha/docs/documents/Angular.html#keep-the-generated-folder-current) table in the `@carbon/ai-chat` Angular guide compares the two ways.

### A custom tag name, for one leaf element

Passing `name` registers one class under a tag you choose:

```js
import CDSAIChatSystemMessage from '@carbon/ai-chat-components/es/components/aichat-system-message/aichat-system-message.js';
import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';

defineCustomElement(CDSAIChatSystemMessage, { name: 'acme-system-message' });
```

A registry accepts each class once. If the class already has another tag, `defineCustomElement` registers a subclass under the new name, so instances stay `instanceof` the original class.

Use this only for an element that renders no other custom elements. A renamed composite still renders its inner elements under their `cds-*` tags, because those names are fixed at build time.

**A renamed element loses its host styles.** Its `:host(cds-aichat-…)` rules don't match the new tag. Declare a subclass that adds them again for your tag. The Storybook registration page shows a working example. Name the subclass's tag with a static getter, `static get is() { return 'acme-system-message'; }`, as the package's classes do. A `static is` field throws here when TypeScript compiles with `useDefineForClassFields: false`, because the base class defines `is` as a getter.

### A scoped registry, for one leaf element

Passing `registry` registers the class in a `CustomElementRegistry` you own instead of the global one. A shadow root that uses that registry resolves its tags there:

```js
const registry = new CustomElementRegistry();
defineCustomElement(CDSAIChatSystemMessage, { registry });

host.attachShadow({ mode: 'open', customElementRegistry: registry });
```

This needs native browser support or the `@webcomponents/scoped-custom-element-registry` polyfill. It has limits:

- Only the classes you register land in the scoped registry. Any Carbon children a class file imports still register globally.
- Elements that React renders resolve their tags in the global registry.

## Shared modules move to globals/utils

Deep imports from `es/components/shared/` move to `es/globals/utils/`, and `iconTransform` moves under `es/react/`:

| 1.x path | 2.0 path |
| --- | --- |
| `es/components/shared/dynamic-css-var-sheet.js` | `es/globals/utils/dynamic-css-var-sheet.js` |
| `es/components/shared/root-styles.js` | `es/globals/utils/root-styles.js` |
| `es/components/shared/media-utils/script-loader.js` | `es/globals/utils/script-loader.js` |
| `es/globals/utils/iconTransform.js` | `es/react/utils/iconTransform.js` |

## React wrappers check their types

Every React wrapper now types its props, callback payloads, and refs. Unknown props, wrong payload fields, and refs of the wrong type fail your type check. Callback arguments are DOM events, so read the payload from `event.detail`. Import the wrappers from `@carbon/ai-chat-components/react`:

```tsx
import React, { useRef } from 'react';
import { PromptLine } from '@carbon/ai-chat-components/react';
import { PromptLineElement } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/index.js';

function Prompt() {
  const ref = useRef<PromptLineElement>(null);
  return (
    <PromptLine
      ref={ref}
      onChange={(event) => console.log(event.detail.rawValue)}
    />
  );
}
```

CodeSnippet, Toolbar, and ChatHeader still accept React icons in their action props. Markdown still accepts React nodes from its custom renderers. The `AutocompleteController` wrapper is an opt-in import, so a bundle includes it only when you import it.

`es/react/utils/withWebComponentBridge.js` is removed. The wrappers use Lit's native binding instead.

In a DOM-based Jest project, select Lit's browser export. Lit's Node export skips event listeners, so DOM tests that load it miss events and property updates. Keep Node and SSR tests in a separate project that uses Node exports:

```js
// jest.dom.config.cjs
module.exports = {
  testEnvironment: '@happy-dom/jest-environment', // or 'jsdom'
  testEnvironmentOptions: { customExportConditions: ['browser'] },
};
```

## Some public types are narrower

Three types that held a React node are now `unknown`, so the package doesn't depend on React types:

| Type | Field | 1.x | 2.0 |
| --- | --- | --- | --- |
| `LightDomPortalEventDetail` | `reactNode` | `ReactNode` | `unknown` |
| `RenderInLightDomArgs` | `content` | `HTMLElement \| ReactNode` | `unknown` |
| `TriggerSuggestionConfig` | `renderCustomToken` return | `HTMLElement \| ReactNode` | `unknown` |

Code that returns or passes these values still type-checks. Code that reads `reactNode` must narrow it first:

```diff
+ import { isValidElement } from 'react';
  import type { LightDomPortalEventDetail } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/index.js';

  element.addEventListener('cds-aichat-light-dom-portal', ((
    event: CustomEvent<LightDomPortalEventDetail>
  ) => {
-   root.render(event.detail.reactNode);
+   const { reactNode } = event.detail;
+   if (isValidElement(reactNode)) {
+     root.render(reactNode);
+   }
  }) as EventListener);
```

`SuggestionItem.avatar` is now `string | CarbonIcon | ((props: { size: number }) => unknown)`. Icons from `@carbon/icons-react` still fit. A class component doesn't, so wrap it in a function.

Some undocumented implementation fields are now `private`, such as the history toolbar's `_handleNewChatButtonClick`. A subclass that used one fails its type check. Use the element's public properties and events instead.

## Chain of thought is removed

The chain-of-thought elements are gone. Use the reasoning-steps elements to show your agent's tool calls. A step's body takes any markup, so it can hold a tool's input and output. The prebuilt chat drops its `chain_of_thought` message option too. See the message objects page of the `@carbon/ai-chat` 2.0 migration guide.

| Removed element | Use instead |
| --- | --- |
| `cds-aichat-chain-of-thought` | `cds-aichat-reasoning-steps` |
| `cds-aichat-chain-of-thought-step` | `cds-aichat-reasoning-step` |
| `cds-aichat-chain-of-thought-toggle` | `cds-aichat-reasoning-steps-toggle` |
| `cds-aichat-tool-call-data` | None. Put the tool's name, input, and output in the step body |

| Removed React wrapper  | Use instead            |
| ---------------------- | ---------------------- |
| `ChainOfThought`       | `ReasoningSteps`       |
| `ChainOfThoughtStep`   | `ReasoningStep`        |
| `ChainOfThoughtToggle` | `ReasoningStepsToggle` |
| `ToolCallData`         | None                   |

`ReasoningSteps` has no toggle props. Move `ChainOfThought`'s `onToggle` to `ReasoningStepsToggle`'s `onToggle`, and set `open` on the steps from it. Move `onStepToggle` to `onToggle` on each `ReasoningStep`.

These exports are gone too:

| Removed export | Kind |
| --- | --- |
| `CDSAIChatChainOfThought`, `CDSAIChatChainOfThoughtStep`, `CDSAIChatChainOfThoughtToggle`, `CDSAIChatToolCallData` | Element classes, from the root entry |
| `ChainOfThoughtStepStatus` | Enum |
| `ChainOfThoughtOnToggle`, `ChainOfThoughtToggleEventDetail`, `ChainOfThoughtStepToggleEventDetail` | Types |
| `ChainOfThoughtProps` | React wrapper props |

Their events no longer fire. Remove your listeners:

| Removed event | Nearest reasoning-steps event |
| --- | --- |
| `chain-of-thought-toggle` | `reasoning-steps-toggle`, on the toggle |
| `chain-of-thought-toggled` | None. Set `open` on the steps when the toggle fires |
| `chain-of-thought-step-beingtoggled` | `reasoning-step-beingtoggled` |
| `chain-of-thought-step-toggled` | `reasoning-step-toggled` |

These imports are gone, and nothing forwards them:

| Removed import | Use instead |
| --- | --- |
| `es/components/aichat-chain-of-thought/*`, and the 1.x `es/components/chain-of-thought/*` | `es/components/aichat-reasoning-steps/index.js` |
| `es/react/chain-of-thought.js`, `chain-of-thought-step.js`, `chain-of-thought-toggle.js` | `es/react/reasoning-steps.js`, `reasoning-step.js`, `reasoning-steps-toggle.js` |
| `es/react/tool-call-data.js` | None |
| CDN bundle `chain-of-thought.min.js` | `reasoning-steps.min.js` |

A reasoning step has no status yet. Until it does, put your own status icon in its `title` slot, next to the title text. Slotted content replaces the `title` attribute, so an icon alone loses the text.

```diff
- import '@carbon/ai-chat-components/es/components/aichat-chain-of-thought/index.js';
+ import '@carbon/ai-chat-components/es/components/aichat-reasoning-steps/index.js';

- <cds-aichat-chain-of-thought-toggle panel-id="steps"></cds-aichat-chain-of-thought-toggle>
- <cds-aichat-chain-of-thought id="steps" panel-id="steps">
-   <cds-aichat-chain-of-thought-step title="Vector search" status="success">
-     <cds-aichat-tool-call-data tool-name="semantic_search">
-       <div slot="input">{ "query": "user request" }</div>
-       <div slot="output">["doc-1", "doc-2"]</div>
-     </cds-aichat-tool-call-data>
-   </cds-aichat-chain-of-thought-step>
- </cds-aichat-chain-of-thought>
+ <cds-aichat-reasoning-steps-toggle panel-id="steps"></cds-aichat-reasoning-steps-toggle>
+ <cds-aichat-reasoning-steps id="steps">
+   <cds-aichat-reasoning-step title="Vector search">
+     <p><strong>Tool:</strong> semantic_search</p>
+     <p><strong>Input:</strong> { "query": "user request" }</p>
+     <p><strong>Output:</strong> ["doc-1", "doc-2"]</p>
+   </cds-aichat-reasoning-step>
+ </cds-aichat-reasoning-steps>
+ <script>
+   const toggle = document.querySelector('cds-aichat-reasoning-steps-toggle');
+   const steps = document.querySelector('#steps');
+   toggle.addEventListener('reasoning-steps-toggle', (event) => {
+     steps.open = event.detail.open;
+   });
+ </script>
```

## Deprecations at a glance

These are removed or moved in 2.0. None was deprecated in 1.x.

<!-- To add a break: put its ## section above this one, and its row at the end of this table. -->

| 1.x | 2.0 | Deprecated in 1.x |
| --- | --- | --- |
| Class file imports that register their tag | Pure classes. Import the family `index.js` or call `defineCustomElement` | No |
| `components/<name>/` folders | `components/aichat-<name>/`. The 1.x paths forward, except `chain-of-thought/`, which is removed. See [the folder map](#the-aichat--folders-are-canonical) | No |
| `@carbon/web-components` 2 and Carbon 11 packages | Carbon 12: `@carbon/web-components` 3 | No |
| `carbonElement` decorator, `es/globals/decorators/*` | Lit's `customElement`, or a `static get is()` with `defineCustomElement` | No |
| Sass `$prefix` of `cds-aichat` | `cds`. Add the `aichat` segment | No |
| `prefix` of `cds-aichat` in `es/globals/settings.js` | `cds`. Add the `aichat` segment | No |
| `es-custom/*` build (`cds-custom-*`) | `create-ai-chat-components-prefixed-build`, a custom tag name, or a scoped registry | No |
| `es/components/shared/dynamic-css-var-sheet.js` | `es/globals/utils/dynamic-css-var-sheet.js` | No |
| `es/components/shared/root-styles.js` | `es/globals/utils/root-styles.js` | No |
| `es/components/shared/media-utils/script-loader.js` | `es/globals/utils/script-loader.js` | No |
| `es/globals/utils/iconTransform.js` | `es/react/utils/iconTransform.js` | No |
| `es/react/utils/withWebComponentBridge.js` | Removed. Wrappers bind natively | No |
| Untyped React wrapper props, payloads, and refs | Typed. Remove unknown props; read `event.detail` | No |
| `ReactNode` in `LightDomPortalEventDetail.reactNode`, `RenderInLightDomArgs.content`, and the `renderCustomToken` return | `unknown`. Narrow before use | No |
| Class component as `SuggestionItem.avatar` | A function component or a Carbon icon | No |
| Undocumented implementation fields | `private`. Use public properties and events | No |
| `cds-aichat-chain-of-thought`, `cds-aichat-chain-of-thought-step`, `cds-aichat-chain-of-thought-toggle` | `cds-aichat-reasoning-steps`, `cds-aichat-reasoning-step`, `cds-aichat-reasoning-steps-toggle`. See [the chain-of-thought section](#chain-of-thought-is-removed) | No |
| `cds-aichat-tool-call-data` | Removed. Put tool data in the reasoning step body | No |
| `ChainOfThought`, `ChainOfThoughtStep`, `ChainOfThoughtToggle` React wrappers | `ReasoningSteps`, `ReasoningStep`, `ReasoningStepsToggle` | No |
| `ToolCallData` React wrapper | Removed | No |
| `ChainOfThoughtStepStatus`, `ChainOfThoughtOnToggle`, `ChainOfThoughtToggleEventDetail`, `ChainOfThoughtStepToggleEventDetail`, `ChainOfThoughtProps` | Removed | No |
| `chain-of-thought.min.js` CDN bundle | `reasoning-steps.min.js` | No |
