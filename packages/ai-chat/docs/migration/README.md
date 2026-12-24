# Migration entries

Each breaking change in `@carbon/ai-chat` 2.0.0 gets one Markdown file under `2.0.0/<topic>/`. The docs build turns these files into the published guide: it writes the lookup map on `Migration-2.0.0.md` and adds each entry to its topic page. You never edit those pages' generated sections or the hub's `children:` list.

This README is for authors. It isn't published.

The hub and topic page titles set the published URLs, such as `Migrating_from_1.x_to_2.0.0.Removed_APIs.html`. Don't retitle them.

## Add an entry

1. Pick the topic folder. The 16 topics are the `children:` of [../Migration-2.0.0.md](../Migration-2.0.0.md); a folder is the part after `Migration-2.0.0-`. Create the folder if your entry is its first.
2. Add `2.0.0/<topic>/<slug>.md`. The slug is a short kebab-case name for the change. One file per change, so two PRs never edit the same lines.
3. Copy the [template](#template), fill in the front matter, and write the body.
4. Run `npm run docs --workspace=@carbon/ai-chat`. The build fails with the file and field name if the entry breaks a rule below. Under `npm start`, edits to an entry rebuild the docs, but a new entry file needs a restart.

`@carbon/ai-chat-components` has its own guide. Write an entry here when a `@carbon/ai-chat` host sees the change, including a type this package re-exports from the components package.

## Front matter

| Field | Required | Value |
| --- | --- | --- |
| `title` | yes | Plain text. Quotes and most punctuation are fine; Markdown and HTML aren't, so write a tag as cds-aichat, without its angle brackets. It becomes the entry's heading and anchor, so it must differ from every other title in the topic. Avoid "Overview" and your body's `###` headings. |
| `summary` | yes | One plain-text sentence that says what to do. No Markdown, HTML, or links. |
| `issues` | yes | Issue numbers, such as `[1887]`. Data only: pages never show them. |
| `items` | yes | One or more changed 1.x items, below. |

Each item:

| Field | Required | Value |
| --- | --- | --- |
| `key` | yes | The 1.x name as a host writes it. Symbols use the API index syntax, `ChatInstance.getState`. Config paths start at the config root, `launcher.isOn`. CSS properties keep the leading `--`. Import paths are full, `@carbon/ai-chat/es-custom`. Attributes and slots are the bare name. |
| `kind` | yes | `symbol`, `config`, `css-property`, `css-class`, `event`, `element`, `attribute`, `slot`, `language-key`, or `import-path`. Use the most specific one; `symbol` covers other exported types, functions, and members. A bus event is `event`, keyed by its `BusEventType` member, with its string name as an alias. |
| `element` | for `attribute` and `slot` | The tag the attribute or slot belongs to. Optional for an `event` that a DOM element fires. Not allowed on other kinds. |
| `change` | yes | `removed`, `renamed` (same job, new name), `deprecated` (still works in 2.0, with a new name to move to), `reshaped` (same name, new type or shape), or `behavior` (same name and type, different result). A `behavior` item may also be renamed when its body says so, because the meaning change is what the host has to act on. |
| `detection` | yes | When the host finds out: `compile` (install, type check, or build fails or warns), `runtime` (an error or warning when the page runs), or `silent` (nothing tells them). |
| `replacement` | for `renamed` and `deprecated` | A list of 2.0 keys. Each takes the item's `kind` unless written as `{ key: …, kind: … }`. A `symbol` replacement renders as a `{@link}`, so the build proves it exists. |
| `aliases` | no | Other spellings a host's code may hold, such as an event's string name, `state:change`. |

The build fails when:

- A field is missing, misspelled, or has a value outside its list.
- The topic folder isn't one of the 16 topics.
- Two items share a `key`, `kind`, and `element`. Each 1.x item belongs to one entry. One key under two kinds, such as a `launcher` config path and a `launcher` slot, is fine.
- An alias repeats any key or alias in the guide.
- Two entries in one topic share a title, or a title's anchor clashes with an earlier heading on its page.
- The body uses `{@include}` or `{@includeCode}`, or a `#` or `##` heading.
- The body links a `.md` file any way but `../../../<page>.md`.
- A `{@link}` in the body or a `symbol` replacement names nothing in 2.0.

### Detection: the worst case wins

Each item takes one `detection` value. When hosts find out in different ways, pick the one that finds out last: `silent` over `runtime`, `runtime` over `compile`. Then say in the body which hosts get the earlier signal.

For example, a removed event fails a TypeScript host's type check when it names `BusEventType.STATE_CHANGE`. A host that listens for the string `state:change`, or reads JSON, gets no error. So the item is `silent`, and the body says TypeScript hosts see a build error. A removed import path fails a bundled build, but a page that loads modules without a bundler fails only when it runs, so the item is `runtime`.

## Body

The body follows the front matter. The generated heading, item table, and summary come before it on the page.

- Start sections at `###`. Use `### Who is affected` and `### What to do`, then `### Before (1.x)` and `### After (2.0)` code blocks where code helps.
- Put 1.x names in code spans. A name that still exists in 2.0 can be a `{@link}` where the link helps; a name that 2.0 removes can't.
- No issue or PR numbers. They go in `issues`.
- Relative links resolve from the entry file. Link topic pages and other guides, such as `../../../Migration-2.0.0-events.md`, never another entry file: entries aren't published pages.
- Test each "after" snippet in an example project, as [../AGENTS.md](../AGENTS.md) describes for every docs example. Put "before" snippets under a `### Before (1.x)` heading; they won't compile against 2.0.
- Write for an external reader, per [../AGENTS.md](../AGENTS.md).

An entry needs no test of its own. A PR that removes an API also adds no test proving the removed value now falls through to default handling. It deletes the removed feature's tests and updates any pinned contract.

## Template

````markdown
---
title: The chat no longer draws a stopped-response line
summary: Keep setting stream_stopped and draw your own indicator from it.
issues: [3016]
items:
  - key: messages_responseStopped
    kind: language-key
    change: removed
    detection: silent
  - key: cds-aichat--system-message-response-stopped
    kind: css-class
    change: removed
    detection: silent
  - key: ItemStreamingMetadata.stream_stopped
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that stop a streaming response and rely on the chat's "Response stopped" line. A TypeScript host that overrides `messages_responseStopped` in `strings` gets a type error. Other hosts get no signal.

### What to do

...

### Before (1.x)

```ts
...
```

### After (2.0)

```ts
...
```
````

This example illustrates the format only. Its change lands with the PR that makes it.
