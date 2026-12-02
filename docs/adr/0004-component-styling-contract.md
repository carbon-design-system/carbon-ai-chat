---
status: proposed
date: 2026-10-06
feedback-by: 2026-12-14
discussion: https://github.com/carbon-design-system/carbon-ai-chat/discussions/2481
epic: https://github.com/carbon-design-system/carbon-ai-chat/issues/2765, https://github.com/carbon-design-system/carbon-ai-chat/issues/1543, https://github.com/carbon-design-system/carbon-ai-chat/issues/1804, https://github.com/carbon-design-system/carbon-ai-chat/issues/2807
supersedes:
superseded-by:
---

# ADR-0004: Make every v2 component styleable through public hooks

## Summary

Teams have built their own chat components because the styling limits block adoption. Page CSS stops at each component's shadow root. **Keep shadow DOM. In `@carbon/ai-chat-components@2`, expose every meaningful surface through public CSS hooks.** Cover every component retained or introduced in v2, including its React wrapper. Here, v2 means the 2.x line, and 2.0.0 is its first release.

This record covers the components. The prebuilt chat puts one more shadow root above them, and only tokens and its one forwarded part, `prompt-container`, cross it. To style any other part, compose your own chat from these components and the headless SDK, which runs the conversation and renders nothing. There, every hook works from your page. That is far more work than a CSS rule, and this record accepts that cost for now.

| The proposal | The boundary |
| --- | --- |
| Parts for local CSS, tokens for shared values, slots for specific replacement needs | Full styling access over the existing structure |
| Stable hook names, roles, states, and documented token behavior | Layout and default appearance can evolve; review extensive overrides when upgrading |
| 2.0.0 ships what changes what you see, plus the checks. Other hooks arrive in 2.x minors. | 1.x gets deprecations only, and no new hooks |
| The prebuilt chat stops forcing a theme and drops its override map, so tokens you set reach every component in it | Parts and states on components the prebuilt chat renders stay out of reach. A chat you compose with the headless SDK gets every hook. |

Feedback wanted: **Which styling task would still be blocked? Which behavior needs an explicit upgrade guarantee? Which styling task would force you to compose a chat you'd otherwise take prebuilt?**

## Motivation

A host class cannot style autocomplete's inner padding box today. React wrappers pass classes and styles through, but page selectors stop at the shadow root.

The prebuilt chat adds one more boundary above all of them. In 2.0 its element is `cds-aichat`, the new name for today's `cds-aichat-custom-element` per [#1535](https://github.com/carbon-design-system/carbon-ai-chat/issues/1535), and it renders the whole chat inside its own shadow root. A hook on a component inside the chat is out of reach from your page, even after this proposal adds it. Only inherited tokens and one forwarded part, `prompt-container`, cross that root.

This record doesn't open that boundary. [ADR-0002](0002-headless-sdk.md) adds a headless SDK that runs the conversation and renders nothing, so you can compose a chat from these components in your own page. There, your selectors reach each component, and every hook in this contract works. The prebuilt chat gets tokens. Forwarding hooks through the chat's element, or a chat rendered in light DOM, could close the gap later. Both are in Alternatives.

The [source findings](#source-findings-behind-the-proposal) show why the contract needs nested hooks, source docs, and support for existing light-DOM paths. These examples come from source gaps, not reported consumer stylesheets.

This answers [#2275](https://github.com/carbon-design-system/carbon-ai-chat/issues/2275), the consumer styling contract for the Carbon 12 work.

## Proposal

The Proposal has two parts: what `@carbon/ai-chat-components` promises, and what you get in each kind of chat. The prebuilt chat gets tokens, and a chat you compose gets every hook. Versioning and the release plan come last.

### `@carbon/ai-chat-components`: every surface has a public hook

```jsx
// Existing React wrapper; the CSS hook below is proposed for v2.
<CDSAIChatAutocomplete className="product-suggestions" items={suggestions} />
```

```css
/* Today: page CSS cannot reach this private class inside the shadow root. */
.product-suggestions .cds-aichat-autocomplete-item__content {
  padding-block: 0.75rem;
}

/* Proposed v2, standalone or in a chat you compose: the public part changes each option's content padding. */
.product-suggestions::part(item-content) {
  padding-block: 0.75rem;
}

/* Proposed v2 state hook: active means the keyboard-highlighted option. */
.product-suggestions::part(item-content active) {
  background: var(--cds-layer-selected);
}
```

The same CSS works on `<cds-aichat-autocomplete class="product-suggestions">`. `suggestions` is your app's data; plain HTML consumers set the element's `items` property. These part names are examples of the proposed API. This example styles a standalone autocomplete. Inside the prebuilt chat, your page can't reach this part. In a chat you compose with the headless SDK, the same CSS works.

#### Reference: every surface stays reachable

| You need to change | Use |
| --- | --- |
| Host size or placement | Host class or style |
| Shared colors, spacing, or other theme values | Documented custom properties |
| A region's layout, overflow, type, border, or animation | Parts, or documented selectors on an existing light-DOM surface |
| Hover or focus styles | Native pseudo-classes after the part |
| One node's state or position: active, selected, first, last | A token in that node's part list, such as `::part(item last)` |
| The whole component's state: expanded, loading, disabled, layout or responsive mode | `:state()` on the host. An attribute selector can't follow a part, so a reflected attribute can't be selected from your page once another component nests this one. |
| Rendered content, such as markdown | A part for each element role, such as `heading heading-2`, `list`, `list-item`, `link`, `blockquote`, or `code-inline` |
| Content or markup | A slot or renderer API for that use case |

Cover labels, icons, actions, scroll areas, overlays, editors, state indicators, renderer output, and layout boxes that could block an override. Tokens are not a whitelist of permitted CSS changes. Parts accept any declaration the browser supports on their targets.

Name parts by role. Document which nodes and modes they address, and what states mean. Preserve existing light-DOM styling paths. CSS access does not let you walk the DOM or add new behavior. Add replacement slots for concrete needs; state who owns events and accessibility.

A component-level state sits on the host so you can scope its parts and the page around it. `:has()` cannot see into a shadow root. Every layout or responsive mode is a required public state.

No second `::part()`, descendant selector, or structural pseudo-class can follow a part. So position is a token, and rendered content gets depth and position tokens where the design varies, such as `list-item depth-2 last`. Non-structural pseudo-classes, such as `:hover` and `:state()`, can follow a part. [MDN `::part()`](https://developer.mozilla.org/en-US/docs/Web/CSS/::part)

A pseudo-element after a part, such as `::before`, `::placeholder`, or `::marker`, works as usual. Document each one a component already uses, so you know which ones have content.

#### Reference: nested controls must expose their surfaces too

```html
<!-- Proposed v2 template inside input-send-control's shadow root. -->
<!-- part exposes the child host; exportparts forwards its inner button. -->
<cds-button part="submit" exportparts="button:submit-button"></cds-button>
```

```css
/* Proposed v2, standalone component: page CSS reaches Carbon's inner button through our alias. */
cds-aichat-input-send-control::part(submit-button) {
  border-radius: 1rem;
}
```

Forward needed parts through every nested shadow boundary. That includes the code snippet, table, and Carbon list elements that markdown renders. `exportparts` has no wildcard, so list each alias, state tokens included. Inside the stated Carbon range, the parent owns its aliases even if Carbon renames a part. When a component forwards the parts of another component in this package, each alias is the child's tag without `cds-aichat-`, then the part, state tokens included: markdown's `heading` becomes `markdown-heading`. One rule then styles that child wherever it's nested. **If a dependency lacks a hook, fix it upstream or change the composition.** Private-class patches and a tracked issue do not satisfy coverage.

The page's Carbon can differ from the one this package builds against. v2 depends on `@carbon/web-components@3`, where the first copy to define a tag wins and a later copy is skipped without failing. A forwarded alias can then miss with no error. State the Carbon range each forwarded part supports, and test both ends of it. Compare the parts Carbon renders, not its manifest alone.

The default build shares the page's Carbon. If you need isolation, use the prefixed build from the registration work (#1884). It renames Carbon's tags along with the chat's, so each forwarded alias always meets the Carbon it was written for.

An editor's public styling API can offer the same control; check what it covers. Browser-owned controls and cross-origin media retain platform limits. Package-owned containers, loading states, errors, and controls remain covered.

An overlay moved to `document.body` leaves the host's tree, so `::part()` cannot reach it and it needs a separate styling path. Top-layer content stays in its tree and stays reachable.

#### Reference: defaults must yield to your CSS

```css
/* Component-side pattern: inherit the public value, then use a fallback. */
.surface {
  border-radius: var(--cds-aichat-border-radius, 0.5rem);
}

/* Light-DOM surface: a named layer lets any unlayered page rule win. */
/* The layer name is an example of the proposed hook. */
@layer cds-aichat {
  :where(.cds-aichat--input-pm-content p) {
    margin: 0;
  }
}
```

```css
/* Your page, if it uses layers: make this the first layer statement on the page, */
/* before any stylesheet or @import that declares a layer. */
/* The names after cds-aichat are placeholders for your own layers. */
@layer cds-aichat, reset, components, utilities;
```

| Rule | Reason |
| --- | --- |
| Light-DOM defaults go in one named, documented `@layer` and use `:where()` | The package's rules and yours share a tree there. An unlayered rule beats every layered one, so a utility class in one of your layers cannot override it without `!important`. `:where()` lets a rule you add to that layer win. |
| Never write inline styles or document-scoped rules onto the component's own host | The host sits in your tree. An inline style there beats your selectors, and an unlayered rule beats your layers. Runtime values go on internal nodes, under private names. |
| Never write or reset a public token or a Carbon token on or below the host, except on a parted node to set a default for that node's children | A reset on `:host` masks the value you set on an ancestor. A write on an internal node masks it on the host too. On a parted node, your rule on that part still wins. Carbon 12 sets button corners for a container's buttons the same way, but on hosts, where your rule can't reach. |
| Theme and direction defaults react to inherited tokens or `:dir()`, never `:host-context()` | The CSS Working Group removed `:host-context()` from the specification, and only Chromium supports it. [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/:host-context) |
| No behavior depends solely on a transition or animation event, or on a size, overflow, or display value you can change on a part | Your CSS can remove the transition or change the value. |

The layer name is a public hook under the version table below. A page that uses layers must declare its order. Without that line the package layer comes last and beats them. The package does not shield a light-DOM surface from page CSS. Its defaults there hold only against browser styles and layers you order before it. A page rule that matches wins, including a global `p { margin }` reset.

When a prop and a public token control the same value, document which wins. Do not use internal `!important` or repeated runtime writes to lock a promised style. Expose an input when geometry must be computed.

Back each transition or animation event with a timeout or state-driven logic. Hide content with conditional rendering or an exempt wrapper, not with `display` on a parted element. Where a dependence cannot be removed, such as a scroll container's `overflow`, document that property on the part as an unsupported override.

Normal outside part rules beat normal shadow styles, even normal inline styles. Inner `!important` reverses that priority. This holds for shadow surfaces only; on a light-DOM surface, inline style, layer, specificity, and order decide. [CSS Cascade](https://www.w3.org/TR/css-cascade-6/#cascade-sort)

Public tokens retain their stated effects. Distinguish them from computed internal values, as the next section does. Defaults and published examples must meet [WCAG 2.1 AA](../../references/accessibility.md), including relevant state, responsive, reduced-motion, and forced-colors behavior. Consumer CSS can still make the result inaccessible.

#### Reference: values you choose are public; values a component measures are private

```css
/* Proposed v2, your page: a value you choose is a public input. */
cds-aichat-shell {
  --cds-aichat-border-radius: 1rem;
}

/* Proposed v2, library code: a measured value is private. Don't set or read it. */
.panel {
  inset-block-start: var(--_cds-aichat-header-height);
}
```

| Kind of value | Name | Promise |
| --- | --- | --- |
| A value you choose, such as a radius, a width, or a color | `--cds-aichat-…` | Public input. Documented, and its stated effect holds for the whole major. |
| A value a component measures, such as the shell's header height | `--_cds-aichat-…` | Private. Its name and math can change in any release. |

- **Overriding a measured value.** If you need to, the component exposes a public setting and documents when it wins over the measurement.
- **A value JavaScript sets can still be public.** `--cds-aichat-autocomplete-max-height` is documented, so it stays public. Your value wins. The measured height applies only when you set none.
- **Corners follow Carbon 12, and are tokens only.** A base corner token plus four per-corner tokens with short logical suffixes, like Carbon's `--cds-button-radius` and `--cds-button-radius-ss`, `-se`, `-es`, and `-ee`. A per-corner token wins over the base. #1874 picks the exact names once Carbon's beta settles.
- **The check is mechanical.** `validate:styling` rejects a public or Carbon token written on or below a host, except on a parted node, and a `--_cds-aichat-` name in the docs.

#### Reference: a container sets corner defaults on its parts

```css
/* Proposed v2, your slotted content: match the shell's corners. */
/* Token names are examples; #1874 picks them. */
.my-card {
  border-start-start-radius: var(--cds-aichat-border-radius-ss);
  border-start-end-radius: var(--cds-aichat-border-radius-se);
}

/* Proposed v2, standalone shell or a chat you compose: square the corners in the input region. */
/* Matches nothing inside the prebuilt chat, where the shell's parts are out of reach. */
cds-aichat-shell::part(slot-input) {
  --cds-aichat-border-radius: 0;
}
```

A region part is one of the shell's `slot-*` parts, such as `slot-input`, one for each region it lays out. The shell renders them today, and they become documented hooks in 2.0.0, because its corner defaults move onto them. The shell sets the corner tokens on each region part, as the default for the content inside. That's the parted-node default the rules allow, and it's how Carbon 12's containers set corners for their buttons. Your content reads the tokens to match the shell's rounding. A rule you set on the region part wins.

In the prebuilt chat, the region parts are out of reach. The region defaults read the base token, so a base token you set on the chat's element still changes its rounding as a whole. A per-corner token you set there doesn't reach region content, because the region default sits closer to it. Per-region corners need a chat you compose.

`data-rounded` and `data-stacked` go away. Carbon has no attribute-based rounding, so components round with tokens only.

#### Reference: document hooks and test their stated effects

```ts
/**
 * Proposed v2 source docs: the manifest records these styling hooks.
 * @csspart item-content - Each rendered option's padding and layout box.
 * @csspart active - Added to item-content while its option has keyboard highlight.
 */
```

Document parts, aliases, and part tokens with `@csspart`, public tokens with `@cssprop`, slots with `@slot`, and `:state()` hooks with `@cssState`. A reflected host attribute enters the manifest through its property. The analyzer needs these tags. A manifest alone does not prove coverage. [CEM analyzer](https://custom-elements-manifest.open-wc.org/analyzer/getting-started/)

Publish the standard Custom Elements Manifest. Carbon's v3 migration guide commits to that format, though its 3.0.0 alpha still ships the older one. This package already points to its manifest from the `customElements` field in `package.json`.

Both Storybooks show tables from the manifest and the same working examples. A shared styling guide explains the rules. Each example states the effect it promises, such as changing padding. Its whole appearance is not frozen.

| v2 check | What must hold |
| --- | --- |
| Source and manifest validation | Rendered hooks match their docs; public tokens are declared and consumed; dynamic names and forwarded aliases resolve |
| Browser checks from outside the host | Published examples achieve their stated effects in supported browsers, through web-component and React entry points |
| Upgrade review | Hook removals and role changes are detected; a surviving name still reaches the right surface; Carbon's rendered parts are compared across the supported range |

Coverage means every shadow-template node that receives declarations from the component stylesheet carries a part, or an `@internal` exemption that states a reason.

The proposed gate is `npm run validate:styling --workspace=@carbon/ai-chat-components`. It rejects hooks with missing or stale docs, a styled node without a part or exemption, unused public tokens, broken forwarding, removals without a record, and broken links to styling docs. Resolve Sass `get-var()` names. Declare dynamic hooks and test them with fixtures. Compare the fresh manifest with the public-hook baseline.

Browser tests cover nested parts, states, layout modes, inherited and per-instance tokens, light-DOM content, and editors. One fixture loads a hostile global stylesheet against both light-DOM and shadow surfaces: a layered reset and utility classes, a `p { margin }` reset, and `* { box-sizing }`. Page rules must win on a standalone component's light-DOM surfaces, shadow surfaces must keep their defaults, and behavior must survive. Check layout and accessibility too. These tests protect stated effects, not every possible consumer stylesheet.

### `@carbon/ai-chat`: tokens in the prebuilt chat, every hook in a chat you compose

```css
/* Proposed 2.0, prebuilt chat: it reads Carbon and chat tokens from your page. */
/* They inherit through its shadow root into every component. */
cds-aichat {
  --cds-aichat-border-radius: 1rem;
  --cds-layer-01: #f4f4f4;
}
```

```html
<!-- A chat you compose: the headless SDK runs the conversation, and this markup is yours. -->
<!-- Your code sets the markdown element's markdown property from the SDK's messages. -->
<article class="my-chat">
  <div class="text-response">
    <cds-aichat-markdown></cds-aichat-markdown>
  </div>
</article>
```

```css
/* Proposed v2, composed chat: your selectors set the scope, and the part takes any declaration. */
/* The part name is an example of the proposed API. */
.my-chat .text-response cds-aichat-markdown::part(paragraph) {
  font-size: 1.125rem;
}
```

| You want to | Prebuilt chat | A chat you compose |
| --- | --- | --- |
| Set a Carbon or chat token | On the chat's element or any ancestor. It reaches every component, except where a component sets a default on a parted node, such as the shell's corners. | On any element of yours |
| Style a part, or select a component's `:state()` | Out of reach for components the chat renders, except `prompt-container` | Works, as on a standalone component |
| Style a component in content you supply, such as a writeable element | Works where that content sits in your page's DOM. #1535 decides where each kind sits in 2.0. | Works |
| Scope a style to one region, message, or response type | A token applies to the whole chat. Larger message text means a larger `--cds-body-01-font-size`, which changes every surface that reads it. | Your own markup sets the scope |

The prebuilt chat is the first consumer of these components, so the token rules bind it too. It never resets a token you set, except as a default on a parted node. A browser check in `@carbon/ai-chat` sets tokens on the chat's element and confirms they reach the components inside. The chat keeps forwarding `prompt-container`, the one part it forwards today.

In 2.0 the chat forces no theme and has no override map. [#1792](https://github.com/carbon-design-system/carbon-ai-chat/issues/1792) removes both `injectCarbonTheme` and `layout.customProperties`. You set Carbon and chat tokens with CSS.

[ADR-0002](0002-headless-sdk.md) decided the headless SDK, `@carbon/ai-chat/sdk`. Its general release is planned for 2.0.0 and can land in a 2.x minor. This record plans no follow-up for the prebuilt chat's boundary. If tokens and a composed chat prove not enough, the two deferred options in Alternatives get revisited. Accepting this record doesn't reject them.

### Reference: stable hooks allow layout changes

This policy starts with the styling surface published in v2. A hook is a part, a state or position token, a host state, a public token, a slot, a documented light-DOM selector, or the layer name. A hook must keep reaching a useful target for its named role. Retaining its name on an inert wrapper is a break.

| Change | Version treatment |
| --- | --- |
| Restore documented hook or token behavior | Patch |
| Add a hook or feature while preserving existing hooks | Minor |
| Refactor markup, change layout, or upgrade Carbon while preserving hook roles and documented behavior | Classify the fix or feature normally; custom styles needing review does not itself require a major |
| Remove or rename a hook, change its role or state meaning, or break documented token or styling behavior | Major, with migration guidance |

For example, autocomplete can switch from flex to grid while its padding example still works. CSS that relies on the former flex layout needs review. Exact DOM structure, private selectors, measurements, and every possible CSS combination are outside the upgrade promise. Release notes flag material visual changes.

### Reference: release plan

As part of the accepted v2 work, update `packages/ai-chat-components/AGENTS.md` and its references. Require surface-to-hook coverage, consumer precedence, source docs, tested examples, and upgrade review. Scope the new checks and deprecation rules to v2 work. **Acceptance alone activates no 1.x gate.**

Audit dependencies and retrofit every component retained or introduced in v2. Work lands in batches across 2.x minors, and v2 claims complete coverage only once supported components have no gaps. Components removed before v2 need no retrofit under this ADR. Existing 1.x guidance and the release process for its migration remain in force.

The prebuilt chat renders these components, so it picks up each hook's defaults and token behavior as they land. A part inside it stays out of reach from your page. A chat composed with the headless SDK can use each hook from the release that adds it.

2.0.0 ships what changes what you see, plus the checks, so every later hook is checked from the release that adds it. Adding a hook is a minor.

| Lands in | `@carbon/ai-chat-components` | `@carbon/ai-chat` |
| --- | --- | --- |
| 1.x | `data-rounded` and `data-stacked` deprecated, pointing to the corner tokens | `injectCarbonTheme` and `layout.customProperties` deprecated, each with its replacement |
| 2.0.0 | The checks and manifest work; components stop resetting tokens you set; light-DOM defaults move into the named layer; `:host-context()` replaced; private values and corner tokens renamed; `data-rounded` and `data-stacked` removed; the shell's region parts documented, with its corner defaults on them | Theme config and override config removed; the check that tokens reach the components |
| 2.x minors | Component parts and `:state()` hooks, a batch at a time; the overlay styling path; transition-only fixes | No new hooks planned |

## Consumer impact

```css
/* 1.x: your slotted content reads the chat's corners. */
.my-card {
  border-start-start-radius: var(--cds-aichat-border-radius-start-start);
}

/* 2.0: the token is renamed. The old name above resolves to nothing, */
/* so the corner goes square, with no error. The new name is an example; #1874 picks it. */
.my-card {
  border-start-start-radius: var(--cds-aichat-border-radius-ss);
}
```

**Renamed and removed styling fails silently.** Nothing errors; the value goes back to its default.

- **Corner tokens.** 2.0.0 renames the documented per-corner family, `--cds-aichat-border-radius-start-start` and its three siblings. CSS that reads or sets the old names stops matching the chat.
- **`data-rounded` and `data-stacked`.** 2.0.0 removes them. Slotted content that relied on them loses its rounding, and `data-stacked` content also loses its column layout. Read the corner tokens instead; 1.x deprecates both attributes and points there.
- **Measured values.** 2.0.0 makes every measured value private. If you set one, such as `--cds-aichat-header-height`, it stops having any effect.

The migration guide lists each rename and removal.

```html
<!-- Example if v2 retains expando: deprecate it in a stable 2.x release. -->
<!-- Publish trigger and migration guidance; keep both for the rest of 2.x. -->
<button part="expando trigger">...</button>

<!-- Earliest removal: the next major. Consumers switch ::part(expando) to ::part(trigger). -->
<button part="trigger">...</button>
```

Before removing or renaming any styling hook, deprecate it in a stable release and publish migration guidance. Publish a replacement for a rename. Keep the old hook through that major; no extra full-major waiting period applies. Audit existing exposed names before changing them, even when their JSDoc is missing.

In the prebuilt chat, this record adds no hook your page can set beyond tokens, and a token applies to the whole chat. `cds-aichat::part(prompt-container)` keeps working. To style any other part, compose your own chat with the headless SDK.

1.x marks `injectCarbonTheme` and `layout.customProperties` deprecated, and links here. Both keep working until 2.0.0.

The v2 retrofit does not translate private selectors or add guarantees to 1.x. Fixing defaults that masked inherited tokens can change existing pages; call those changes out in release notes. Light-DOM defaults now yield to page resets, so a global `p { margin }` rule can change a standalone editor with no build error. Review extensive overrides when upgrading, including compatible releases that change layout or defaults.

## Drawbacks

More public hooks mean more roles and aliases to preserve. Retrofitting editors and nested controls costs more than adding attributes; an upstream gap can block completion. Consumers also gain enough control to make the UI unusable, so defaults and examples must remain accessible.

Forwarded aliases hold only inside a stated Carbon range. Outside it, a page's Carbon copy can make an alias miss with no error. Testing both ends adds a second Carbon install to the browser checks.

Parts stay out of reach in the prebuilt chat. A team that wants one spacing change there has to compose its own chat, which is far more work than a CSS rule. A composed chat writes its own user-facing text and owns its layout. Until the message-list and response-type components are stable, it also renders those itself. If that proves too much to ask, the chat's boundary gets revisited.

## Alternatives

| Option | Disposition and cost |
| --- | --- |
| Tokens only | Rejected as the whole contract: cannot address arbitrary CSS on each layout box. Keep tokens for shared values. |
| Parts only on each element's own markup | Insufficient: nested controls stay hidden. Adopt parts with forwarding inside each component. |
| Forward every component hook through the prebuilt chat's element, under prefixed names | Deferred: an earlier version of this record proposed it. Its gain is that a prebuilt-chat host gets every part with one CSS rule, and no rebuild. But nothing structural can follow `::part()`, so a forwarded part rule applies chat-wide. Each scope you want, such as one response type, needs a name the chat publishes first, and only token values can be scoped to it. That list grows with every request. The forwarding lists also span two packages, so a mixed install can miss a new part with no error. |
| Forward only the shell's region parts through the prebuilt chat | Deferred: the shell already renders these parts, and the list is short and fixed. It would let a token scope to one region, such as larger text in the message list, and give per-region corners. It doesn't reach a single message or response type, and it commits names before hosts have tried a composed chat. It is the first step to take if tokens prove too coarse. |
| Render the prebuilt chat in light DOM, or add a second chat element that does | Deferred: your selectors would reach every component, and scope them, as they do in a composed chat. But the chat's own stylesheet and markup join your page. Without a shadow root, `slot` children aren't projected at all, so content you place that way would have to move to the chat's element-based APIs. A second element avoids breaking the first, but adds a second render structure to build and test. That is too large a change to commit to 2.0.0. Revisit it if tokens and a composed chat don't cover what hosts need. |
| Let you add a stylesheet inside the prebuilt chat's shadow root | Deferred: real descendant selectors would let you scope a part rule to a region or message. But the chat's own markup becomes selectable, so your CSS couples to private structure. It still stops at nested roots, such as markdown inside another component, and it isn't CSS-only. |
| Keep `data-rounded` and `data-stacked` as a convenience over the tokens | Rejected: Carbon 12 has no attribute-based rounding, so the chat would keep a second rounding model Carbon doesn't share |
| Slot-first replacement | Rejected as the styling default: makes consumers rebuild behavior to change appearance. Add slots for concrete replacement needs. |
| Light DOM for every component, or a per-instance opt-out | Rejected for this retrofit: loses existing native slot composition and isolation, or requires two render structures. Preserve current light-DOM paths. |
| Render markdown in light DOM instead of adding role parts | Rejected for this retrofit: page resets leak into every standalone message, and inside today's prebuilt chat page selectors still can't reach it. The light-DOM layer rule then covers all rendered content, and the slots that project plugin output need a replacement. Its gain is ordinary selectors with no part list. |
| Stylesheet injection or subclassing | Rejected as the main escape hatch: couples CSS to private structure and still leaves nested roots. |
| Isolate Carbon in every build, by default prefix or scoped registries | Rejected: a default prefix gives every host a second tag namespace to style, for a skew only some pages have. Scoped registries don't isolate the tags an element renders inside itself. React also creates elements through the page-wide registry, so they can't work across the React boundary. The prefixed build makes isolation an opt-in. |
| Separate React implementations, or unstyled copies of each component | Rejected for the component contract: duplicates behavior. Composing a chat with the headless SDK is different: it reuses these components, and this record accepts its cost for part-level styling in a chat. See Drawbacks. |

Parts, tokens, and slots form one styling contract with distinct jobs. [CSS Shadow Parts](https://www.w3.org/TR/css-shadow-parts-1/), [Lit shadow DOM](https://lit.dev/docs/components/shadow-dom/#implementing-createrenderroot)

## Open questions

### Are tokens enough in the prebuilt chat?

This record gives the prebuilt chat tokens, and sends part-level styling to a chat you compose with the headless SDK. If hosts need parts inside the prebuilt chat, Alternatives lists the options, from forwarding only the region parts to a chat rendered in light DOM. No date or threshold triggers that review; reports in the RFC discussion do. Which styling task would force you to compose a chat you'd otherwise take prebuilt?

### Is it a promise which Carbon token a surface reads?

Markdown reads Carbon's body type tokens, so setting `--cds-body-01-font-size` on it changes its text today. Its phone layout reads a different token. This proposal promises that a Carbon token you set reaches the component. It doesn't say whether a component can change which Carbon token a surface reads in a minor. A promise means documenting every Carbon token each component reads. No promise means an override through a Carbon token can stop working with no error, and the part is the route that holds. The question matters most in the prebuilt chat, where tokens are the only route.

### Does `::part()` followed by `:state()` work in every supported browser?

The specification allows a non-structural pseudo-class after a part, and `:state()` is one. This proposal relies on it for the state of a component nested inside another. A browser fixture has to confirm it in every supported browser. If it fails anywhere, the fallback is mirroring each state as a token on the nested component's parts.

### Should Carbon stop resetting its own tokens on hosts?

Carbon 12's button set resets the button corner tokens on its host. A corner token you set on a region part then never reaches buttons inside a button set. Do we ask Carbon to set those defaults where a page rule can still win, or document the gap?

### Which styling task is still blocked?

Which concrete styling task still needs a private selector or a stronger upgrade guarantee under this proposal?

## Decision

Not decided. Feedback is due December 14, 2026, in the [RFC discussion](https://github.com/carbon-design-system/carbon-ai-chat/discussions/2481). A maintainer decides on or after that date.

<details>
<summary>Appendix: evidence and references</summary>

### Source findings behind the proposal

Selected findings from October 6, 2026, at [commit b7c6a58](https://github.com/carbon-design-system/carbon-ai-chat/commit/b7c6a58cc33549a7aacf6f05d69d81f056828ebc). Rows added October 13, 2026, link to [commit cedcb5d](https://github.com/carbon-design-system/carbon-ai-chat/commit/cedcb5d52ed95d2ea372b4be98f49448d0954d93) with line anchors. Rows added November 9, 2026, link to [commit c68508d](https://github.com/carbon-design-system/carbon-ai-chat/commit/c68508d881d596e6f2a70ef6673329f160b1004b). Each explains a rule in the proposal. The v2 work still needs a full coverage audit.

| Finding in current source | Why it matters to this decision |
| --- | --- |
| [Autocomplete](https://github.com/carbon-design-system/carbon-ai-chat/blob/b7c6a58cc33549a7aacf6f05d69d81f056828ebc/packages/ai-chat-components/src/components/prompt-line/autocomplete/src/autocomplete.ts) has no public hook for its option padding box. | Expose layout surfaces so consumers can change CSS beyond the supplied tokens. |
| [File-upload item](https://github.com/carbon-design-system/carbon-ai-chat/blob/b7c6a58cc33549a7aacf6f05d69d81f056828ebc/packages/ai-chat-components/src/components/file-uploads/src/file-upload-item.ts) injects CSS into Carbon's shadow root to style filename and status regions that lack parts. | Missing dependency hooks require an upstream fix or a change in composition. Local parts alone cannot solve the gap. |
| [PromptLine](https://github.com/carbon-design-system/carbon-ai-chat/blob/b7c6a58cc33549a7aacf6f05d69d81f056828ebc/packages/ai-chat-components/src/components/prompt-line/src/prompt-line.ts) mounts its editor in light DOM. | Preserve existing styling paths; parts are for surfaces behind a shadow boundary. |
| [Reasoning step](https://github.com/carbon-design-system/carbon-ai-chat/blob/b7c6a58cc33549a7aacf6f05d69d81f056828ebc/packages/ai-chat-components/src/components/reasoning-steps/src/reasoning-step.ts) renders `expando` and `content` parts without `@csspart` docs. | Document rendered hooks and audit existing names before changing them. |
| [Prompt-line editor styles](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/prompt-line/src/tiptap/editor-styles.ts#L21-L42) install unlayered class rules through a [sheet adopted on the document](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/shared/dynamic-css-var-sheet.ts#L48-L68). | Unlayered rules beat every layered page rule. Light-DOM defaults need a named layer and zero specificity. |
| [The autocomplete React hook](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/react/hooks/useChatAutocomplete.tsx#L215-L217) writes `--cds-aichat-autocomplete-max-height` as an inline style on the host. [Video player](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/video-player/src/video-player.ts#L154-L161) targets its own host from the shared sheet. | An inline host style beats a page rule for the same token. Keep runtime values off the host, and document whether the prop or the token wins. |
| [The shell's corner manager](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/chat-shell/src/corner-manager.ts#L99-L109) writes the per-corner radius tokens on its internal `.shell` node. [Autocomplete](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/prompt-line/autocomplete/src/autocomplete.scss#L19-L25) resets them, and its max-height token, on `:host`. | Both mask a value set on an ancestor. The shell's write also masks one set on the host. Public tokens need a single writer: you. |
| [Markdown](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/markdown/src/markdown.scss#L43-L263) styles headings, paragraphs, links, lists, and blockquotes by element selector inside its shadow root. It nests a [code snippet](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/markdown/src/markdown-renderer.ts#L316-L329), a [table](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/markdown/src/utils/table-helpers.ts#L240-L254), and Carbon list elements. [Plugin output](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/markdown/src/utils/plugin-host-container.ts#L13-L20) mounts in a light-DOM host. | Rendered content needs role parts and forwarded nested parts. Plugin hosts fall under the light-DOM rule. |
| [Truncated text](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/truncated-text/src/truncated-text.ts#L209-L217) runs its focus step only on `transitionend`. [Its transition](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/truncated-text/src/truncated-text.scss#L38-L42) exists only under `prefers-reduced-motion: no-preference`. [Panel](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/chat-shell/src/panel.ts#L452-L469) completes on a timeout when no animation starts. | Behavior tied to a transition stops when the transition is absent or overridden. A timeout fallback or state-driven logic survives. |
| [Panel](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/chat-shell/src/panel.scss#L86) and [code snippet](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/src/components/code-snippet/src/code-snippet.scss#L21-L24) set direction and theme defaults with `:host-context()`. | Defaults rest on a selector removed from the specification. Use inherited tokens or `:dir()`. |
| [`@carbon/web-components`](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/package.json#L56) is a regular `^2.58.1` dependency today. v2 moves to `@carbon/web-components@3`. | A page can load a second Carbon copy that registers first. Forwarded aliases need a stated range and tests at both ends. |
| [`cds-aichat-container`](https://github.com/carbon-design-system/carbon-ai-chat/blob/c68508d881d596e6f2a70ef6673329f160b1004b/packages/ai-chat/src/web-components/cds-aichat-container/cds-aichat-container.ts#L96-L103) keeps host content in its light DOM and projects it through the chat's slots. It [renders the app](https://github.com/carbon-design-system/carbon-ai-chat/blob/c68508d881d596e6f2a70ef6673329f160b1004b/packages/ai-chat/src/web-components/cds-aichat-container/cds-aichat-container.ts#L661-L668) into its own shadow root. React's `ChatContainer` [renders the same element](https://github.com/carbon-design-system/carbon-ai-chat/blob/c68508d881d596e6f2a70ef6673329f160b1004b/packages/ai-chat/src/react/ChatContainer.tsx#L228). | Page selectors and `::part()` stop at the chat's element. Inherited tokens cross it. |
| [Markdown](https://github.com/carbon-design-system/carbon-ai-chat/blob/c68508d881d596e6f2a70ef6673329f160b1004b/packages/ai-chat-components/src/components/markdown/src/markdown.scss#L24) reads Carbon's type tokens with fallbacks and never sets them. Its [phone layout](https://github.com/carbon-design-system/carbon-ai-chat/blob/c68508d881d596e6f2a70ef6673329f160b1004b/packages/ai-chat-components/src/components/markdown/src/markdown.scss#L224-L235) switches to `body-02`. | A Carbon token set on an ancestor reaches markdown through every boundary. Layout modes can read a different token. |
| The build [generates](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/package.json#L35) a Custom Elements Manifest and [ships](https://github.com/carbon-design-system/carbon-ai-chat/blob/cedcb5d52ed95d2ea372b4be98f49448d0954d93/packages/ai-chat-components/package.json#L28) it. When this row was written, component source had no `@csspart` or `@cssprop` tag. By November 9, one component, the conversational-search shell, documents one part. | The manifest lists almost no parts or tokens today, so coverage needs a mechanical definition, not a manifest count. |

### Standards and library precedents

| Evidence | Consequence for this proposal |
| --- | --- |
| [CSS Shadow Parts](https://www.w3.org/TR/css-shadow-parts-1/) exposes named elements and forwards them with `exportparts`, which names each part and defines no wildcard. | Parts permit arbitrary CSS declarations on exposed nodes. They do not expose all internal DOM. Both a nested host and its internal surfaces may need hooks. List every forwarded alias, and recheck the list when a dependency adds parts. |
| [Element-backed pseudo-elements](https://www.w3.org/TR/css-pseudo-4/#element-like) restrict selectors after a part. | Descendant/sibling relationships, structural pseudo-classes, and chained parts are not general traversal tools. Publish state hooks and separate parts where needed. |
| [MDN `::part()`](https://developer.mozilla.org/en-US/docs/Web/CSS/::part) says structural pseudo-classes and a second `::part()` cannot follow a part, and pseudo-elements such as `::before` can. | Publish position and depth as part tokens. Forward nested parts under aliases. Document the pseudo-elements a component uses. |
| [CSS Cascade](https://www.w3.org/TR/css-cascade-6/#cascade-sort) compares encapsulation context before specificity and style attributes. | Normal outer part rules override normal inner rules, including normal inner inline styles. Inner `!important` wins over outer `!important`. |
| [MDN `Document.adoptedStyleSheets`](https://developer.mozilla.org/en-US/docs/Web/API/Document/adoptedStyleSheets) orders adopted sheets after the document's other sheets. [CSS Cascade](https://www.w3.org/TR/css-cascade-6/#cascade-sort) puts unlayered declarations in an implicit final layer, which wins for normal rules. [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4) builds on native cascade layers. | A package rule in a document-adopted sheet beats a page rule of equal specificity, and beats every layered page rule, including the utility layers of CSS frameworks built on layers. Light-DOM defaults go in a named layer. |
| [MDN `:host-context()`](https://developer.mozilla.org/en-US/docs/Web/CSS/:host-context) marks it deprecated. The CSS Working Group removed it from the specification. | Theme and direction defaults cannot rest on it. |
| Carbon v2's [`carbonElement` decorator](https://github.com/carbon-design-system/carbon/blob/b1d8da36c1abd725498b06f7e193b9dabc31b6fc/packages/web-components/src/globals/decorators/carbon-element.ts#L44-L50) catches a duplicate `customElements.define` and logs a warning. Its v3 replacement, [`defineCustomElement`](https://github.com/carbon-design-system/carbon/blob/b1d8da36c1abd725498b06f7e193b9dabc31b6fc/packages/web-components/src/globals/register.ts#L102-L117), keeps the first definition and warns only in development. | The first Carbon copy to load owns each `cds-*` tag, in v2 and in v3. A later copy's parts never render, and nothing fails. |
| Carbon v2 publishes `custom-elements.json` in the deprecated Web Component Analyzer format. [v3 replaces it](https://github.com/carbon-design-system/carbon/blob/b1d8da36c1abd725498b06f7e193b9dabc31b6fc/docs/guides/cwc-v3-migration.md#the-wca-manifest-is-replaced-by-cem) with the standard [Custom Elements Manifest](https://github.com/webcomponents/custom-elements-manifest). In 2.64.0, the `cds-button` entry lists no parts, though the source documents and renders `part="button"`. Carbon doesn't set the `customElements` field in `package.json` yet. `@carbon/ai-chat-components` has set it since October 30, 2026. | The manifest stays the way to publish hooks, and v2 matches how Carbon v3 publishes it. Carbon's manifest can omit a part, so the upgrade review compares rendered parts. |
| [CSS Variables](https://www.w3.org/TR/css-variables-1/#using-variables) defines fallback values; [Lit styling](https://lit.dev/docs/components/styles/#theming) shows inherited custom properties. | Use public properties with fallbacks at consumption sites when ancestor themes must inherit. Defining the public default on each host masks inherited values. |
| [Lit React integration](https://lit.dev/docs/frameworks/react/) and its [wrapper implementation](https://github.com/lit/lit/blob/main/packages/react/src/create-component.ts) forward host props and refs. | React integration does not remove shadow boundaries. Test the same styling contract through both entry points. |
| [CEM analyzer documentation](https://custom-elements-manifest.open-wc.org/analyzer/getting-started/) supports `@csspart`, `@cssprop`, `@cssState`, and `@slot`. | The manifest records authored documentation. It does not prove rendered reachability or detect all undocumented hooks on its own. |
| [Web Awesome customization](https://webawesome.com/docs/customizing) combines parts, properties, and states. Its [contributor guide](https://webawesome.com/docs/resources/contributing) describes nested part forwarding. | A stable named surface is an established alternative to exposing private selectors. Part removal is treated as a major change. |
| [Material Web theming](https://github.com/material-components/material-web/blob/main/docs/theming/README.md) layers component and system tokens. Its [customization guidance](https://material-web.dev/about/support/#how-do-i-customize-an-md--element-that-is-inside-another-component) covers nested parts. | Tokens suit shared values; parts avoid a new token for every CSS property. |
| [Spectrum CSS](https://github.com/adobe/spectrum-css) layers customization variables over design-token fallbacks. | Consumer values can win while defaults remain tied to the design system. |
| [Lit render roots](https://lit.dev/docs/components/shadow-dom/#implementing-createrenderroot) support light DOM. [FAST](https://fast.design/docs/1.x/fast-element/working-with-shadow-dom/#shadow-dom-configuration) documents its composition tradeoffs. | Light DOM gives ordinary selectors access but loses native shadow-slot composition and isolation. Existing components cannot safely gain it as a trivial toggle. |
| [Lit style inheritance](https://lit.dev/docs/components/styles/#inheriting-styles-from-a-superclass) and [FAST styles](https://fast.design/docs/1.x/fast-element/leveraging-css/) permit deeper style customization. | Style injection/subclassing is a real alternative. It couples consumers to internals and does not itself solve deeper shadow roots. |
| [CSS UI appearance](https://www.w3.org/TR/css-ui-4/#appearance-switching) distinguishes native control mechanisms from decorative appearance. | CSS access to a native input does not expose every browser-owned control surface. Scope the promise to package-owned presentation. |

Carbon's current upstream [button source](https://github.com/carbon-design-system/carbon/blob/main/packages/web-components/src/components/button/button.ts) documents `@csspart button` and renders that part across button/link variants. This is evidence for the pattern, not proof that every Carbon control has sufficient hooks.

</details>
