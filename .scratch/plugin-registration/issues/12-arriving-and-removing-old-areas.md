# Arriving from elsewhere, and removing the old Areas

Status: resolved
Type: task
Phase: 1
Blocked by: 06, 10, 11

See `../spec.md`, decisions 1, 2, 27.

Before starting, read the `## Comments` sections of issues 03, 06 and 10.

Arriving:

- A launch that carries a `stepId` opens the Workspace on By Assembly with that step's parents expanded and its row highlighted and scrolled into view. The modal does not open. A step that no longer exists shows a quiet message and the list as usual.
- Table Automation (`src/modules/investigate/areas/automation/AutomationArea.tsx`) opens a plug-in step this way, over the Connection it is using, in place of `focusStep` and `navigate("plugins.steps")`.
- The Trace Viewer's step card (`src/plugin-traces/PluginStepCard.tsx`) gets "Open in Plug-in Registration". Its own enable and disable control moves to the new `pluginRegistration` Gateway.
- "Open traces" in the step modal and in a Plug-in Type's "⋯" menu opens the Trace Viewer filtered to that step or Plug-in Type. Look at how the Trace Viewer takes its launch and filters today and extend its launch type by the least that works. Over an Environment connection, where the Trace Viewer cannot open (it needs the tab), the action is disabled with a tooltip that says why.

Removing:

- Delete the Steps and Packages Areas and everything only they used: `src/modules/plugins/areas/`, the two old Gateway hooks, `src/modules/plugins/lib/`, `src/modules/plugins/store.ts` and its `focusStep`, the `pluginSteps.*` and `pluginPackages.*` commands and page handlers, `src/shared/lib/dataverse/pluginSteps.ts` and `pluginPackages.ts`, `src/shared/types/pluginSteps.ts` and `pluginPackages.ts`, and their harness stubs. Anything still needed has already moved in issues 01, 02 and 10; if something has not, move it, do not keep the old file alive.
- `LEGACY_AREA_IDS` in `src/modules/registry.ts`: `plugins.steps`, `plugins.packages` and `pluginsteps.steps` resolve to `plugins.registration`. A remembered last Area of either old id therefore opens the Workspace.
- The Plug-ins Module now has two Areas, Registration and Traces. Update the navigation search tests (`navSearch.test.ts`) and the keywords so a search for "steps", "packages", "nupkg", "assembly", "register" or "image" finds Registration.
- The setting `pluginStepsRequireToggleConfirmation` stays; update its description to name the Workspace.
- Search the repo for remaining mentions of the old Areas in code, tests, docs and the harness README, and fix them.

Acceptance (in the harness):

- "Open" on a plug-in step in Table Automation opens the Workspace on that step's highlighted row.
- The Trace Viewer's step card opens the same row, and "Open traces" on a step opens the Trace Viewer filtered to it.
- The drawer's Plug-ins Module shows Registration and Traces only. Navigating to the stored id `plugins.steps` opens the Workspace.
- `git grep` finds no import of a deleted file.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

## Comments

Resolved 2026-12-20. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (218 files, 2333 tests) and `npm run build` pass. Checked in the harness on both Connections, in the popup, in the pinned window, and at 1100px and 720px.

### Links and launches

- `useAreaLauncher()` (`src/workspaces/useAreaLauncher.ts`) has two more functions beside `open`: `openRegisteredStep({ stepId, connection })` and `openTraces(filter)`. All three go through one path: host access for the Trace Viewer, then `useWorkspaceLauncher`, which hosts the Workspace in the pinned window and opens a tab from everywhere else. The pure builders `registeredStepLaunch` and `tracesLaunch` are in `areaLaunch.ts`.
- A step launch over an Environment carries the Environment's id, and also the tab when there is one, so the user can still change to the page Connection.
- Callers: `AutomationArea.tsx` (its own Connection), `PluginStepCard.tsx` (always the page), and `hooks/useOpenTraces.ts` in the Workspace.
- **The way back.** Before this issue the navigation store held one hosted Workspace, and the back arrow always went to the Area beneath it, so a link from the Trace Viewer to Plug-in Registration lost the Trace Viewer. The store now has `previousWorkspaces`: back goes to the Workspace that was open before, and then to the Area. Each Workspace is held once, so following the links in a circle does not pile up. `navigate` clears it. The arrow names where it goes ("Back to Trace Viewer"; the names are `WORKSPACE_LABELS` in `pages.ts`). The same rule applies to a Workspace chosen in the drawer while another is open. Going back mounts the Workspace again from its launch: it reveals its step again, and what was typed or selected there is gone.
- `WorkspaceOutlet` gives the Trace Viewer the key `launchedAt`, as Plug-in Registration has, so a new launch while it is open applies.

### Arriving

- The store takes `arrivingStepId`, and `useArrival(gateway, registration)` watches the Registration query. `arrivalOf` (`lib/arrival.ts`, pure) says `waiting`, `found` or `missing`. Either end calls `endArrival`, which clears the id, so a refetch or a reload cannot repeat it; `setConnection` clears it too. A step that a cached list does not hold is called missing only after the read that is in progress has ended.
- `found` sets By Assembly and calls `revealStep`. `missing` keeps the stored grouping and shows the toast "The list does not show the step. The step is not in this Environment, or the platform hides it."
- The store now has `grouping` (what is shown) and `rememberedGrouping` (what is written to storage). `setGrouping` and the reveal of a group set both; an arrival sets only the first.

### Traces

- `TraceQuery.pluginStepId` (`null` by default) becomes `pluginstepid eq <id>`. It is a field in the Filters panel beside Correlation id, counted on the button and removed by "Clear all".
- `TraceViewerLaunch.filter` is optional: `{ kind: "step", id, label }` or `{ kind: "pluginType", typeName }`. The label shows under the field while the id is the launch's. `launchTraceQuery` turns the launch into the first query.
- The viewer never stored its last query: it is component state. An ordinary opening writes a launch with no filter, so nothing sticks. A reload of the browser tab applies the launch's filter again.
- `typeName` is a "contains" filter. The full type name is passed, so `Contoso.Plugins.Sync` also shows `Contoso.Plugins.SyncOrders`.
- "Show correlation" clears the step filter (`correlationTraceQuery`, changed in review), because its purpose is every trace of the request. It keeps the other filters, as before.
- "Open traces" is in a Plug-in Type's "⋯" menu (workflow activities too) and in the step modal. In the modal's footer it did not fit: at 620px the text broke over two lines. Duplicate and "Open traces" are now in a "⋯" menu ("More actions for this step", `StepMenu.tsx`) after Delete. `ReasonMenuItem.tsx` is a menu item that can say why it is off.

### The step card

- It uses `pluginRegistration.getStep` and `setStepState`. The card shows the Assembly's name and version, which `getStep` did not give, so `RegistrationStepDetails` has `assembly: { name, version } | null`: one more `GET pluginassemblies(<id>)`, read beside the Images, and `null` when it fails. The step modal does not use it.
- The state of a step is read each time the card opens (it was cached for five minutes), because the user can now change it in the other Workspace and come back.
- For `null` the card says "This step is not in the Environment, or it is not a Plug-in Step."

### Deleted and moved

- Deleted: `src/modules/plugins/areas/`, `hooks/`, `lib/` and `store.ts`; `pluginSteps.ts` and `pluginPackages.ts` in `src/shared/lib/dataverse/`, `src/shared/types/` and `src/page/handlers/`; their seven commands, stale times and timeouts; their harness stubs and the single `GET pluginpackages(<id>)`; four test files (23 tests).
- Nothing had to move. The card's labels come from `STEP_STAGE_LABELS` and `modeLabel`. `environmentOrigin` is no longer exported, because only the old Area used it from outside.
- The store of remembered files and its keys are untouched.

### Stored Area ids

- `plugins.steps`, `plugins.packages` and `pluginsteps.steps` resolve to `plugins.registration`. The two stored readers are the last visited Area and the recent Areas, both in `useSessionBootstrap.ts`; the recent list is resolved and has each Area once. `goToArea` in `App.tsx` resolves an id as well. There are no favourites or shortcuts that hold an Area id.
- A remembered Area that is a Workspace does not open by itself. The shell shows the card "Registration fills a full page" with the button "Open Registration", as it does for `plugins.traces`. So an old id opens no tab at start and cannot loop.

### Harness

`?registrationStep=4002` on `harness-plugin-registration` (`4999` is a step that is not there); `?traceStep=4002` and `?traceType=<type name>` on `harness-traces`; `?lastArea=` and `?recentAreas=` on `harness`. A launch that opens a tab is logged and handed to the page it opens. The traces and Table Automation use the seeded steps, and Table Automation now works over the Environment connection. `dev/harness/README.md` has the paragraph.

### Documents that still describe the old Areas

- `README.md`, the "Do things" list: "plug-in step and package management".
- `store/LISTING.md`, line 43: "enable and disable steps grouped by assembly and plug-in type, and update a package from a freshly built nupkg".
- `docs/store-submission.md`, `CONTEXT.md`, `PRIVACY.md` and the ADRs do not mention them.

### Also changed

- The shared `FilterPanel` keeps within the window: its fields scroll, and the Apply button stays in view. With one more field the panel was taller than a 768px window. In a short window the step field can be below the fold of the panel.

### Not verified

- A real org: the `pluginstepid` filter, the `pluginassemblies` read, whether a trace's `typename` is always the full type name, and a hidden step as the target of a link.
- Real browser tabs and the permission prompt that can come before the Trace Viewer opens. In the harness a new tab replaces the current one.
- The toast and the tooltips were read from the DOM; the in-app browser stops their animations. The hooks `useArrival` and `useOpenTraces` have no unit test; their pure parts do.
- A screen reader, and light mode.
