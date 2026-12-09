<h1 align="center">
  Carbon AI Chat Components
</h1>

## Getting started

```bash
npm install @carbon/ai-chat-components
```

or

```bash
yarn add @carbon/ai-chat-components
```

This will install the package that contains both the web component and React versions of the chat components.

## Migrating to 2.0

See the [2.0 migration guide](https://github.com/carbon-design-system/carbon-ai-chat/blob/next/packages/ai-chat-components/docs/guides/v2-migration.md).

## Scoped registration

Use the [scoped registry example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/scoped-registry) to register a standalone leaf under a private tag name. It covers native and polyfill shadow roots. Registering only a composite element privately does not isolate its children, and React's element creation does not use a containing shadow root's registry. For full trees or multiple package versions, use the [build-time prefix commands](https://github.com/carbon-design-system/carbon-ai-chat/blob/main/docs/prefix-build.md).

## Storybook

The available AI Chat components are viewable in our storybooks

For React: https://chat.carbondesignsystem.com/components/storybook/react/tag/latest/index.html

For web components: https://chat.carbondesignsystem.com/components/storybook/tag/latest/index.html

## 📝 License

Licensed under the [Apache 2.0 License](/LICENSE).

## <picture><source height="20" width="20" media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ibm-telemetry/telemetry-js/main/docs/images/ibm-telemetry-dark.svg"><source height="20" width="20" media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/ibm-telemetry/telemetry-js/main/docs/images/ibm-telemetry-light.svg"><img height="20" width="20" alt="IBM Telemetry" src="https://raw.githubusercontent.com/ibm-telemetry/telemetry-js/main/docs/images/ibm-telemetry-light.svg"></picture> IBM Telemetry

This package uses IBM Telemetry to collect de-identified and anonymized metrics data. By installing this package as a dependency you are agreeing to telemetry collection. To opt out, see [Opting out of IBM Telemetry data collection](https://github.com/ibm-telemetry/telemetry-js/tree/main#opting-out-of-ibm-telemetry-data-collection). For more information on the data being collected, please see the [IBM Telemetry documentation](https://github.com/ibm-telemetry/telemetry-js/tree/main#ibm-telemetry-collection-basics).
