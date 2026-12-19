# Update a Package or Assembly, and Unregister

Status: ready-for-agent
Type: task
Phase: 1
Blocked by: 04

See `../spec.md`, decisions 26, 28, 29, 30, 31. Facts in `../research.md`, sections 1, 2 and 9.

Before starting, read the `## Comments` section of issue 04. The behaviour to carry over is `src/modules/plugins/areas/packages/` (`UpdatePackageDialog.tsx`, `PackageLayers.tsx`, `PackageRow.tsx`) and `src/modules/plugins/lib/packages.ts`; move what is reused into `src/plugin-registration/` rather than importing from the old Area, which issue 12 deletes.

Update:

- An "Update" button on each Package row and each classic Assembly row, managed ones included (decision 28: allowed, after the warning). A Package's own Assemblies are updated through the Package and get no button.
- It opens a modal that does what the Packages Area's dialog does today: drop the file or choose it; "Update again from <file>" when a file is remembered; the file's name, size and build time; the warning for a managed target and for an existing Active layer; the note when the file name does not look like the target; the encoding and uploading phases; the platform's message when the update is rejected.
- A classic Assembly takes a `.dll` and is updated by a PATCH of `content` on `pluginassemblies`. Nothing else is sent. Plug-in Types are not created or removed in this phase (decision 30); say so in one line in the modal when the target is a classic Assembly.
- The remembered file is stored per Environment and per Package or Assembly, in the existing file handle store with the key extended to cover an Assembly.
- "New build" on the group row, with the Update button made primary, when a remembered file's last-modified time is later than the target's `modifiedon` and the browser still holds permission to read the file without asking. Check without prompting (`queryPermission` only, with a timeout); never request permission outside a click. When permission is not held, show the plain button.
- After a successful update, reload the Registration, since Plug-in Types may have changed.

Unregister:

- "Unregister…" in the "⋯" menu of an unmanaged Package, classic Assembly or Plug-in Type.
- A modal that says what goes with it: how many Plug-in Types, steps and Images (decision 29). No type-the-name confirmation.
- It runs as a Bulk Run: every step under the target first, then, for a Plug-in Type of a classic Assembly, the Plug-in Type; for a classic Assembly, the Assembly; for a Package, the Package. A Plug-in Type inside a Package cannot be unregistered by itself, because the Package owns it; offer "delete its steps" there instead and say why.
- If a step cannot be deleted, the parent is not attempted and the result says so.
- Secure configuration rows of deleted steps are deleted after their step.

Acceptance (in the harness):

- Dropping a `.nupkg` on the Update modal of the Contoso Package and confirming sends the PATCH; opening it again offers "Update again".
- The managed Package has an Update button, and its modal shows the Active layer warning before anything is uploaded. It has no "Unregister…".
- A classic Assembly accepts a `.dll` and refuses a `.nupkg` with a clear message.
- Unregistering a classic Assembly's Plug-in Type with two steps lists them, deletes the steps then the Plug-in Type, and reports three outcomes.
- Unregistering a Package runs steps first and then the Package; a stubbed failure on one step stops before the Package and says so.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 13: the remembered file after a rebuild and after a browser restart; the multi-megabyte upload over the Page connection; whether deleting a Package with steps cascades or is refused; the classic Assembly PATCH.

## Comments
