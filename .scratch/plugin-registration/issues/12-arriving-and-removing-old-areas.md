# Arriving from elsewhere, and removing the old Areas

Status: ready-for-agent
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
