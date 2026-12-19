# Phase 1: documentation and the smoke test

Status: ready-for-agent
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
