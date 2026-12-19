# Workspace and the list: read the Registration

Status: ready-for-agent
Type: task
Phase: 1
Blocked by: 01, 02

See `../spec.md`, decisions 1, 5, 6, 7, 8, 9, 10, 11, 12 (search only), 13 and "Architecture > Workspace". ADR 0002, ADR 0003. The layout to match is variant G of the prototype on the `prototype/plugin-registration` branch, `src/plugin-registration-prototype/CalmTree.tsx` and `calm.tsx`; read it for the look, do not copy its code (it is throwaway, with fake data and no tests).

Before starting, read the `## Comments` sections of issues 01 and 02.

The first end-to-end slice: open the Workspace and read a Registration. Nothing is written yet; a step row is not clickable until issue 06.

- Register the Workspace the way the Query Builder is, touching the same files: `src/entrypoints/plugin-registration/{index.html,main.tsx}`, `src/plugin-registration/` (app, bootstrap hook, store, stylesheet, barrel), `WorkspaceId` and a `PluginRegistrationLaunch` type in `src/shared/types/workspaces.ts` (`tabId`, `environmentId`, `stepId`, `launchedAt`), `WORKSPACE_PAGES`, a launch storage item, `areaWorkspaceLaunch`, a lazy import in `WorkspaceOutlet`, and a line in `dev/harness/build.mjs` producing `harness-plugin-registration.html`.
- A new Area in the Plug-ins Module: id `plugins.registration`, label "Registration", `fit: "workspace"`, first in the Module. Leave the Steps and Packages Areas in place for now; issue 12 removes them.
- Header: the title "Plug-in Registration", the shared `ConnectionPicker`, a reload button, and "Open in a new tab" when hosted in the pinned window. Switching Connection reloads.
- Body: one centred column, at most about 920px wide, on the page background. A bar with the three grouping tabs, a search box, and "Expand all" / "Collapse all". Below it one card per top-level group.
- Group rows: chevron, name, a muted caption (kind, version and step count for a Package or Assembly; display name and step count for a Table; step count otherwise), a Managed badge where it applies. A workflow activity is captioned "Workflow activity".
- Step rows (decision 8): what triggers it under By Assembly, the Plug-in Type's short name under the other groupings with the execution order number in front, then stage and execution mode, a Managed badge, and an Enabled badge or state text for now (the switch arrives in issue 04). A disabled step is muted.
- Image rows (decision 9) under a step's own chevron.
- Everything starts collapsed (decision 10). Expansion is kept for the visit and across a change of grouping. Search opens what matches and hides groups with no match.
- The grouping is stored between visits. Search text and expansion are not.
- An Environment with nothing registered shows the shared Step explainer. Loading and error states follow the other Workspaces.
- Use container queries, not media queries. No comments in code; `@/` imports and barrels.

Acceptance (in the harness):

- Registration appears in the navigation drawer under Plug-ins and opens the Workspace in a tab; from `harness?mode=window&tabId=1&granted=1` it fills the window with a working back arrow.
- The list opens as three collapsed rows. Each grouping shows all fourteen steps once expanded. Under By Table, the steps of Update of account are in Run Order with their numbers.
- A step with an Image expands to show it; the Image with every Column says "all columns".
- Searching "credit" leaves only the matching steps, expanded.
- Switching to the Environment connection reloads the list.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

## Comments
