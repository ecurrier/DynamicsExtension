# Registration model: groupings, Run Order, warnings, names

Status: ready-for-agent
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
