# Power Tools for Power Platform / Dynamics 365

Browser extension (Manifest V3) with productivity utilities for model-driven apps and Power Pages.

**Do things:** admin shortcuts, Fetch XML and URL generation, a column browser, find-column-on-form, Web API record payloads, code generation from your own Templates (classes and enums for tables and choices), form presets, viewing and editing every column of the open record through the Web API, Fetch XML queries and a Query Builder to write, run and check them and to compare one query's results across several environments, security role management, a Plug-in Registration workspace that reads, registers and changes packages, assemblies, steps and images, environment variable management, and record transport between environments.

**Understand things:** read-only investigation tools that answer _why_ the platform is behaving as it is — what automation runs on a table, why a user can or cannot see a record, what changed on a record and when, which solution layer is winning, what depends on a column (including cloud flows), and which scripts and control states are in play on the open form.

Built with [WXT](https://wxt.dev), React, TypeScript, Fluent UI v9, TanStack Query, Zustand, and CodeMirror 6.

## Development

```bash
npm install
npm run dev
```

`npm run dev` builds to `.output/chrome-mv3-dev` and launches a Chrome profile with the extension loaded and hot reload enabled.

To load a production build manually:

```bash
npm run build
```

Then open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `.output/chrome-mv3`.

Other scripts:

| Script              | Purpose                          |
| ------------------- | -------------------------------- |
| `npm run typecheck` | TypeScript project check         |
| `npm run lint`      | ESLint                           |
| `npm test`          | Vitest unit tests                |
| `npm run zip`       | Store-ready archive in `.output` |

## Code generation

The Code Generation module renders a **Template** against a table or a choice read from the open environment. Templates are logic-less and Mustache-style: `{{path}}` inserts a value, `{{#list}}...{{/list}}` repeats a block per item (or once for a truthy value), `{{^flag}}...{{/flag}}` renders when a value is false or empty, and `{{! text }}` is a comment. Built-in Templates (C# early-bound class, TypeScript interface, C# enum, JavaScript object) are read-only; clone one under Code Generation > Templates, edit it with the live preview, star it as the default for its kind, and export the JSON to share it. The Developer utilities Generate Table Class and Generate Choice Code Snippet open Generate with the current table selected.

Data available to a table Template:

| Path                                                                                                                                                                                           | Meaning                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `table.logicalName`, `table.schemaName`, `table.displayName`, `table.displayCollectionName`, `table.entitySetName`, `table.primaryIdAttribute`, `table.primaryNameAttribute`, `table.isCustom` | Table metadata                                                                                                                                                              |
| `table.identifier`, `table.identifierCamel`                                                                                                                                                    | PascalCase and camelCase names from the schema name, minus the `prefix` setting (one or more publisher prefixes, comma separated)                                           |
| `columns[]`                                                                                                                                                                                    | One entry per column: primary id, primary name, then alphabetical; helper and bookkeeping columns are excluded unless Show system columns is on                             |
| `logicalName`, `schemaName`, `displayName`, `identifier`, `identifierCamel`                                                                                                                    | Column names                                                                                                                                                                |
| `type`, `csType`, `tsType`, `kind`, `attributeType`                                                                                                                                            | `type` follows the Template language; the map is fixed: lookups are `EntityReference`, choices `OptionSetValue`, DateOnly-behaviour dates `DateOnly?`, value types nullable |
| `isPrimaryId`, `isPrimaryName`, `isRequired`, `isCustom`, `isLookup`, `isChoice`, `isMultiChoice`, `isDateOnly`, `isValidForCreate`, `isValidForUpdate`, `isFirst`, `isLast`                   | Flags for sections                                                                                                                                                          |
| `maxLength`, `precision`, `targets[]` (`logicalName`, `navigationProperty`, `entitySetName`, `identifier`), `choiceName`, `choiceIdentifier`                                                   | Type-specific details                                                                                                                                                       |
| `settings.<key>`                                                                                                                                                                               | The Template's settings, prefilled with their defaults in Generate                                                                                                          |

A choice Template sees `choice.name`, `choice.displayName`, `choice.identifier`, `choice.identifierCamel`, `choice.identifierPlural`, `choice.scope`, `choice.tableLogicalName`, `choice.options[]` (`label`, `identifier`, `identifierUnderscored`, `value`, `isFirst`, `isLast`), and `settings`. `choiceIdentifier` on a column matches `choice.identifier` for the same choice, so a table class can reference the enum a choice Template generates.

## Project layout

```
src/
  entrypoints/      popup, side panel, background worker, one page per Workspace, and the page bundle injected into Dynamics tabs
  app/              shell, providers, session bootstrap, tab binding
  messaging/        typed command contract, page bridge, popup client and TanStack hooks
  page/             code that runs inside the Dynamics page (Xrm access), no React
  background/       code that runs in the background worker: impersonation, token requests, alerts, the side panel
  modules/          one folder per module: module.ts registration, areas/, lib/, hooks/
  workspaces/       how a Workspace is launched, hosted in the pinned window, and linked to from another one
  plugin-registration/, plugin-traces/, query-builder/, results-viewer/,
  schema-tools/, security-tools/, data-transporter/
                    one folder per Workspace: its components, store, hooks/ and lib/
  shared/           components, storage schema and migration, stores, theme, pure helpers
  test/             builders and fakes that the unit tests share
```

### Adding a module

1. Create `src/modules/<name>/` with a `module.ts` exporting a `ModuleDefinition` (id, label, icon, areas).
2. Put each area under `areas/<area>/` with its component, and pure logic under `lib/`.
3. Register the module in `src/modules/registry.ts`.

Navigation, navigation search, breadcrumbs, page-context gating, and last-visited and recent Area persistence derive from the registry. Search matches an Area by its label, its Module, its `tooltip`, and its `keywords`; give `keywords` the words people type that the label and tooltip do not contain, starting with the terms `CONTEXT.md` says to avoid (attribute, entity, option set). A Utilities Area also lists its cards in `utilities`, from the catalog in `src/modules/utilities/lib/catalog.ts` that its `TaskCard`s render, so a search can open the Area and outline the card it found.

Shared components exist so screens behave the same way.

An Area's toolbar is not the Area's to place. Pass `search`, `filters`, `actions` and at most one `primaryAction` to `AreaShell`, which renders them in one row at the top of the Area's page; there is no slot for a toolbar anywhere else. Keep form controls on the page, not in the app header. Collapse an Area's filters behind `FilterPanel`, which carries the count of the ones that are set. `FormRow` is for a row of form controls inside the content, not for a toolbar.

Search and filter with `SearchField`, or with `TableFilter` and `useTableFilter` for a table; selection is held by the caller, so filtering narrows what is shown and never what is picked, which is how a set is assembled over several searches. Name what is searched in the placeholder ("Search variables"), never "Filter". Render a label with `TextBadge`, which truncates and carries its full text in a `title`; a value from a fixed set with `ValueChip` and a palette from `ValueChip/palettes.ts`, so the same privilege depth is the same colour everywhere. Pick from a long list with `MultiSelectPicker`. Explain an Area that is empty on arrival with `StepExplainer`. And never ask the user to type something the environment knows: tables come from `investigate.listTables`, solutions and publisher prefixes from `global.getSolutions`.

Messages go to four surfaces, and only one each. Validation goes to the Fluent `Field` of the control it is about, with `useFieldProblem`. A failure the user must act on goes to the banner, with `useBanner`; `FailureBridge` already sends every mutation failure there, so a call site that reports its own must carry `meta: { silent: true }`. A partial failure opens the run's result view. A success or a plain notice is a toast, with `useAppToast`.

Power Tools now writes metadata. Attribute updates go through `src/shared/lib/dataverse/attributeSearch.ts` and must send only the properties being changed, carry `MSCRM.MergeLabels`, and be published afterwards for the tables that actually succeeded. Bulk, non-transactional changes go through the Bulk Run engine in `src/shared/lib/bulkRun/` and `src/shared/components/BulkRun/`: supply a plan and an executor and you get preview, confirm, progress, a per-item result, and retry of whatever did not succeed. Do not hand-roll a confirmation dialog for a multi-item write.

Areas render in all three Surfaces (popup, pinned window, side panel), so an area has to be usable at about 400px. Layout that adapts to the Surface must use a container query, not a media query: the popup has a fixed 700px root inside a viewport of any size, so a media query reads the viewport and gets it wrong. `TaskGrid` and `AreaShell` are the worked examples. An Area that cannot work at panel width declares `fit: "window"`, and one that is a Workspace declares `fit: "workspace"` with the Workspace it opens; `SurfaceFitGate` enforces both, the way `PageRequirementGate` enforces a Page Requirement. A tier is earned by failing in the harness at 400px, not guessed while writing the Area. Keep a stylesheet in the entrypoint that needs it rather than anywhere reachable from the `@/app` barrel, or it is bundled into the Workspace pages too. See `docs/adr/0002-extension-surfaces.md` and `docs/adr/0003-area-width-and-workspace-launch.md`.

### Adding a page command

1. Add the command to `CommandMap` in `src/messaging/contract/commands.ts`.
2. Implement the handler in `src/page/handlers/<module>.ts`; the exhaustive `HandlerMap` fails to compile until it exists.
3. Call it from the popup with `usePageQuery` (reads) or `usePageMutation` (actions).
