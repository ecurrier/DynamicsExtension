# Registration model: groupings, Run Order, warnings, names

Status: resolved
Type: task
Phase: 1

See `../spec.md`, decisions 7, 8, 9, 11, 12, 18, 20, 25 and "Architecture > Model and checks". Vocabulary in `CONTEXT.md`.

Pure logic in `src/shared/lib/pluginRegistration/`, with a barrel and colocated tests, and types in `src/shared/types/pluginRegistration.ts`. No UI, no extension APIs, no HTTP. It is imported from `@/shared/lib/pluginRegistration`.

- Types for a Registration as read from an Environment: Packages, Assemblies (with the Package they belong to, or none), Plug-in Types (with a workflow activity flag), Plug-in Steps (message, Primary table or none, stage, mode, execution order, enabled, managed, filtering Columns as a list, description, run-as user, async auto delete, unsecure configuration, whether a secure configuration is set, the stored name) and Images (type, name, entity alias, Columns as a list, request property name). Start from `src/shared/types/pluginSteps.ts` and `pluginPackages.ts`; those two files are deleted in issue 12, so do not extend them.
- `groupRegistration(registration, grouping)` for the three groupings (decision 7), returning a tree of group nodes and step ids. A Package with exactly one Assembly has no Assembly level. Classic Assemblies sit at the top level beside Packages. Every group node carries its step count.
- Run Order (decision 11): a comparator by stage, then synchronous before asynchronous, then execution order, then name. By Table and By message list a leaf's steps in Run Order.
- The three warnings (decision 25) as `stepWarnings(step, registration)`, returning a list of warning kinds. The duplicate check compares Plug-in Type, message, Table and stage.
- The derived step name (decision 20): `<typename>: <message> of <table>`, "of any Entity" with no Table, and `isDerivedStepName(step)` so the modal knows whether the stored name was typed by a person.
- Image rules (decision 18): `imageTypesFor(message, stage)` and `imagePropertyName(message)`. The messages and properties are the documented table in `../research.md`, section 4, with one deliberate change: `Create` uses `Id`. A message not in the table supports no Images.
- `stepMatches(step, text)` over Plug-in Type, message, Table and filtering Columns, and the three filters of decision 12.
- Which messages take filtering Columns: `Update` and `UpdateMultiple`.

Acceptance:

- Unit tests cover each grouping (including the single-Assembly Package and a classic Assembly), Run Order across all four lanes, each warning and its absence, the derived name with and without a Table, a typed name that happens to differ, the Image rules for `Create`, `Update`, `Delete` and `SetState` at each stage, and a message with no Images.
- `npm run typecheck`, `npm run lint` and `npm test` pass.

## Comments

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint` and `npm test` pass (184 files, 1730 tests, 128 of them new).

Types, from `@/shared/types` (`src/shared/types/pluginRegistration.ts`):

- `Registration`: `{ packages, assemblies, pluginTypes, steps }`, four flat lists joined by id. Images are nested on their step.
- `RegistrationPackage`: `id, name, uniqueName, version, isManaged, modifiedOn, modifiedBy`.
- `RegistrationAssembly`: `id, packageId` (null for a classic Assembly), `name, version, isManaged, modifiedOn`.
- `RegistrationPluginType`: `id, assemblyId, typeName, isWorkflowActivity, isManaged`.
- `RegistrationStep`: `id, name` (the stored name), `pluginTypeId, pluginTypeName, message, table` (null for none), `stage, mode, executionOrder, enabled, isManaged, filteringColumns: string[], description, runAsUser: RegistrationUser | null` (null is the calling user), `asyncAutoDelete, unsecureConfiguration, hasSecureConfiguration, images: RegistrationImage[]`.
- `RegistrationImage`: `id, type: ImageType, name, entityAlias, columns: string[]` (empty means every Column), `messagePropertyName`.
- `RegistrationUser`: `id, name`.
- `ImageType`: `"PreImage" | "PostImage" | "Both"`, with `IMAGE_TYPE_CODES` (0, 1, 2) for the operations to map `imagetype`.
- `STEP_STAGE` (`PreValidation` 10, `PreOperation` 20, `PostOperation` 40), `STEP_MODE` (`Synchronous` 0, `Asynchronous` 1), and `STEP_STAGE_LABELS`, `STEP_MODE_LABELS` (`Record<number, string>`, the words of decision 19). `stage` and `mode` on a step stay plain numbers, as the platform returns them.
- `RegistrationGrouping`: `"assembly" | "table" | "message"`.
- `RegistrationGroup`: `{ key, stepCount, groups: RegistrationGroup[], stepIds: string[] }` plus one of `{ kind: "package", package }`, `{ kind: "assembly", assembly }`, `{ kind: "pluginType", pluginType }`, `{ kind: "table", table: string | null }`, `{ kind: "message", message }`. Narrow on `kind`.
- `StepWarning`: `"updateWithoutFilteringColumns" | "imageWithAllColumns" | "duplicateStep"`.
- `StepFilters`: `{ hideManaged, onlyDisabled, onlyWithWarning }`.

Functions, from `@/shared/lib/pluginRegistration` (import from that path; it is not in the `@/shared/lib` barrel):

- `groupRegistration(registration, grouping): RegistrationGroup[]` and `groupStepIds(group): string[]` (every step id beneath a group, in display order).
- `compareRunOrder(left, right): number`, over `stage, mode, executionOrder, name`.
- `stepWarnings(step, registration): StepWarning[]`, always in the order of the `StepWarning` union.
- `derivedStepName(step): string` and `isDerivedStepName(step): boolean`.
- `imageTypesFor(message, stage): ImageType[]` (never `"Both"`) and `imagePropertyName(message): string | null` (null when the message supports no Images).
- `takesFilteringColumns(message): boolean`.
- `stepMatches(step, text): boolean`, `stepPassesFilters({ step, filters, registration }): boolean`, and `NO_STEP_FILTERS`.

`stepWarnings`, `derivedStepName`, `isDerivedStepName`, `compareRunOrder` and `stepMatches` take a `Pick` of `RegistrationStep`, so a modal draft can be passed as long as it has those fields.

Test builders for later issues, in `src/test/registration.ts` (`@/test/registration`): `registrationPackage`, `registrationAssembly`, `registrationPluginType`, `registrationStep`, `registrationImage` (each `(id, overrides)`) and `registrationOf(parts)`.

Decisions the issue did not dictate:

- **Not in the shared barrel.** Nothing heavy is imported, so this is not the fetchxml problem. It is kept out because the issue fixes the import path, because names like `stepMatches` and `stepWarnings` only read correctly with `pluginRegistration` in the path, and because neither `page.js` nor `background.js` has a use for it.
- **Type names carry a `Registration` prefix** because `PluginStep`, `PluginPackage`, `PackageAssembly` and `PackageType` are still exported from `@/shared/types` until issue 12.
- **The step carries `pluginTypeName`** beside `pluginTypeId`, because `stepMatches(step, text)` and `isDerivedStepName(step)` take the step alone. Issue 02 fills it from the Plug-in Type's `typename`.
- **A step appears in a grouping only if its Plug-in Type, and that type's Assembly, are in the Registration.** This keeps the three groupings showing the same steps. A step registered against a service endpoint has no Plug-in Type; issue 02 should leave such steps out of the read, since `pluginTypeId` is not nullable.
- **Group keys** are `package:<id>`, `assembly:<id>`, `pluginType:<id>`, `table:<logical name>` (`table:` for no Table) and `message:<name>`; a second-level group under By Table or By message is prefixed with its parent, for example `table:account/message:Update`. They are unique within a tree and stable across reloads, so the set of expanded keys survives a change of grouping.
- **Order.** Packages and classic Assemblies are sorted together by name; Assemblies and Plug-in Types by name; Tables by logical name with "no Table" last; messages by name. Under By Assembly a Plug-in Type's steps are sorted by message, then Table, then Run Order. Text is compared without regard to case.
- **By Assembly shows everything registered**, including a Package with no Assembly, a Plug-in Type with no steps and workflow activities. By Table and By message show only Tables and messages that have steps. An Assembly whose `packageId` matches no Package is shown at the top level.
- **Run Order's last tie-break is the stored step name.** Steps equal on all four compare as 0 and keep their input order.
- **Filtering is done before grouping.** `groupRegistration` groups the steps it is given, so narrow with `{ ...registration, steps: registration.steps.filter(...) }` and pass that in; counts then reflect the filter. Under By Assembly, groups with `stepCount` 0 remain and the caller hides them while a search or filter is on. Pass the whole Registration, not the narrowed one, to `stepPassesFilters` and `stepWarnings`: the duplicate check needs every step.
- **`stepWarnings` keeps an index per `registration.steps` array** (a `WeakMap`), so calling it for every row is cheap. It relies on the array not being changed in place; replace it, as TanStack Query does.
- **The duplicate check ignores the step's own id**, so a draft with the id of the step it edits is not its own duplicate, and a step not yet registered can use any id that is not in the Registration (for example `""`). Disabled steps count. Execution mode is not compared, as the issue says.
- **The `Update` warning is for `Update` only**, as decision 25 says, although `UpdateMultiple` also takes filtering Columns.
- **A blank stored name counts as derived**, so a step being registered starts with the derived name. Otherwise the comparison is exact, including case.
- **`stepMatches` uses the shared `matchesFilter`**: every word typed must be found somewhere in the Plug-in Type name, message, Table or filtering Columns. The stored name and description are not searched.
- **`imagePropertyName` returns one property per message.** The documented table gives alternatives for two: `Merge` (`Target` or `SubordinateId`) returns `Target`, and `Send` (`FaxId`, `EmailId` or `TemplateId`) returns `EmailId`. An Image read from the Environment keeps whatever `messagePropertyName` it has.
- **Message names are matched exactly**, case included, everywhere (`Create`, not `create`).
- `STEP_STAGE_LABELS` and `STEP_MODE_LABELS` were added so that no later issue reaches for `PLUGIN_STEP_STAGE_LABELS`, which says "Sync" and "Async" and is deleted in issue 12.

Not verified, for the smoke test in issue 13: `Id` as the request property for an Image on `Create`; `Target` for `Merge` and `EmailId` for `Send`; that `CreateMultiple` and `UpdateMultiple` really take no Images (the documented table does not list them, so none are offered); the size of a real Registration, which decides whether the warning index matters.
