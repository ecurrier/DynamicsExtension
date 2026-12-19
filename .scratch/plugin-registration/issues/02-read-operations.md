# Read operations: the whole Registration over both Connections

Status: resolved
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

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (187 files, 1762 tests, 32 of them new) and `npm run build` pass.

Operations, `pluginRegistrationOperations(http)` from `@/shared/lib` (`src/shared/lib/dataverse/pluginRegistration.ts`):

- `getRegistration(): Promise<Registration>`. Five reads in parallel, one per table (`pluginpackages`, `pluginassemblies`, `plugintypes`, `sdkmessageprocessingsteps`, `sdkmessageprocessingstepimages`), each through `getAllPages`, joined in memory. The lists come back in the order the platform returns them; `groupRegistration` does the sorting.
- `getStep({ id }): Promise<RegistrationStepDetails | null>`. The step, then its Plug-in Type, its Images and its secure configuration in parallel. `null` when the step does not exist or is not a Plug-in Step. A bad id rejects with `InvalidArgument`.
- `getLayers({ id, componentName }): Promise<SolutionLayers>`. `componentName` is one of `REGISTRATION_COMPONENT_NAMES.package`, `.assembly`, `.step`. The result is the existing `SolutionLayers` type; a failed read comes back in `unavailable`, not as a rejection.

Types added to `src/shared/types/pluginRegistration.ts` (import from `@/shared/types`):

- `StepSecureConfiguration`: `{ state: "none" } | { state: "readable"; id; value } | { state: "unreadable"; id }`. `id` is the secure configuration row, which the writes of issue 06 need.
- `RegistrationStepDetails`: `RegistrationStep` plus `secureConfiguration: StepSecureConfiguration`. It can be passed wherever a `RegistrationStep` is taken.
- `REGISTRATION_COMPONENT_NAMES` (`package: "PluginPackage"`, `assembly: "PluginAssembly"`, `step: "SDKMessageProcessingStep"`), `RegistrationComponentName`, and `RegistrationLayersRequest` (`{ id, componentName }`).

Gateway: `usePluginRegistrationGateway(connection)` from `@/plugin-registration/hooks`, which also exports `pluginRegistrationGateway` (for `createGateway` in tests) and the type `PluginRegistrationGateway`. Use it as the Query Builder uses `useQueryGateway`: `gateway.ops.getRegistration()`, `gateway.key("getRegistration")`, `gateway.ready`. Timeout: 90 seconds for `getRegistration`, the default 30 for the other two.

Commands, all `kind: "query"` with stale time 0: `pluginRegistration.getRegistration` (args `void`), `pluginRegistration.getStep` (`{ id }`), `pluginRegistration.getLayers` (`RegistrationLayersRequest`). Page handlers are in `src/page/handlers/pluginRegistration.ts`.

To add an operation later, touch these in one go: the `PluginRegistrationOperations` interface and factory; `CommandMap`; `STALE_TIMES` in `usePageQuery.ts` (queries only; the type forces it); `COMMAND_TIMEOUTS` in `invoke.ts` and `timeouts` in the Gateway if it is slow; the page handler; the `operations` list in `usePluginRegistrationGateway.ts` (`defineGateway` stops compiling until the list matches the commands); the stub and the fetch route in the shim; and the harness test below.

Also added: `isAccessDeniedError` (HTTP 401 or 403, directly or relayed by the page) beside `isNotFoundError` in `src/shared/lib/dataverse/errors.ts`.

Harness seed. The shim now has one Registration, shared by the old `pluginSteps.*` and `pluginPackages.*` stubs, the new `pluginRegistration.*` stubs, and the fetch routes. Ids are `00000000-0000-4000-8000-00000000NNNN`; only the last four digits are given here.

- Packages: `4300` Contoso.Plugins (unmanaged, 1.4.0, layers: Active) and `4301` Fabrikam.Integration (managed, 2.0.1, layers: Active on top of FabrikamIntegration).
- Assemblies: `4100` Contoso.Plugins (in 4300), `4102` Fabrikam.Integration (in 4301, managed), `4101` Contoso.Workflows (classic, unmanaged). By Assembly therefore opens as three rows.
- Plug-in Types in Contoso.Plugins: `4200` AccountPreCreate, `4201` ContactPostUpdate, `4204` ValidateCreditLimit, `4205` SyncToErp, `4206` AuditWriter, `4207` CalculateOrderTotals. In Fabrikam.Integration: `4203` SyncOrders. In Contoso.Workflows: `4208` OpportunityRollup and `4202` SendNotification (workflow activity, no steps).
- Steps `4000` to `4013`, fourteen, nine of them in the Contoso Package:
  - `4000` AccountPreCreate, Create of account, PreValidation.
  - `4001` ContactPostUpdate, Update of contact, PostOperation, filtering `emailaddress1, telephone1`.
  - `4002` ValidateCreditLimit, Update of account, PreOperation, filtering `creditlimit, creditonhold`, a description, Image `4400` (PreImage, three Columns).
  - `4003` ValidateCreditLimit, Create of account, PreOperation.
  - `4004` SyncToErp, Create of account, PostOperation, asynchronous, auto delete, unsecure configuration, secure configuration `4601` that cannot be read.
  - `4005` SyncToErp, Update of account, PostOperation, asynchronous, filtering `name, creditlimit, primarycontactid`, secure configuration `4600` that can be read, Images `4401` (PreImage, two Columns) and `4402` (PostImage, every Column).
  - `4006` AuditWriter, Update of account, PostOperation, synchronous, execution order 2, disabled, no filtering Columns.
  - `4007` AuditWriter, Update of account, PostOperation, asynchronous, execution order 2, filtering `name, ownerid`.
  - `4008` CalculateOrderTotals, Update of salesorder, PreOperation, filtering `discountpercentage`, with the typed name "Recalculate order totals when the discount changes".
  - `4009` OpportunityRollup, Win of opportunity, PostOperation, runs as "Integration Service" (`4500`).
  - `4010` OpportunityRollup, Update of opportunity, PostOperation, asynchronous, disabled, filtering `estimatedvalue`.
  - `4011`, `4012`, `4013` SyncOrders, managed: Create (PostOperation, asynchronous), Update (PostOperation, asynchronous, filtering `totalamount, statecode`, an Active layer on top of the managed one) and Delete (PreValidation) of salesorder.
- Warnings, three steps: `4005` (Image with every Column), `4006` (no filtering Columns, and duplicate), `4007` (duplicate of `4006`).
- Update of account in Run Order: `4002`, `4006`, `4005`, `4007`. Searching "credit" finds `4002`, `4003` and `4005`.
- No seeded step is without a Table, and none has an Image on `Create`.
- The fetch route for steps returns a fifteenth, hidden step (`4099`) unless the request filters on `ishidden`. The secure configuration route answers 403 for `4601`. The layers route answers only when the component name matches the kind of the id, so a wrong `componentName` shows as no layers.
- `src/test/harnessShim.ts` (`loadHarnessShim()`) loads the shim in node and gives `invoke(command, args)` and the fake `fetch`. `src/shared/lib/dataverse/pluginRegistration.harness.test.ts` uses it to check that the stubs and the real operations over the fetch routes return the same Registration, the same step for all fourteen, and the same Solution Layers. Extend it when a stub or a route is added.

Decisions the issue did not dictate:

- **Which step is a Plug-in Step.** The event handler is `_eventhandler_value`, or `_plugintypeid_value` when that is empty. A step is kept only when that id is a row of `plugintypes`; a step registered against a service endpoint is left out, in `getRegistration` and (as `null`) in `getStep`. No lookup annotation is needed for this.
- **Plug-in Types with no Assembly are dropped**, since `assemblyId` is not nullable. Assemblies and Plug-in Types are not filtered in any other way: every row the caller can read is returned, Microsoft's own included.
- **No Table.** A step with no message filter has `table: null`, and so does one whose filter says `none`.
- **`filteringattributes` and an Image's `attributes`** are split on commas, trimmed, and empties dropped.
- **The run-as user** is `{ id, name }` from `_impersonatinguserid_value` and its formatted value; `name` is null when the platform gives none. Formatted values are requested on the Package and step reads only.
- **An unknown `imagetype`** reads as `"PreImage"`.
- **A refusal is HTTP 401 or 403** on the secure configuration read. Any other failure of that read makes `getStep` fail, so a server error is not shown as "set, not readable".
- **`getStep` reads the Plug-in Type by id** (`plugintypes(<id>)`) and the Images with a `$filter` on the step, in place of `$expand`, to keep to request shapes the existing readers already use.
- **One seed for the old Areas and the new commands.** The old and new readers ask for the same entity sets over the Environment connection, so the fetch routes cannot serve two different Registrations. The old fixtures were reshaped into the seed above: the third Package (Contoso.Workflows) became the classic Assembly, Legacy.Plugins is gone, Contoso.Plugins is now unmanaged and Fabrikam.Integration is the managed Package with an Active layer. The Steps and Packages Areas still work on both Connections and show this seed. `dev/harness/README.md` describes it.
- **A test that loads the shim** was added because there is no Workspace page yet. It is the evidence for the acceptance line about both Connections.

Not verified here:

- The hook itself in a rendered page. What was exercised: the Gateway definition through `createGateway` on both Connections with mocks; the real operations against the shim's fetch routes, compared with the stubs; and the stubs and routes by hand in the served harness. The Steps and Packages Areas were opened in the harness on both Connections after the change.
- Against a real org, for the smoke test in issue 13: that `_eventhandler_value`, `configuration`, `_impersonatinguserid_value`, `_sdkmessageprocessingstepsecureconfigid_value`, `isworkflowactivity` and `ismanaged` (on `pluginassemblies` and `plugintypes`) are accepted in `$select`; that `_eventhandler_value` is filled for plug-in steps; how a service endpoint step looks; whether a filter with `primaryobjecttypecode` of `none` exists; the status code of a refused secure configuration read; the solution component names `PluginAssembly` and `SDKMessageProcessingStep` for `msdyn_componentlayers` (`PluginPackage` is the one already in use); and the size and time of the full read on an org with thousands of Microsoft steps.
