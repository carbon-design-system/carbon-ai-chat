# Element manifests

Edit the source table and public types when changing flattened host config. The CEM plugin reads those literal declarations and fails on unsupported expressions. Keep property-only fields free of attributes.

The public host interfaces can extend a config field's type. The plugin reads those overrides from source too. The field table still controls its HTML attribute. Keep each host linked to its public interface in the analyzer config.

`npm run build --workspace=@carbon/ai-chat` bundles the package, then runs its `custom-elements` script. The analyzer generates `custom-elements.json`; never edit or commit it. `npm run test:manifest --workspace=@carbon/ai-chat` runs the pure analyzer fixtures. The package test script runs them before Jest.

The Rollup watcher does not rerun the analyzer. After table, type, or host metadata edits, run `npm run custom-elements --workspace=@carbon/ai-chat` from the root to refresh the CEM.

The manifest keeps each concrete host declaration on its pure class module. Its public registering index owns the custom-element definition and points back to that declaration. Inherited config metadata stays on each host. The plugin checks that the public barrel loads the actual registration; a type-only import does not count. The abstract base has no public module or tag. Keep all references resolvable in packed packages.

## What builds and checks do

The build generates the host manifest from the literal config table, public types, and each linked host interface.
It reads existing decorators for tag names and own reactive fields. The one other list is the `@attr` block on `FlattenedConfigElement`: `telemetry:config` reads it through web-component-analyzer, and `test:manifest` fails when it drifts from the table.
The analyzer rejects unsupported table syntax, duplicate fields, and table/type mismatches.

The root `npm run test:manifest-consumer` checks packed discovery, shipped references, and host metadata against runtime attributes, runtime properties, and declarations.
It runs from the root test gate. Run it after a fresh build; it does not build the packages itself (see the [build preflight](../../../references/commands.md#build-preflight)).
The GitHub components test job runs it too. Run it before opening a PR that changes manifest inputs.
The root `npm run test:carbon-consumer` installs the packed packages with the Carbon v12 prereleases. It runs the same reference and host parity checks as `test:manifest-consumer`, against the hosts that the v12 build registers in the browser.
In CI it has its own workflow, `consumer-check.yml`, which runs nightly, and only on the PRs that change the check itself. Until that workflow is on `main`, it runs after each merge into `next` instead of nightly. If your change could break an installed package, run the check yourself.
Its negative mutations catch missing or duplicate fields, lost host overrides, and optional callback type errors.

## Steps for a config or host change

- Add config fields to `PublicConfig` and `FLATTENED_PUBLIC_CONFIG_FIELDS`. Use literal entries that the analyzer can read. A conversation field that belongs on `ChatSDKConfig` goes there instead: `PublicConfig` inherits it, and the analyzer reads the bases listed in `configBases`, minus the keys `PublicConfig` omits.
- Keep runtime attribute options accurate. `attribute: false` means property-only. Keep `aiEnabled` Boolean in the public type despite its custom converter.
- Put host-specific type overrides in the linked public host interface. Keep that interface association in the analyzer config.
- For own reactive fields, keep the decorator, source type, and public interface aligned. Default Lit attribute names are lowercase.
- For a new host, add its source, published entry, and interface to the analyzer config. Extend the packed host expectations and declaration entries.
- Add a pure fixture when new source syntax needs parser support. Unsupported syntax must fail instead of dropping fields.
- Rebuild, then run the following checks from the repository root.
- Inspect the changed fresh manifest entries and the affected rendered docs. Follow the package gate for runtime or public type changes.

```bash
npm run test:manifest --workspace=@carbon/ai-chat-components
npm run test:manifest --workspace=@carbon/ai-chat
npm run test:manifest-consumer
npm run test:carbon-consumer
```

The checks do not prove all event detail types, slots, style hooks, or external type symbols. Those broader guards belong to #2287 and #2551.
Keep any new coverage claim scoped to the checks that ran.

## Related guidance

- [Package guidance](../AGENTS.md) — source, build, and test rules
- [Components manifest pipeline](../../ai-chat-components/references/component-authoring.md#manifest-and-react-wrappers) — shared tag plugin and component metadata
