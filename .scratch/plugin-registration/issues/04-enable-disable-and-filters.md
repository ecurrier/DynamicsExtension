# Enable, disable, filters and warning marks

Status: resolved
Type: task
Phase: 1
Blocked by: 03

See `../spec.md`, decisions 12, 15 (the switch), 25, 26, 28.

Before starting, read the `## Comments` section of issue 03.

- Operation `setStepState({ ids, enabled })` in `pluginRegistrationOperations`, ported from `pluginSteps.ts` (`statecode`/`statuscode`, a few at a time, a failure per id).
- Every step row gets an Enabled switch that writes at once. It is disabled while its own write is in flight.
- A "⋯" menu on every group row with "Enable N steps" and "Disable N steps", counting the steps under that group as currently filtered. Choosing one runs a Bulk Run through the shared `BulkRun` components: preview, confirm, one outcome per step. "Unregister…" is added to this menu in issue 10.
- The existing setting `pluginStepsRequireToggleConfirmation` still applies, to a single switch and to a group, with the wording the Steps Area uses today, including how many of the steps are managed. A Bulk Run's own confirmation counts as that confirmation; do not ask twice.
- The platform's refusal (for example a Microsoft step that cannot be disabled) shows as that step's outcome with the platform's message.
- A Filter menu in the bar with three checkboxes (decision 12). The button shows how many are on. Filtering opens what matches, as search does.
- The warning mark on a step row, from `stepWarnings` (issue 01), with a tooltip that names the warning in one short sentence each.

Acceptance (in the harness):

- Switching a step off updates the row after the write and the harness logs one PATCH.
- "Disable 9 steps" on the Contoso Package shows the preview, runs, and reports nine outcomes; a stubbed failure on one step shows on that step alone.
- With the setting on, the single switch asks first; with it off, it does not.
- "Only steps with a warning" leaves the three seeded steps that have one. "Hide managed" removes the managed Package and its steps from every grouping.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

## Comments

Resolved 2026-12-19. Built by a worker, reviewed, and checked again in the harness by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (194 files, 1861 tests, 48 of them new) and `npm run build` pass. Checked in the harness on the Page connection, the Environment connection and the pinned window.

The operation, and what it touches:

- `setStepState({ ids, enabled }): Promise<StepStateResult>` in `pluginRegistrationOperations` (`src/shared/lib/dataverse/pluginRegistration.ts`). One `PATCH sdkmessageprocessingsteps(<id>)` with `statecode` and `statuscode` for each id, four at a time. A refusal does not reject: it comes back in `failed` as `{ id, message }` with the platform's message. A bad id rejects with `InvalidArgument` before any write.
- Types in `src/shared/types/pluginRegistration.ts`: `StepStateChange`, `StepStateFailure`, `StepStateResult`.
- Command `pluginRegistration.setStepState` (`kind: "mutation"`, 120 seconds in `COMMAND_TIMEOUTS` and in the Gateway's `timeouts`), the page handler, and the `operations` list of `pluginRegistrationGateway`.

The Workspace, `src/plugin-registration/`:

- `actions.ts`: `RegistrationActionsContext` and `useRegistrationActions()`, with `toggleStep(step)` and `setGroupStepState({ steps, enabled })`. The Workspace component in `PluginRegistration.tsx` provides it around `RegistrationBody`. Rows call actions through this context, so no callback is passed down the tree and the memoised rows stay memoised. Add the actions of later issues here (open a step, unregister a group).
- `hooks/useStepState.tsx`: the writes. `toggleStep` asks through `useConfirm` when the setting is on, marks the step as writing in the store, writes, then updates the cached Registration with `withStepState` and invalidates it. A refusal goes to `useBanner`; success shows a toast. `setGroupStepState` builds a Bulk Run with `stepStateRun` and puts it in the store. `execute` and `onFinished` are what the shared `BulkRunDialog` is given: one `setStepState` call for each item, a refusal thrown as that item's failure, and the cache updated once from the outcomes that succeeded.
- `store.ts`: `filters` and `setFilters`; `writingSteps` and `setStepWriting` (the ids with a single write in flight, read with a selector for each row); `stepStateRun`, `openStepStateRun`, `closeStepStateRun`. `closedInSearch` is now `closedWhileNarrowed`, and `setOpen` and `collapseAll` ask `isNarrowed(state)`, so a filter is treated as a search is. `setConnection` also closes an open Bulk Run.
- `PluginRegistration.tsx` renders the one `BulkRunDialog`, from the store. It is not inside the list, so it stays when the group that opened it is filtered away.
- `lib/view.ts`: `registrationView` takes `filters`. The flag `searching` is now `narrowed`, in the view and in `Expansion`. `isNarrowed({ search, filters })` is new.
- `lib/filters.ts`: the three filter keys and labels, `activeFilters`, `filtersFrom` (the menu's checked values back to `StepFilters`), the button text, and the sentence for an empty list.
- `lib/stepState.ts`: `groupSteps(group, steps)`, `stepStateCounts`, `stepStateItemText`, `canSetStepState`, `stepStateRun`, `stepStateConfirmation`, `withStepState`, `appliedStepIds`, and the texts of a single change.
- `lib/warnings.ts`: `STEP_WARNING_TEXTS`, `stepWarningTexts`, and `warningsByStep(registration)`, which is computed once in `RegistrationList` from the whole Registration. Steps with the same warnings share one list, so a row does not render again when another step changes. Issue 06 can use `stepWarningTexts` inside the modal.
- `StepItem.tsx`: the Enabled switch in the `actions` slot, and the warning mark before the Managed badge with a tooltip of one line for each warning. `stepLabel` takes the warnings and adds "Warning: ..." with the same sentences, because the tooltip cannot be reached with the keyboard. The state text in `aside` is gone.
- `RegistrationBar.tsx`: the Filter menu after the search box.

How the group menu is built, for "Unregister…" in issue 10:

- `GroupItem` puts `<GroupMenu group steps />` in the `actions` slot of its `TreeItemLayout` with `visible: true`. Every group row has it, at every level and in all three groupings.
- `GroupMenu.tsx` is a Fluent `Menu` whose trigger is a subtle icon button named "Actions for <group title>". The items are a separate component, `GroupMenuItems`, inside `MenuList`. Fluent mounts the popover only while the menu is open, so the steps beneath a group are counted on opening, not for every row.
- To add "Unregister…": add an action to `RegistrationActions`, then in `GroupMenuItems` add a `MenuDivider` and a `MenuItem` that calls it. `group.kind` says whether the row is a Package, an Assembly or a Plug-in Type; under By Table and By message the kinds are `table` and `message`, where the item should not be shown.
- `groupSteps(group, steps)` gives the steps beneath as the list shows them, already narrowed by the search and the filters.
- A click or a key press inside the menu, the button or the switch does not open or close the row. The menu was driven with real clicks and with Tab, Enter, the arrow keys and Escape.

Harness parameters, all on `harness-plugin-registration` and in `dev/harness/README.md`:

- `?registrationFailStep=4003`: the platform refuses to enable or disable that step. The value is the last four digits of a seeded step id; several are separated by commas. The stub and the `PATCH` route give the same message.
- `?registrationConfirm=off`: seeds the setting `pluginStepsRequireToggleConfirmation` as off.
- The stub logs `[harness] PATCH sdkmessageprocessingsteps(<id>) <body>` for each step. The fake `fetch` now answers `PATCH sdkmessageprocessingsteps(<id>)` and changes the seed, which the old Steps Area over the Environment connection gets too.
- `loadHarnessShim({ search })` in `src/test/harnessShim.ts` loads the shim with a query string. `pluginRegistration.harness.test.ts` uses it to check the stub against the route, with and without a refused step.

Decisions the issue did not dictate:

- **A step already in the target state is left out of the run.** The menu item still counts every step beneath ("Disable 9 steps"), and the preview says how many are left out. With the seed as it is, "Disable 9 steps" on the Contoso Package therefore plans eight changes and reports eight outcomes, because the `AuditWriter` synchronous step is already disabled. Enable that step first and the same item reports nine. This was decided in the brief for this issue and differs from the acceptance line as written.
- **An item is off** when no step beneath can change: no steps at all (it reads "Enable 0 steps"), or every step already in that state.
- **One confirmation.** A single switch asks through `useConfirm` only when the setting is on. A group always shows the Bulk Run preview, whatever the setting, and is never asked a second time.
- **The managed count and the effect are in the Bulk Run's warning line**, through the `warning` property of `BulkRunDialog`, with the Steps Area's wording. The single confirmation uses the same sentences ("Disable 1 step?", "1 of them is managed and may be reset by the next solution import.").
- **A Bulk Run item** is labelled `<Plug-in Type>: <message> of <Table>`, and its detail is the change, the stage, the execution mode and "Managed". The stage and mode tell apart two steps of one Plug-in Type on one message and Table.
- **One call for each step in a Bulk Run**, four at a time (the default of `runBulkPlan`). The operation still takes a list.
- **A filter prunes and opens exactly as a search does.** While any filter is on, a group with no step left is hidden, whether it is managed or not, and every group that remains is open. "Hide managed" hides a managed Package, Assembly or Plug-in Type through this rule, and it also hides an unmanaged Plug-in Type that has no steps.
- **Filters are not deferred** and are kept for the visit, across a change of grouping and of Connection.
- **The Filter button** reads "Filter" or "Filter (2)"; its accessible name says how many filters are on.
- **The warning texts** are the suggested ones with "filtering Columns" in capitals, to match the search box and `CONTEXT.md`.
- **The switch is the only state indicator** on a row; the row's `aria-label` still ends in "Enabled" or "Disabled", and the switch is named "Enabled, <Plug-in Type>: <trigger>".
- **A success toast** ("Step enabled", "Step disabled") was carried over from the Steps Area for a single switch. A Bulk Run shows its own result and no toast.

Seen and left alone:

- The shared `BulkRunDialog` shows "Apply changes" with an empty body while it animates out, because its caller clears the plan on close. The other callers do the same.
- The shared result table cuts a long label or message at its column width; the full text is in the cell's `title`.

Not verified:

- A real org on either Connection: the `PATCH` itself, the status code and message of a real refusal (for example a Microsoft step that cannot be disabled), and a managed step that is reset by an import. The harness message is invented.
- A Bulk Run stopped part way, and Retry. The shared pieces have their own tests; here only a full run and a run with one failure were driven.
- Two switches changed at almost the same moment. The cache update and the invalidation were read in code; they were not raced in the harness.
- A screen reader. Roles, names and states were read from the DOM, and the keyboard was driven in the harness.
- The old Steps Area after the shim change, beyond the shim loading in the harness test.
