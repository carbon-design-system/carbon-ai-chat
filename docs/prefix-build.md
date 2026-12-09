# Build with a custom tag prefix

The Carbon AI Chat 2.0 stack adds two build commands. Use them before bundling your app. Each command copies the installed ESM files and changes tag names, styles, and events to your prefix.

## Use prefixes for complete component trees

Use these commands to isolate a full chat tree or multiple package versions on one page. A [scoped registry](scoped-registries.md) can register a standalone leaf under a private name. It does not isolate composite or React component trees.

## 2.0 removes the fixed-prefix exports

Both chat packages no longer publish `es-custom`. Old root and deep imports fail with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Generate a build with the commands below and import its files. [#1886](https://github.com/carbon-design-system/carbon-ai-chat/issues/1886) tracks the migration guide, Angular guidance, and consumer rollout.

## For chat

This command builds chat, chat components, and their Carbon web-component children with one prefix.

```sh
# Requires the prefix tool from the 2.0 stack.
# Replaces ./vendor/chat-acme and all its contents.
npm exec -- create-ai-chat-prefixed-build --prefix acme --out ./vendor/chat-acme
```

Import the generated host entry. Its filename stays unchanged; its tag becomes `<acme-aichat-container>`.

```js
import './vendor/chat-acme/ai-chat/web-components/cds-aichat-container/index.js';
```

## For standalone components

This command builds chat components and their Carbon children. It does not require the chat app.

```sh
# Requires the prefix tool from the 2.0 stack.
# Replaces ./vendor/components-acme and all its contents.
npm exec -- create-ai-chat-components-prefixed-build --prefix acme --out ./vendor/components-acme
```

Import a family barrel to register its elements, such as `<acme-aichat-card>`.

```js
import './vendor/components-acme/ai-chat-components/components/aichat-card/index.js';
```

## Options and output

Use a dedicated output directory in your project. The command replaces that whole directory on each run. It refuses an output that holds the current directory or an installed package, or that sits inside a source tree.

- The prefix is required. Use lowercase letters, digits, and hyphens, starting with a letter. The default `cds` is rejected, and so is any prefix that starts with `cds-`. A prefix such as `cds-icon` would turn `cds-button` into `cds-icon-button`, a tag Carbon already registers. `acme-cds` and `mycds` are fine.
- Without an output option, the command writes to a directory named for the prefix and invoking package.
- The source option overrides only the invoking package's ESM tree. Children still resolve from that installed package chain.
- Use the help option to list flags and default paths.

Each layer keeps its filenames. Types sit beside JavaScript, and manifests sit at each layer's root when the source package supplies them. Keep your app's normal Carbon theme stylesheet. Shared `--cds-*` tokens stay unchanged. React, Lit, and other external packages remain normal app dependencies.

Install compatible external dependencies directly in the project that contains the output. This matters with nested installs, including pnpm, where a dependency available inside an installed package may be unavailable from the generated files. The command checks package visibility before replacing the output. If a copied import loses access to a package, the error names the package and its installed source version. Install that version directly, then rerun the command. Your bundler still selects package exports and checks the imported API against your chosen versions.

The implementation copies [Carbon's alpha.3 generator](https://github.com/carbon-design-system/carbon/blob/659c96584a68027d391458b4d9c3dac479e1e357/packages/web-components/bin/create-prefixed-build.js). Local adapters preserve file references and redirect imports across the generated layers. [Consumer migration guidance](https://github.com/carbon-design-system/carbon-ai-chat/issues/1886) remains a separate task.
