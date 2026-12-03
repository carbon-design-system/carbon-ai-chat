# component-authoring.md — `@carbon/ai-chat-components` component structure

Load this when adding, renaming, or restructuring a component — its files, its public API, or its React wrapper. For stories/docs see [storybook.md](storybook.md); for tests see [tests.md](tests.md).

## Directory shape

Every component under [../src/components/](../src/components/) follows this layout:

```
aichat-component-name/
  index.ts                       # registers and exports the family
  aichat-component-name.ts        # pure Lit element class
  aichat-component-name.scss      # co-located styles (imported via lit-scss)
  aichat-component-name-part.ts   # pure child element class
  __stories__/                    # see storybook.md
  __tests__/
    component-name.browser.test.ts  # Vitest browser project
```

**A module no single family owns goes in [../src/globals/](../src/globals/), never under `src/components/`: SCSS in `scss/`, any other helper in `utils/`.** Stateful helpers, such as the shared CSS variable sheet, go in `utils/` too. Tests sit in the matching `__tests__/`.

| Path under `src/globals/` | Holds |
| --- | --- |
| `register.ts`, `settings.ts` | The registration helper and the tag prefix |
| `scss/` | SCSS partials and tokens |
| `utils/` | Every other shared helper |
| `internal/` | `storybook-cdn.ts`, which the build and manifest skip by name |

The build keeps the source layout, so each helper in `utils/` ships under `@carbon/ai-chat-components/es/globals/utils/`. `@carbon/ai-chat` imports some helpers by that path, and moving a file breaks those imports.

Code shipped for hosts' tests, such as `PageObjectId`: [../src/testing/](../src/testing/); test helpers: [`../src/__tests__/browser/`](../src/__tests__/browser/); ambient types: [../src/typings/](../src/typings/).

### Registration belongs in the barrel

Give each class a `static get is()` that returns its tag. Class and support modules must not register local chat elements, including child elements. Carbon dependency imports may still register Carbon tags.

The family's `index.ts` imports its classes, registers each with `defineCustomElement` from `globals/register.js`, and exports the classes by name. Import any other local families' registering barrels needed by rendered children there. React wrappers import those named classes from the registering barrel; pure-class imports are for explicit registration and inheritance.

Standalone families use sibling `aichat-*` directories, including [aichat-autocomplete/](../src/components/aichat-autocomplete/). Keep shared types in plain support modules and use type-only imports where possible. The older component paths are compatibility reexports; existing stories and tests remain in their original folders. New families colocate `__stories__/` and `__tests__/` beside the class.

**Experimental components** use a `preview-*` prefix and a `Preview/` story title. Their APIs may change without a deprecation window and are not recommended for production; they graduate to the main directory (and `Components/` group) when stable.

## Manifest and React wrappers

The build writes `custom-elements.json` from source. When the API changes, edit the source types, JSDoc, and hand-authored [React wrapper](../src/react/).

### What the tools do

`npm run build --workspace=@carbon/ai-chat-components` builds the package, then writes the CEM. The clean step removes stale JSON first. `npm run custom-elements --workspace=@carbon/ai-chat-components` writes only the CEM.

The source build watcher does not rerun the CEM analyzer. After metadata edits, run `npm run custom-elements --workspace=@carbon/ai-chat-components`, then restart both Storybooks.

The tool reads tags from decorators and props from Lit. It hides internal members, maps local paths to shipped files, and resolves imported exports. It drops types erased by the build and keeps runtime enums. For source globs and files to skip, check [the analyzer config](../custom-elements-manifest.config.js).

The root `test:manifest-consumer` packs the built package. It checks that the discovery field and JSON export find the same file. It checks shipped local paths, exports, and type references. It imports each listed tagged class alone in a fresh browser context. It checks some toolbar and truncated-text props against the built classes.

Root `npm test`, `npm run ci-check`, and the GitHub components test job run this packed check. Run `npm run test:manifest-consumer` from the root after a fresh build for manifest changes.

Events are guarded at build time. After `cem analyze`, `npm run custom-elements` runs `validate:manifest`. It fails when the manifest and the source disagree about an element event. Every dispatched event needs a `@fires` entry with a name, a type, and a description. The type is `CustomEvent<Detail>`, and it must match the dispatched detail. Each entry needs a reason to exist. The element dispatches the event, a descendant dispatches it with `bubbles` and `composed`, or the React wrapper binds it. An element lists each event once.

Props, slots, and style hooks have no such guard yet. Broader guards belong to [#2287](https://github.com/carbon-design-system/carbon-ai-chat/issues/2287). Checks of external type symbols and styles remain with [#2551](https://github.com/carbon-design-system/carbon-ai-chat/issues/2551).

### What to do when the API changes

1. Keep each new public element in the source globs, with a module the build ships. Use supported decorator syntax. If new syntax is unsupported, extend the parser and its pure tests before relying on the CEM entry.
2. Check each `@property` option against the public contract. Use `attribute: false` for property-only values. Without an explicit attribute name, Lit lowercases the property name. Keep existing attribute names; choose explicit names for new kebab-case attributes. Mark private or internal members in source so they stay out of public tables.
3. Update the source types and JSDoc for changed props, events, slots, and CSS parts. Update the matching wrapper in `src/react/` by hand; the CEM tool does not edit wrappers.
4. Tag each dispatched event on the element that publishes it: `@fires {CustomEvent<Detail>} cds-aichat-thing-verb - What the event means.` Two more tags help the guard find the owner:
   - **A dispatch outside the element class**, such as in a controller: add `@eventOwner {import('./aichat-thing.js').default}` to the enclosing class, method, or function. It names the element that publishes the event.
   - **An exported helper whose caller picks the target**: tag it `@eventProtocol`, with its own `@fires`. It can't also carry `@eventOwner`.

   When a tag is missing, untyped, undescribed, unjustified, or repeated, `npm run custom-elements` fails and names the dispatch site.
5. Rebuild the CEM and inspect only the changed component's entries. Restart both Storybooks and inspect the changed `<ArgTypes>` rows. Use the [Storybook guide](storybook.md) for launch commands.
6. Establish a fresh build with the [build preflight](../../../references/commands.md#build-preflight), then run these checks from the root:

   ```bash
   npm run test:manifest --workspace=@carbon/ai-chat-components
   npm run test:manifest-consumer
   ```

The JSON is generated and ignored: never hand-edit or commit it. The wrappers are checked in and hand-authored. Leave `telemetry.yml` alone when adding components: each full release runs `npm run telemetry:config` and commits the result. Never hand-edit it.

## Naming

- **One element per file**, named for the `aichat-*` tag suffix and exported from the family's `index.ts`.
- **Tag naming**: compose `${prefix}-aichat-<thing>` with the shared prefix value `cds`. Keep the `aichat` segment in chat-specific classes and custom properties too. See [prefix discipline](../../../references/code-patterns.md#naming--prefix-discipline).
- **Attributes** are kebab-case (`has-footer`, not `hasFooter`); React wrappers expose the element's camelCase properties.
- **Events** follow `cds-aichat-<thing>-<verb>` (e.g. `cds-aichat-card-expand`).
- **Slots** use plain names; reserve `default` for primary content.
- **Styles**: co-locate `.scss` next to the `.ts`; use Carbon tokens from `@carbon/styles` (no hardcoded colors/spacing/type). SCSS/RTL conventions live in [code-patterns.md](../../../references/code-patterns.md#scss-authoring).

## Public API & deprecation

- Anything exported from a component's `index.ts` is public. Props, slots, events, and CSS custom properties are the contract; mark internal helpers so the CEM analyzer doesn't publish them.
- **Types are public docs**: follow [types/AGENTS.md](../../ai-chat/src/types/AGENTS.md) for their published surfaces and JSDoc rules; `@category` must match `categoryOrder` in [typedoc.json](../../ai-chat/typedoc.json).
- **Deprecating or deleting**: mark `@deprecated` in JSDoc, ship a major version, then delete. Removing an exported element without a deprecation window breaks external consumers.
- **Until 2.0.0 ships, a breaking change adds its migration entry in the same PR**: a `##` section above "Deprecations at a glance" in [docs/guides/v2-migration.md](../docs/guides/v2-migration.md), and a row at the end of that table. Remove this rule once 2.0.0 is released.
- **React wrappers stay minimal** — no behavior beyond `createComponent`; behavior belongs in the Lit element.
- **Everything under `es/` is public.** `./es/*` maps every built file, so removing or moving one is breaking. Test files stay out: `tsconfig.json` excludes `__tests__`.
- **`es/react/*` is ours on purpose.** `@carbon/web-components` ships no React wrappers; Carbon's live in `@carbon/react`. This package publishes and supports its wrappers anyway.
- **`dist/` is the CDN build**, uploaded by [publish-components-cdn.yml](../../../.github/workflows/publish-components-cdn.yml). It stays out of `files` and `exports`, as Carbon's does.

## Related guidance

- [../AGENTS.md](../AGENTS.md) — package authoring rules (parent router)
- [../../../references/accessibility.md](../../../references/accessibility.md) — WCAG 2.1 AA checklist for every element
