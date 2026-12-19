# Read operations: the whole Registration over both Connections

Status: ready-for-agent
Type: task
Phase: 1
Blocked by: 01

See `../spec.md`, decisions 3, 5, 28 and "Architecture > Operations". Column names and navigation properties are in `../research.md`, sections 1 to 4.

Before starting, read the `## Comments` section of issue 01 for the types.

A new operations factory, `pluginRegistrationOperations(http)`, in `src/shared/lib/dataverse/pluginRegistration.ts`, wired through the Gateway recipe: commands in `src/messaging/contract/commands.ts` under the namespace `pluginRegistration`, page handlers in `src/page/handlers/pluginRegistration.ts`, and a `defineGateway` plus hook in `src/plugin-registration/hooks/`. Use `src/shared/lib/dataverse/pluginSteps.ts` and `pluginPackages.ts` as the starting point and leave them in place; they are removed in issue 12.

- `getRegistration()`: Packages, Assemblies, Plug-in Types, steps and Images, composed into the types from issue 01. Steps are filtered with `ishidden/Value eq false`. Images come from one read of `sdkmessageprocessingstepimages`. Keep the page count low: read each table once and join in memory, as the existing readers do. Record on each step whether `_sdkmessageprocessingstepsecureconfigid_value` is set; do not read the secure configuration here.
- `getStep({ id })`: one step in full with its Images, and its secure configuration when it can be read. A refusal to read the secure configuration is not an error: return "set, not readable".
- `getLayers({ id, componentName })`: Solution Layers for a Package, Assembly or step, through the existing `solutionLayerOperations`.
- Timeouts as the existing Gateways set them (90 seconds for the full read).
- Harness: stubs for the new commands and fetch routes in `dev/harness/chrome-shim.js`, seeded with two Packages (one managed), a classic Assembly holding a plug-in and a workflow activity, about fourteen steps across four Tables, three Images (one with every Column), a disabled step, and an `Update` step with no filtering Columns. Reuse the existing plug-in fixtures where they fit.

Acceptance:

- Tests with `createFakeHttp` cover the composed result, hidden steps left out, a step with no Table, an Assembly with no Package, paging, and the secure configuration cases (none, readable, not readable).
- Through the harness, the hook returns the seeded Registration over the Page connection and the Environment connection.
- `npm run typecheck`, `npm run lint` and `npm test` pass.

Not verifiable here, for the smoke test in issue 13: the real `$select` and `$expand` shapes, and the secure configuration read as a non-administrator.

## Comments
