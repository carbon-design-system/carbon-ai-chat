# Carbon AI Chat Components: 2.0 migration guide

This guide is for apps that import `@carbon/ai-chat-components` directly. If you use the prebuilt chat from `@carbon/ai-chat`, read the `@carbon/ai-chat` 2.0 migration guide on the docs site first. It covers the changes that reach you through the chat.

2.0 moves to the registration model of Carbon Web Components v3. Importing a class file no longer registers its tag. Registration is explicit: you import a barrel, or you call `defineCustomElement`.

Little of this is available in 1.x. Family barrels, such as `components/card/index.js`, already register their elements in 1.x, so you can switch your imports to them today. `defineCustomElement`, the prefixed build command, and the `aichat-*` folders are new in 2.0. Few of the changes below are deprecated in 1.x; [the last table](#deprecations-at-a-glance) marks them.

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

Each family now lives in a folder named `aichat-<name>`. The 1.x paths still work: they forward to the new files, and the 1.x barrels still register. `custom-elements.json` lists modules only under the `aichat-*` paths.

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

## The chat header takes its title and navigation only from slots

`cds-aichat-chat-header` no longer takes title or navigation properties. Put the title in the `title` slot and your navigation controls in the `navigation` slot. The header no longer builds a back button or overflow menu for you.

```diff
- <cds-aichat-chat-header header-title="Assistant" header-name="Help"
-   navigation-type="back" navigation-back-label="Back"></cds-aichat-chat-header>
+ <cds-aichat-chat-header>
+   <div slot="navigation">
+     <cds-icon-button kind="ghost" size="md">
+       <!-- your icon, with slot="icon" -->
+       <span slot="tooltip-content">Back</span>
+     </cds-icon-button>
+   </div>
+   <cds-aichat-truncated-text slot="title" lines="1" type="tooltip"
+     align="bottom-start" value="Assistant Help">
+     Assistant <strong>Help</strong>
+   </cds-aichat-truncated-text>
+ </cds-aichat-chat-header>
```

In right-to-left layouts, set the title's `align` to `bottom-end`. For an overflow menu, slot a `cds-overflow-menu` with a `cds-menu` of `cds-menu-item`s and handle each item's `click`. Stop click propagation on the `cds-menu`, or each item click also toggles the menu. In React, pass the same markup as children of `ChatHeader`; the `navigationBackIcon` and `navigationOverflowIcon` props are gone.

The header no longer sets `data-testid="chat_header"` inside its shadow root. If your tests use it, set it on the `cds-aichat-chat-header` element. It no longer renders `data-testid="header_title"` or `"header_name"` either; add them to your own title markup if your tests use them. The `NavigationOverflowItem` type is gone; use `BaseOverflowMenuItem` from `es/typings/overflow-menu.js`.

`@carbon/ai-chat`'s `header.title` and `header.name` config don't change.

## The toolbar takes its title only from its slot

`cds-aichat-toolbar` no longer takes `titleText` or `nameText`. Put the title in the `title` slot. The toolbar doesn't truncate it; for one line with a tooltip, slot a `cds-aichat-truncated-text`. Its `align` of `bottom-start` becomes `bottom-end` in right-to-left layouts. The toolbar no longer renders `data-testid="header_title"` or `"header_name"`; add them to your own markup if your tests use them.

```diff
- <cds-aichat-toolbar titleText="Orders"></cds-aichat-toolbar>
+ <cds-aichat-toolbar>
+   <cds-aichat-truncated-text slot="title" lines="1" type="tooltip"
+     align="bottom-start" value="Orders">Orders</cds-aichat-truncated-text>
+ </cds-aichat-toolbar>
```

## The transcript and the feedback disclaimer take their markdown through slots

`cds-aichat-transcript` no longer takes `text`, and `cds-aichat-feedback` no longer takes `disclaimer`. Slot the content instead: the transcript's default slot, shown while it's expanded, and the feedback's `disclaimer` slot. The transcript no longer sanitizes its content, so set `sanitize-html` on the markdown you slot.

```diff
- <cds-aichat-transcript text="**Speaker:** Hello"></cds-aichat-transcript>
+ <cds-aichat-transcript>
+   <cds-aichat-markdown sanitize-html markdown="**Speaker:** Hello"></cds-aichat-markdown>
+ </cds-aichat-transcript>
- <cds-aichat-feedback disclaimer="See our [terms](https://example.com)."></cds-aichat-feedback>
+ <cds-aichat-feedback>
+   <cds-aichat-markdown slot="disclaimer" markdown="See our [terms](https://example.com)."></cds-aichat-markdown>
+ </cds-aichat-feedback>
```

These are component properties only. In `@carbon/ai-chat`, a message's `MediaTranscript.text` and `GenericItemMessageFeedbackOptions.disclaimer` still work, and the chat now renders both with its own markdown settings. The transcript is always sanitized.

## Feedback buttons and the chain-of-thought toggle drop `panel-id`

`cds-aichat-feedback-buttons` no longer takes `panelID` (`panel-id`), and `cds-aichat-chain-of-thought-toggle` no longer takes `panelId` (`panel-id`). Neither has changed how the buttons work since the 1.x accessibility fixes. Delete them:

```diff
- <cds-aichat-feedback-buttons panel-id="feedback-details"></cds-aichat-feedback-buttons>
+ <cds-aichat-feedback-buttons></cds-aichat-feedback-buttons>
- <cds-aichat-chain-of-thought-toggle panel-id="cot-panel"></cds-aichat-chain-of-thought-toggle>
+ <cds-aichat-chain-of-thought-toggle></cds-aichat-chain-of-thought-toggle>
```

In React, drop the `panelID` prop from `FeedbackButtons` and the `panelId` prop from `ChainOfThoughtToggle`.

The toggle's `chain-of-thought-toggle` event no longer carries `detail.panelId`. If your handler reads it, use the ID you gave the panel instead. The `cds-aichat-chain-of-thought` container keeps its `panel-id`, and its `chain-of-thought-toggled` event still carries `panelId`.

## The history toolbar's clear label moves to `searchAttributes`

`cds-aichat-history-toolbar` no longer takes `closeButtonLabelText` (`close-button-label-text`). Set the label through the `searchAttributes` property. The default stays "Clear search".

```diff
- toolbar.closeButtonLabelText = 'Clear';
+ toolbar.searchAttributes = { 'close-button-label-text': 'Clear' };
```

In React, pass `searchAttributes={{ 'close-button-label-text': 'Clear' }}` to `HistoryToolbar`.

## The markdown element reads only its `markdown` property

`cds-aichat-markdown` no longer reads markdown from its text content. Text inside it is ignored, with no warning. Use the `markdown` attribute for static source:

```diff
- <cds-aichat-markdown># Hello</cds-aichat-markdown>
+ <cds-aichat-markdown markdown="# Hello"></cds-aichat-markdown>
```

Use the `markdown` property for source that changes:

```diff
- element.textContent = '# Hello';
+ element.markdown = '# Hello';
```

Named slot hosts for `customRenderers` and plugin output still work. The React `Markdown` wrapper doesn't change: it takes the `markdown` prop, or one string or number child.

## Deprecations at a glance

These are removed or moved in 2.0. The last column says which were deprecated in 1.x.

<!-- To add a break: put its ## section above this one, and its row at the end of this table. -->

| 1.x | 2.0 | Deprecated in 1.x |
| --- | --- | --- |
| Class file imports that register their tag | Pure classes. Import the family `index.js` or call `defineCustomElement` | No |
| `components/<name>/` folders | `components/aichat-<name>/`. The 1.x paths forward. See [the folder map](#the-aichat--folders-are-canonical) | No |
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
| `cds-aichat-chat-header` `header-title`, `header-name` | The `title` slot | Yes: JSDoc and Storybook |
| `cds-aichat-chat-header` `navigation-type`, `navigation-back-*`, `navigation-overflow-*` and their properties | The `navigation` slot | Yes: JSDoc and Storybook |
| `NavigationOverflowItem` type | `BaseOverflowMenuItem` | No |
| `data-testid="chat_header"` inside `cds-aichat-chat-header` | Set it on the element | No |
| `data-testid="header_title"`, `"header_name"` in `cds-aichat-chat-header` and `cds-aichat-toolbar` | Add them to your own title markup | No |
| `cds-aichat-toolbar` `titleText`, `nameText` | The `title` slot | No |
| `cds-aichat-transcript` `text` | The default slot | No |
| `cds-aichat-feedback` `disclaimer` | The `disclaimer` slot | No |
| `cds-aichat-feedback-buttons` `panelID`, `panel-id` | Removed. No effect since the 1.x accessibility fixes | Yes: JSDoc |
| `cds-aichat-chain-of-thought-toggle` `panelId`, `panel-id`, and `detail.panelId` in its `chain-of-thought-toggle` event | Removed. Use the ID you gave the panel | Yes: JSDoc |
| `cds-aichat-history-toolbar` `closeButtonLabelText`, `close-button-label-text` | `searchAttributes['close-button-label-text']` | Yes: JSDoc |
| Markdown source as `cds-aichat-markdown` text content | The `markdown` attribute or property | Yes: Storybook |
