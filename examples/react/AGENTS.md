# AGENTS.md — examples/react

Deltas for React examples. See [../AGENTS.md](../AGENTS.md) for shared workflow (adding examples, smoke tests, Definition of done, Indexer contract).

## Canonical scaffolds

- **`Chat` with the float classes and a host launcher (float layout)** — copy [`./basic-float/`](./basic-float/).
- **`Chat` (host the chat in your own DOM node)** — copy [`./basic-custom-element-fullscreen/`](./basic-custom-element-fullscreen/). This is the canonical baseline for non-float examples.

Workspace naming: `@carbon/ai-chat-examples-react-<slug>`.

**Carbon flavor**: `@carbon/react`; follow [code-patterns.md](../../references/code-patterns.md#carbon-flavor-by-area).

## Smoke-test setup

For Jest, copy [`./tests-jest-happydom/`](./tests-jest-happydom/): `jest.config.js`, `babel.config.js`, plus a spec under `src/`. **Default to happy-dom.** Use jsdom only for a behavior happy-dom is missing, and name that behavior in the spec.

For Vitest with happy-dom, use [`./tests-vitest-happydom/`](./tests-vitest-happydom/) — `vite.config.ts`, `src/vitest.setup.ts`, and `src/__tests__/`.

A sufficient spec mounts root, asserts no error, and exercises the main claimed API (e.g. one message via `customSendMessage`).

## APIs-and-props table headers

`Symbol | Package / kind | Role in this example`. Example row: `\`Chat\` | \`@carbon/ai-chat\` component | Mounts the chat UI.`
