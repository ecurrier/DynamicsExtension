# Phase 1: documentation and the smoke test

Status: resolved
Type: task
Phase: 1
Blocked by: 04, 07, 09, 11, 12

See `../spec.md`, "Verification" and "Acceptance > Phase 1". The open facts are listed at the end of `../research.md`.

Before starting, read the `## Comments` sections of every earlier issue: each ends with what it could not verify.

- Documentation: `README.md` (the feature list and any mention of the Steps and Packages Areas), `dev/harness/README.md` (the new harness page and its query parameters), `docs/store-submission.md` if it describes the old Areas, and `CONTEXT.md` only if a term changed while building. `PRIVACY.md` is not touched: nothing new is transmitted and no permission is added. Say so in your report after checking `wxt.config.ts`.
- Check the Workspace in the harness at the pinned-window width (720px) and at 1280px, in light and dark, with the keyboard alone: every action reachable, focus returned to the row after a modal closes, Escape closes a modal, and the list readable by a screen reader's tree or list semantics.
- Write `../smoke-test-phase-1.md` for the user to run against a real org, in the form of `.scratch/query-builder/smoke-test-phase-1.md`: numbered steps, each with what to do and what should happen, grouped so a failure points at one issue. It must cover every "Not verifiable here" line from issues 02 to 12, and at least:
  1. The Registration loads over the Page connection and over an Environment connection, and matches the desktop tool for one Package.
  2. Registering a step on `Update` of a custom Table with two filtering Columns; it runs when one of those Columns changes and not otherwise.
  3. An Image on `Create` in PostOperation, and on `Update` in PreOperation; the plug-in receives them.
  4. Secure configuration: create, replace, clear; and the unreadable case signed in as a user who is not a system administrator.
  5. Changing, disabling and deleting a managed step, and what the platform says.
  6. Bulk disable and enable of a Package's steps.
  7. Registering a new Package into a solution; where its Assemblies, Plug-in Types and a new step land; the name and version Dataverse accepted.
  8. Updating a Package from a dropped file, from the remembered file after a rebuild, and after a browser restart.
  9. A multi-megabyte Package over the Page connection.
  10. Unregistering a Plug-in Type of a classic Assembly, and a Package that has steps.
  11. The Message list on a large org, a Custom API message, and a message with no Table.
  12. Opening a step from Table Automation and from a trace.
- Set the spec's Status line to `ready-for-human` with a pointer to the smoke test, and list in your report anything that still fails in the harness.

Acceptance:

- The documentation names the Workspace and no longer describes the removed Areas.
- `../smoke-test-phase-1.md` exists and covers every unverified item.
- `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.

## Comments

Resolved 2026-12-20. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (219 files, 2337 tests, 3 of them added here) and `npm run build` pass.

### Documents

- `../smoke-test-phase-1.md` is new: 30 steps, 14 of them marked (quick), a self-contained sample, a clean-up, and a table that maps every unverified line to a step or to "Not covered" with the reason.
- The sample (a Package project and a classic project that share one source file) was compiled with the .NET SDK 9 in a scratch folder: 0 warnings, 0 errors, also with the 8 MB padding and with `AssemblyVersion` 1.0.0.1. `pac` is not installed here, so the `pac plugin init` route was not run. The real `.nupkg` was registered and updated in the harness page.
- `README.md`: the "Do things" list names the Workspace, and the project layout lists the folders that exist. `store/LISTING.md`: the Plug-ins line. The spec's `Status:` line.
- `PRIVACY.md` did change, against the text of this issue: its list of what is stored on the device did not hold the remembered file references, the solution for each Environment or the grouping. One line was added. The effective date was not changed. Nothing new is transmitted.
- No change was needed in `wxt.config.ts` and `package.json` (no difference from `main`, so no new host or permission), `docs/store-submission.md` (it does not name the old Areas, and the drawer still has fourteen Modules), `CONTEXT.md`, and `dev/harness/README.md` (a script compared its parameters with the shim: all are described, and none is left over).

### The last pass, found and fixed

- **Focus was lost after a confirmation and after a bulk enable or disable.** A Fluent dialog without a trigger does not give the focus back, and the switch was `disabled` while it was writing, which drops the focus too. `useReturnFocus` (`src/shared/hooks/`) is used by `DialogProvider` and `BulkRunDialog`, so every confirmation in the extension gets it. The switch is `aria-disabled` while it writes; `toggleStep` already ignored a second press.
- **Two switches could have the same name** (one Plug-in Type on one message and Table, synchronous and asynchronous). The name now ends in the stage and the execution mode.
- **The selected Columns in the picker** had no group name in its field appearance, and nothing said that a press removes one. Both are in the shared `MultiSelectPicker`.
- **Wording**: "this environment" is "this Environment" in the questions of the Workspace, and a Bulk Run of one item says "1 change applied." and not "All 1 change applied."

### Checked, with nothing to fix

Every line of "Acceptance > Phase 1" at 1280px or 720px; light and dark (the lowest text contrast is 4.93, the warning mark on the highlighted row 4.52); tabs, search, filter, the list, the menus and each modal with the keyboard; names, levels and expanded states from the DOM. A Bulk Run that was stopped and then retried, which issue 04 had not driven, works. The Privilege Editor, which issue 08 had not opened, renders with the changed picker.

### Left

- **Fixed after this issue: the browser's own scrollbars were white in dark mode**, in every page of the extension. `ThemeProvider` now sets `color-scheme` on the root element, because dialogs, menus and lists are drawn outside its own element.
- **Fixed in review: every `PATCH` in `pluginRegistrationOperations` now sends `If-Match: *`** (`patchExisting`), as Record Columns and the Data Transporter do. Without it Dataverse can treat a `PATCH` of a row that is gone as a create. Step 18 of the smoke test confirms it.
- If a filter hides a step as soon as its switch changes ("Only disabled steps"), its row goes and the focus goes with it.
- A shared dialog shows an empty body while it closes (seen in issue 04).
- `store/LISTING.md` does not mention the Query Builder at all.
- A real screen reader, a real Chrome window and a real org: steps 1 to 30.
