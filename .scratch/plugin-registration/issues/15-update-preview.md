# The update preview

Status: ready-for-agent
Type: task
Phase: 2
Blocked by: 14

See `../spec.md`, decision 34. ADR 0005.

Before starting, read the `## Comments` sections of issues 10 and 14.

- A pure function beside the model (`src/shared/lib/pluginRegistration/`): given the Plug-in Types registered under a Package or Assembly, with their steps, and the classes the reader found in a new build, return the Plug-in Types added, removed and unchanged, the removed ones that still have steps (with those steps), and the classes that could not be decided. Matching is by full type name, exact case.
- The Update modal (issue 10), once a file is chosen or remembered and read, shows under "What changes":
  - each added Plug-in Type;
  - each removed Plug-in Type;
  - a count of unchanged ones;
  - each undecided class as "not determined", with the base class that could not be followed. An undecided class never counts as added or removed.
- A removed Plug-in Type that still has steps blocks the plain Update, because Dataverse rejects it. The modal names the steps and offers "Delete the steps and update": a Bulk Run that deletes those steps and then uploads. If a step cannot be deleted the upload is not attempted.
- The reading happens in the Workspace, off the main interaction path: show a short "Reading the file" state, and never block choosing another file. A file the reader cannot read does not block the update: the modal says the preview is not available, gives the reader's reason, and Update still works as in phase 1.
- The version read from the file is shown beside the registered version.
- The "New build" mark on the row (issue 10) is unchanged.

Acceptance:

- Unit tests cover added, removed, unchanged, removed-with-steps, undecided, and a build identical to what is registered.
- In the harness, with fixture files from issue 14: choosing a build that adds one class and drops one with a step shows both, blocks Update, and "Delete the steps and update" deletes the step and then uploads; choosing an identical build says nothing changes; choosing a file that is not an assembly says the preview is not available and still allows Update.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 17: that Dataverse does reject an update that drops a Plug-in Type with steps, and accepts it once they are gone.

## Comments
