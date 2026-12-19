# Workspace and the list: read the Registration

Status: resolved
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

Resolved 2026-12-19. Built by a worker, reviewed, and checked again in the harness by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (191 files, 1813 tests, 51 of them new) and `npm run build` pass. Checked in the harness on both Connections and in the pinned window.

Layout, `src/plugin-registration/`:

- `PluginRegistration.tsx`: `PluginRegistrationApp` (standalone, takes the bootstrap status), `PluginRegistration` (reads the stored grouping, then mounts), a session component that creates the store and writes the grouping back, and the Workspace itself (header, `FailureBanner`, one scrolling `main` with the 920px column). The Registration query and the Connection switch live here.
- `PluginRegistrationHeader.tsx`: title, `ConnectionPicker`, reload. The solution picker of issue 08 goes between the picker and the spacer.
- `RegistrationBody.tsx`: the states. Page connection goes through `PageRequirementGate`; then error, loading, the Step explainer for an empty Registration, or the list.
- `RegistrationList.tsx`: builds the view, owns the Fluent `Tree` and its `onOpenChange`, renders `RegistrationBar.tsx` (tabs, search, the Expand all / Collapse all button).
- `GroupItem.tsx`, `StepItem.tsx`, `ImageItem.tsx`: one `TreeItem` each. `rowStyles.ts` holds the styles they share and the one container query, `NARROW_LIST`.
- `store.ts`: `createPluginRegistrationStore({ connection, grouping })`, read with `usePluginRegistration(selector)`. State: `connection`, `grouping`, `search`, `expanded`, `closedInSearch`. Add filters, the open modal and its draft here.
- `lib/view.ts`: `registrationView({ registration, grouping, search })` filters, groups and prunes; `expandableKeys`, `openKeys`, `anyGroupOpen`, `stepKey`, `imageKey`. `lib/captions.ts`: every piece of row text and the `aria-label` of each row. `lib/grouping.ts`: the tab labels and `toGrouping`.
- `hooks/useRegistration.ts` (the query; reload is its `refetch`) and `hooks/useTableNames.ts`.

Fluent `Tree`, not hand-written markup. It gives the roving tab stop, arrow keys, Home, End, type-ahead, `aria-level`, `aria-expanded` and position in set for nothing, and its `onOpenChange` says how the change was asked for, which is what lets a step row keep its click for the modal. Every row has an `aria-label` built in `lib/captions.ts`, because a row's visible text is separated by dots and a bare order number. The tree sits in a `tabpanel` that the three grouping tabs control. A nested `Tree` under a closed row is not rendered, so a collapsed list is cheap whatever the size of the Registration.

Tree item values: a group's `key` from `groupRegistration`, `step:<id>` and `image:<id>`. `expanded` holds group keys and step keys together, which is why it survives a change of grouping.

Where the next pieces plug in:

- **A step row's click (issue 06).** Give the step's `TreeItem` an `onClick`. Fluent calls it for a click on the row and for Enter, and not for the chevron or for anything in the `actions` slot. `RegistrationList`'s `onOpenChange` already ignores `Click` and `Enter` on a step, so only the chevron and the left and right arrows open its Images. Remove `styles.inert` (the default cursor) from `StepItem` and `ImageItem` then. An Image row takes the same `onClick`.
- **The switch (issue 04).** The step's state text is the only thing in the `aside` slot. Replace it with `actions={{ visible: true, children: <Switch /> }}`. Use `actions`, not `aside`: Fluent ignores clicks inside `actions` for toggling and navigation, and handles arrow keys there. Fluent drops `aside` while `actions` is visible, which is why the stage caption and the Managed badge are in the main slot and not in `aside`.
- **A group's "⋯" menu and its buttons (issues 04, 09, 10).** The same `actions={{ visible: true }}` on `GroupItem`'s `TreeItemLayout`. `groupStepIds(group)` from the model gives the steps beneath, already narrowed by the search, because the view groups the narrowed Registration.
- **Filters (issue 04).** `registrationView` takes `search` only. Add the filters there, beside `stepMatches`, and set `searching` (rename it) when a filter is on: that one flag hides empty groups and opens what matches.
- **The warning mark (issue 04).** In `StepItem`'s main slot, before the Managed badge. Pass the whole Registration to `stepWarnings`, not the narrowed one.
- **A modal.** Render it from the Workspace component in `PluginRegistration.tsx`, with its state in the store. `setConnection` is where "switching Connection closes any open modal" belongs; it already clears what is expanded.
- **Arriving at a step (issue 12).** The launch carries `stepId` and nothing reads it yet. Seed `expanded` in `createPluginRegistrationStore` with the keys of the step's parents.

Harness: `harness-plugin-registration`, seeded as tab 1 on the page Connection. `?registrationConnection=environment` opens on Contoso Dev. `?registration=empty` empties the seeded Registration (for the old Areas too) and shows the Step explainer. The grouping survives a reload of the same tab (`sessionStorage` key `harness:local:registrationGrouping`), so a tab left on By Table opens there. `dev/harness/README.md` has the paragraph.

Decisions the issue did not dictate:

- **"Open in a new tab" is the shell's button**, as the Query Builder found in its issue 04: `AppShell` shows it beside the back arrow for every hosted Workspace. The Workspace header has no second one.
- **Table display names** are read with the existing `query.listTables` (one `EntityDefinitions` request) through a small Gateway definition in `useTableNames.ts`, so nothing is imported from `@/query-builder`. The read is best effort: until it answers, or when it fails, a Table's caption is the step count alone. The harness fixture knows account and contact only, so opportunity and salesorder show that fallback; issue 05 adds Table fixtures and can fill them in.
- **One button, not two**: "Expand all" while nothing shown is open, "Collapse all" otherwise, as in the prototype. Expand all opens every group and every step that has Images. Collapse all clears everything, in every grouping.
- **A search opens groups, not Images.** A step's Images stay as the user left them. A group can still be closed during a search; that is kept apart (`closedInSearch`) and forgotten when the search text changes, so it never touches what the user expanded.
- **Another Connection starts collapsed** and keeps the search text and the grouping.
- **Captions.** A Plug-in Type shows its short name with the full name as a tooltip, and is marked Managed when it is (decision 28). A step with no Table reads "Update of any Table" and its group is titled "No Table". An Image of type Both reads "PreImage and PostImage". A stage or mode outside the known values reads "Stage 50" or "Execution mode 7".
- **A group with nothing beneath it has no chevron**: a Plug-in Type with no steps, a workflow activity, a Package with no Assembly.
- **The stage caption hides under a 560px column**, by container query. The pinned window (720px) shows it.
- **The search text is deferred** (`useDeferredValue`) before the list is rebuilt, for large Registrations.
- **The Area has no `requires`**, like the Query Builder's, because the Workspace also works over an Environment connection.
- The breadcrumb still shows the Area that was open before when hosted, as it does for the Query Builder. Not changed here.

Not verified:

- A real org on either Connection, and the size of a real Registration. "Expand all", or a one-letter search, on a few thousand Microsoft steps renders that many tree items; the search is deferred, nothing is virtualised. If it is slow, cap what "Expand all" opens or virtualise.
- `EntityDefinitions` for the display names on a large org (the Query Builder already makes the same request).
- The popup opening the Workspace in a real browser tab: in the harness the launch item and the URL passed to `tabs.create` were checked, not a second tab.
- The page that cannot be used (bridge unavailable) and the removed Environment: the harness cannot produce either. The loading spinner was seen only in passing.
- A screen reader. The tree's roles, labels, levels and expanded states were read from the accessibility tree, and the arrow keys were driven in the harness.
