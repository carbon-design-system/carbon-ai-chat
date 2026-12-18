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

## Panels and the shell move focus and announce differently

These change behavior, not API. Apps that build on `cds-aichat-shell` and `cds-aichat-panel` directly may see them:

- **`openend` fires only when a panel shows.** A panel that opens beneath another one used to fire `openend` while hidden, without an animation or under reduced motion, and then report `detail.isReactivation` as `true` when it first showed. It now fires `openend` once, when it first shows, with `detail.isReactivation` set to `false`. Give it initial focus then, as for any other opening.
- **The shell moves focus into a panel that covers it.** When an opening panel makes the content that has focus inert, the shell first focuses the panel's dialog, so focus never drops to the page. If your app sets no focus in its `openend` handler or within the frame after it, the shell then focuses the panel's first control.
- **`focusWorkspaceOnOpen` moves focus into an inline workspace.** It's new. Set it, or the `focus-workspace-on-open` attribute, along with `showWorkspace` when a user's action opens the workspace beside the messages, and the shell moves focus to the workspace's first control, or its region, once its content shows. It's false by default, so an open from code moves no focus. Shown as a panel, the workspace takes a panel's focus either way.
- **Closing an inline workspace returns focus.** When the workspace beside the messages closes with focus inside it, the shell returns focus to what had it when the workspace opened. If that can't take focus, the shell fires `cds-aichat-shell-panel-focus-fallback`, as it does for a closed panel.
- **Covers and uncovers read as what they are.** The shell no longer announces "Panel closed" for a panel another one covers. It announces a real close as the close starts, not as it ends. A panel that shows again after its cover closes is announced by name, through the new `formatPanelShownAnnouncement` property, not as "Panel opened".
- **`panelAriaLabelledbyElements` names a panel from outside its shadow root.** It's new. Pass the panel's title element when an ID in `panelAriaLabelledby` can't reach it.

To keep "Panel opened" for an uncovered panel, return that text from `formatPanelShownAnnouncement`:

```js
shell.formatPanelShownAnnouncement = () => 'Panel opened';
```

## Deprecations at a glance

These are removed or moved in 2.0. None was deprecated in 1.x.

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
| `openend` while a panel is hidden beneath another; `isReactivation` true on its first showing | `openend` once, when it first shows, with `isReactivation` false | No |
| "Panel closed" for a covered panel; "Panel opened" for an uncovered one | No announcement on a cover; the panel's name through `formatPanelShownAnnouncement` on an uncover | No |
