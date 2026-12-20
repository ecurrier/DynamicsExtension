# Plug-in Registration

Status: ready-for-human (phase 1, issues 01 to 13, is built and passes in the harness; smoke-test-phase-1.md needs a person and a real org; phase 2, issues 14 to 17, is not started)
Decided: 2026-12-18 and 2026-12-19 (grilling session, four rounds of prototypes)

## Problem

Registering and maintaining plug-ins today means leaving the browser for the Plug-in Registration Tool in XrmToolBox. Power Tools covers two slices of that job in two Areas that draw the same hierarchy twice: Steps can only enable and disable a Plug-in Step, and Packages can only update an existing Package from a `.nupkg`. Neither can register a step, edit one, add an Image, or register a new Package.

The goal is one Workspace that replaces both Areas and removes the dependency on the desktop tool for plug-ins: read the whole Registration of an Environment, register and change steps and Images, register, update and unregister Packages and Assemblies, and do the everyday things with fewer clicks than the desktop tool takes.

Two phases are committed. Phase 1 is the Workspace and everything that needs no knowledge of what is inside a built file. Phase 2 reads the built file in the browser, which brings the update preview and registering classic Assemblies. Custom APIs are an optional later phase, named here and not specified.

## Vocabulary

Terms from `CONTEXT.md`: Workspace, Module, Area, Width tier, Step explainer, Connection, Page connection, Environment connection, Gateway, Environment, Table, Column, Record, Bulk Run, Solution Layer, Package, Assembly, Plug-in Type, Plug-in Step, Trace Log, and (added in this session) **Plug-in Registration**, **Registration**, **Register**, **Unregister**, **Run Order**, **Image**.

## Decisions

### Shape

1. **One Workspace replaces two Areas.** Module Plug-ins keeps two Areas, both `fit: "workspace"`: `plugins.registration` (label "Registration", Workspace id `plugin-registration`) and `plugins.traces`. The Steps and Packages Areas and their code are deleted. The legacy ids `plugins.steps`, `plugins.packages` and `pluginsteps.steps` resolve to `plugins.registration`. From the side panel the Workspace opens in a tab, as every Workspace does (ADR 0003); toggling a step beside the form at panel width is given up.
2. **The Trace Viewer stays a separate Workspace**, linked both ways (decision 27).
3. **What can be registered.** Packages, Assemblies (inside a Package and classic), Plug-in Types (workflow activities are shown and marked, and have no steps), Plug-in Steps and Images.
4. **Writes go as deep as the desktop tool for those kinds**, within the phase split of decision 30: register, update and unregister a Package or Assembly; create, edit, delete, enable and disable a step, including unsecure and secure configuration and the user it runs as; create, edit and delete an Image.
5. **Both Connections, one at a time.** A Page connection acts as the signed-in user and an Environment connection as the Service Principal. The Workspace shows one Environment. Switching Connection reloads the Registration and closes any open modal without saving.

### Layout

6. **One list in the window, and a modal for every edit.** The window holds a single centred column: a bar and a collapsible list. Nothing sits beside the list. Editing a step, registering a step, updating, registering a Package and unregistering each open a modal, so attention stays on one area at a time. This came out of three rounds of throwaway prototypes, kept on the `prototype/plugin-registration` branch under `src/plugin-registration-prototype/` (variant G is the one chosen):
   - Round 1 (A, B, C), a list beside a tall form in three arrangements, was rejected: a step could not be read without clicking it, and it was the desktop tool's dialog flattened into a pane.
   - Round 2 (D, E, F), an editable sheet, drill-in columns and a board of messages against stages, was rejected as too much information: every region of the window showed different properties.
   - Round 3 (G, H, I): G won. H, one level at a time, showed less but added a click to reach anything. I, the same form expanding under the row, was there for comparison with the modal.
   This is a deliberate departure from the Query Builder, whose rows are their own editors beside a details pane. A Query is edited continuously; a step is opened, changed and closed.
7. **Three groupings of the same list.** By Assembly: Package or classic Assembly, then Plug-in Type, then step. By Table: Table, then message, then step. By message: message, then Table, then step. A Package that holds exactly one Assembly shows its Plug-in Types directly beneath it, without an Assembly level. The grouping is remembered between visits.
8. **Rows say little.** A step row shows what triggers it ("Update of account") under By Assembly, or its Plug-in Type under the other two groupings, then its stage and execution mode, a warning mark when it has one (decision 25), a Managed badge when it is managed, and the Enabled switch. A group row shows its name, a short caption with a step count, and its actions.
9. **Images show in the list.** A step that has Images gets its own chevron. Opened, each Image is a row beneath the step showing its entity alias, type and Columns. Selecting an Image row opens the step's modal.
10. **Everything starts collapsed.** The list opens as one row per top-level group. What the user expands stays open for the visit, including across a change of grouping, and is not remembered between visits. An "Expand all" and "Collapse all" button sits in the bar. Searching or filtering opens whatever matches.
11. **Run Order is a grouping, not a screen.** Under By Table and By message the steps of one message on one Table are listed in Run Order, each with its execution order number in front. There is no separate pipeline view.
12. **Search and filter.** One search box matches Plug-in Type, message, Table and filtering Columns. A Filter menu offers: hide managed, only disabled steps, only steps with a warning. All start off.
13. **The header** carries the title, the shared `ConnectionPicker`, the solution picker (decision 22), a reload button, and "Open in a new tab" when hosted in the pinned window.

### The step modal

14. **One modal for a step.** Fields in order: Plug-in Type; Message and Primary table side by side; Filtering columns (only when the message takes them: `Update` and `UpdateMultiple`); Stage, Execution mode and Execution order on one row; Images; then More options, collapsed, which says how many of its fields are set. More options holds Step name, Run in user's context, Description, "Delete AsyncOperation if StatusCode = Successful" (asynchronous steps only), Unsecure configuration and Secure configuration. The two configuration fields resize vertically. The modal also shows which solutions hold the step.
15. **Nothing is written until Save.** Save is disabled until something changes. Cancel and closing the modal discard. The Enabled switch on a row writes at once. Delete asks first.
16. **Every picker is searchable**, through the control the Query Builder already uses (promoted to a shared component): Plug-in Type, Message, Primary table, Columns, the user to run as, and the solution. It matches logical and display names, ranks names that start with what was typed first, caps what it renders and says how many more there are. A real Environment has hundreds of messages, more with Custom APIs, and Custom API messages are marked as such.
17. **Messages and Tables narrow each other.** The Message list is every message that allows custom steps. Once a Primary table is chosen the list shows only the messages that Table supports, and choosing a message first narrows the Tables the same way. A message with no Table (a global message or an unbound Custom API) is registered with Primary table "(none)".
18. **Only valid choices are offered.** Asynchronous is offered only for PostOperation, and choosing it moves the stage there. An Image type is offered only where the platform allows it: no pre-image on `Create`, no post-image on `Delete`, post-images only in PostOperation. Images are offered only for the messages the platform documents as supporting them; for any other message the modal says Images are not available.
19. **Wording.** "Primary table" and "Filtering columns" follow the glossary. Everything else keeps the desktop tool's words, because that is what a plug-in developer already knows: Stage, Execution mode, Execution order, Run in user's context, Entity alias, Unsecure configuration, Secure configuration, PreValidation, PreOperation, PostOperation, Synchronous, Asynchronous, PreImage, PostImage. Pickers show logical names with display names as secondary text. Static text appears only where a name is not enough, in Simplified Technical English, and optional fields are grouped under a heading that says "(optional)".
20. **The step name follows the step.** Left alone, the name is `<Plug-in Type>: <message> of <Table>` ("of any Entity" with no Table), recomputed whenever those change. Once the user types a name it is kept as typed.
21. **Secure configuration that cannot be read.** Dataverse lets only system administrators read it. When a step has one and it cannot be read, the field says that one is set, and the user can still replace it or clear it.
22. **Two fields are left out.** Deployment and Secondary entity are not offered. Every step is registered for the server with no secondary Table.
23. **Duplicate** opens "Register step" filled in from the step, Images included. Nothing is written until Register.

### Registering and solutions

24. **A solution for new registrations.** The header has a searchable picker of unmanaged solutions, remembered per Environment. Every Package, step and Image registered through the Workspace is created in that solution. The modal of an existing step lists the solutions that hold it and offers "Add to solution".
25. **Three warnings.** An `Update` step with no filtering Columns; an Image that carries every Column; the same Plug-in Type registered more than once on one message, Table and stage. Each shows as an orange mark on the row and is explained inside the step's modal. A Plug-in Type with no steps is not a warning; its row says "no steps".
26. **Enable and disable in bulk** through the "⋯" menu on any group row, which also holds "Unregister…" for the user's own Packages, Assemblies and Plug-in Types. There are no checkboxes on steps. A bulk change is a Bulk Run with an outcome per step. The existing setting that asks before a step is enabled or disabled still applies, to a single switch and to a group.
27. **Arriving from elsewhere.** Opening a step from Table Automation or from a trace lands in the Workspace with that step's parents expanded and its row highlighted and scrolled into view. The modal does not open by itself. The step modal and the Plug-in Type's menu have "Open traces", which opens the Trace Viewer filtered to them.
28. **Managed and hidden.** The platform's hidden steps are never shown. Managed steps, Plug-in Types, Assemblies and Packages are shown and marked. Changing one is allowed after a warning that it adds an Active layer, as the Packages Area warns today; an existing Active layer is called out. If the platform refuses, its own message is shown.
29. **Unregistering** a Package, Assembly or Plug-in Type first says what goes with it (how many Plug-in Types, steps and Images), then runs as a Bulk Run that deletes the steps before their parent and reports an outcome per item. There is no type-the-name confirmation. A Plug-in Type inside a Package belongs to the Package and cannot be unregistered by itself; there the menu offers to delete its steps and says why.

### Packages, Assemblies and phases

30. **The phase split.**
    - Phase 1: everything in decisions 1 to 29; registering, updating and unregistering a Package; updating and unregistering a classic Assembly. A classic Assembly cannot be registered new in phase 1, and Plug-in Types added to one by an update do not appear until phase 2.
    - Phase 2: the built-file reader (decision 33), the update preview (decision 34), registering a classic Assembly, and keeping a classic Assembly's Plug-in Types in step with its file on update.
31. **Updating** opens a modal that carries over what the Packages Area does today: drop the file or choose it, "update again" from the remembered file, the warnings for a managed Package and for an existing Active layer, and the name mismatch note. The file is remembered per Environment and per Package or Assembly. The group row shows "New build" and a primary Update button when the remembered file is newer than what is registered, where the browser still holds permission to read it.
32. **Registering a Package** asks only for the file. The Package id and version are read from the `.nuspec` inside it; the name is the solution publisher's prefix, an underscore, and the id; the Package is created in the header's solution. The modal shows the name, version and solution before the user confirms. Dataverse registers the Assemblies and Plug-in Types it finds.
33. **Our own reader for built files (phase 2).** ADR 0005. Written from ECMA-335 and Microsoft's PE format documentation, with no code ported from any other tool.
34. **The update preview (phase 2).** Before upload, the Update modal shows the Plug-in Types the new build adds and removes, and names any removed Plug-in Type that still has steps, because Dataverse rejects such an update. It offers to delete those steps and then update, as one Bulk Run. A type whose base class is in another file the reader cannot see is listed as "not determined", never guessed.

### Left out on purpose

35. **Statistics are dropped.** Microsoft documents the statistics table as no longer operational or supported.
36. **No comparison across Environments, no Registration as a file, no restore of deleted items, no watching the build file, no changing settings on many steps at once.** Each was considered and declined.

## Architecture

**Model and checks**, `src/shared/lib/pluginRegistration/`, pure, no React, tested in node: the Registration composed into the three groupings; Run Order; the three warnings; the derived step name; the Image rules (which types a message and stage allow, and the request property each message uses); the search and filter predicates. Types in `src/shared/types/pluginRegistration.ts`.

**Operations**, `src/shared/lib/dataverse/pluginRegistration.ts`, a `pluginRegistrationOperations(http)` factory following the Gateway recipe (commands in `src/messaging/contract/commands.ts`, page handlers in `src/page/handlers/`, `defineGateway`). It replaces `pluginSteps.ts` and `pluginPackages.ts`, keeping their readers. Reads: the whole Registration (Packages, Assemblies, Plug-in Types, steps, Images, with hidden steps filtered out); one step in full; the messages that allow custom steps; the messages of one Table and the Tables of one message, from `sdkmessagefilters` filtered per Table or per message, never the whole table; a step's solutions; Solution Layers; unmanaged solutions with their publisher prefix. Writes: step create, update, delete and state; Image create, update, delete; secure configuration create, update, delete; Package create, update, delete; Assembly update and delete; Plug-in Type delete; add to solution. Creates send the `MSCRM.SolutionUniqueName` header. Column metadata comes from the existing readers.

**Saving a step is a sequence, not a transaction.** Order on create: secure configuration, step, Images. On edit: the step, then Images added, changed and removed, then secure configuration. If a write fails the modal stays open, says which parts were saved and shows the platform's message, and the step is reloaded so the modal shows what is now true. A `$batch` change set is not used.

**Workspace**, `src/plugin-registration/` and `src/entrypoints/plugin-registration/`, registered the way the Query Builder is (`WorkspaceId`, a `PluginRegistrationLaunch` type carrying the source tab or Environment and an optional step id to arrive at, `WORKSPACE_PAGES`, launch storage item, `areaWorkspaceLaunch`, `WorkspaceOutlet`, a line in `dev/harness/build.mjs`). Data is read with TanStack Query through the Gateway; a Zustand store holds only view state: grouping, search, filters, what is expanded, the open modal and its draft. An empty Registration shows the Step explainer.

**Shared pieces reused or promoted.** The Query Builder's `SearchPicker` moves to `@/shared/components`. `MultiSelectPicker`, `UserPicker`, `BulkRun`, `useConfirm`, `ConnectionPicker`, the file picker and the file handle store are used as they are; the file handle key gains the Assembly case.

**Package file reading (phase 1)**, `src/shared/lib/nupkg/`, pure: the ZIP directory, inflation through `DecompressionStream("deflate-raw")`, and the id and version from the `.nuspec`. No dependency is added.

**Built-file reader (phase 2)**, `src/shared/lib/dotnet/`, pure, tested in node against small fixture assemblies built from sources kept under `dev/fixtures/dotnet/`: the PE headers, the metadata root and streams, the table stream, and from those the assembly identity (name, version, culture, public key token) and the list of concrete public classes that implement `Microsoft.Xrm.Sdk.IPlugin` or derive from `System.Activities.CodeActivity`, walking base types within the file. It is imported from `@/shared/lib/dotnet` and is not re-exported from the `@/shared/lib` barrel, so it stays out of `page.js` and `background.js`.

**Storage**: the grouping, the solution per Environment, and the launch item, versioned as the existing items are. The setting `pluginStepsRequireToggleConfirmation` stays.

## Verification

Unit tests carry the model and checks, the operations (with `createFakeHttp`), the Package file reader and the built-file reader. The harness gets a `harness-plugin-registration` page with stubs for every command and fetch route, seeded with two Packages (one managed), a classic Assembly, a workflow activity, steps across four Tables with Images, a few hundred messages, and message filters for those Tables.

`research.md` in this directory lists what the documentation could not settle. Each phase ends with a smoke-test checklist for the user to run against a real org, covering at least:

- Phase 1: the step create payload (whether `eventhandler_plugintype@odata.bind` is enough); the request property an Image on `Create` needs (`Id` is sent first; the documentation says `Target`); secure configuration create, replace, clear, and the unreadable case as a non-administrator; changing and deleting a managed step; the name Dataverse accepts for a new Package and whether its version must match the `.nuspec`; whether deleting a Package with steps cascades or is refused; which solution a Package's Assemblies and Plug-in Types land in; adding a step to a solution; the message filter queries on a large org; the remembered file after a rebuild and after a browser restart; a multi-megabyte Package over the Page connection.
- Phase 2: reading real plug-in assemblies, signed and unsigned; a Package with dependent assemblies; whether Dataverse creates Plug-in Types for a classic Assembly or the client must; the identity values a classic Assembly needs; the error when an update drops a Plug-in Type with steps.

Where the platform refuses, the Workspace shows the platform's own message; a guess is never shown as a fact.

## Out of scope

The Plug-in Profiler and replay debugging; virtual table data providers; webhooks and service endpoints; statistics; watching the build file; comparison across Environments; Registration as a file; restore of deleted items; changing settings on many steps at once; Deployment and Secondary entity on a step; editing a Plug-in Type's own properties (friendly name, description, workflow activity group); managed identity on a Package or Assembly; removing an Active layer from the Workspace.

Custom APIs (the API, its request parameters and response properties) are an optional later phase, to be decided after phase 2.

## Acceptance

Phase 1:

- The navigation drawer's Plug-ins Module has a Registration Area that opens the Workspace directly, and the Steps and Packages Areas are gone. An old link to either opens the Workspace.
- The list opens collapsed. Each grouping shows the same steps; under By Table the steps of one message are in Run Order with their execution order numbers. A step with Images expands to show them.
- Selecting a step opens the modal; changing its stage and saving writes one change and the row reflects it; Cancel writes nothing.
- "+ Step" on a Plug-in Type registers a step with that Plug-in Type filled in; the Message list holds every eligible message and filters as the user types; choosing a Table narrows the messages.
- An `Update` step saved with no filtering Columns shows the warning on its row and in its modal, and the "only steps with a warning" filter finds it.
- Adding a pre-image with two Columns, saving, and reopening shows the Image; no pre-image is offered on a `Create` step.
- The Enabled switch writes at once; "Disable 9 steps" on a Package runs as a Bulk Run with an outcome per step.
- Updating a Package from a dropped `.nupkg` and again from the remembered file both work, with the managed and Active layer warnings where they apply.
- Registering a new Package from a `.nupkg` shows its name and version before confirming and creates it in the chosen solution; a newly registered step is in that solution.
- Unregistering a Plug-in Type lists its steps and Images, deletes the steps first, and reports each outcome.
- Opening a step from Table Automation lands on its highlighted row with its parents expanded.

Phase 2:

- Choosing a new build of a Package shows the Plug-in Types it adds and removes before anything is uploaded; a removed Plug-in Type with a step blocks Update and offers to delete the step first.
- A classic Assembly can be registered from a `.dll`: its identity is read from the file, its Plug-in Types are listed for confirmation, and they appear in the list afterwards.
- Updating a classic Assembly with a build that adds a class adds its Plug-in Type.
