# Update a Package or Assembly, and Unregister

Status: resolved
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

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (211 files, 2257 tests, 55 of them new) and `npm run build` pass. Checked in the harness on the Page connection, on the Environment connection, and at 720px.

### Operations

In `pluginRegistrationOperations`; commands `pluginRegistration.<name>`, all mutations, with page handlers and the Gateway's `operations` list updated.

- `updatePackage({ id, content })`, `updateAssembly({ id, content })`: one `PATCH` with `content` alone, 180 seconds. Empty content and a bad id are refused before the request.
- `deletePackage({ id })`, `deleteAssembly({ id })` (120 seconds), `deletePluginType({ id })` (default): one `DELETE`.
- `deleteStep({ id })` now answers `StepDeletion`, `{ secureConfigurationFailure: string | null }`: the platform's message when the step is gone and its secure configuration row could not be deleted. A row that is gone already (404) is not a failure. The step modal ignores the answer, as before.

### The Update modal

- `UpdateDialog.tsx`: the dialog and its body, over the store's `updateModal` (`{ visit, target, busy, failure }`, `busy` is `encoding`, `uploading` or `reading`). Store actions: `openUpdateModal`, `closeUpdateModal`, `patchUpdateModal`. `setConnection` closes it.
- `hooks/useUpdate.ts`: `openUpdate(target)` (in `RegistrationActions`), `runUpdate(picked)`, `returnFromUpdate`. The order is encode, upload, remember the handle, read the Registration again, toast, close. The list's expansion is not touched.
- `lib/update.ts`: `UpdateTarget` (a Package or classic Assembly in one shape), `updateTargetOf(group)`, `refreshedTarget`, the notices, `fileNameNote`, `fileFacts`, `describeUpdate`, the phase texts, the two failures ("The file could not be read", "The update was rejected").
- **The file part, for "Register Package" (issue 11)**: `useBuiltFile(kind, onPicked?)` holds the picked file and the problem, and gives `choose`, `drop` and `reuse(handle)`. `BuiltFileZone` draws it: the drop zone, the file's name, size and build time, "Update again from" when `remembered` is given, and the refused file type. Use both with `kind: "package"` and no `remembered`; put a "Choose file" button that calls `choose` in the footer's start actions. `setFileHandle(handleKeyOf(origin, { kind, id }), picked.handle)` then `refreshRememberedFile(queryClient, key)` remembers the file. `useRegistrationOrigin(gateway)` gives the origin.
- To offer Update for a name that is registered already, call `openUpdate` with a target (`refreshedTarget(registration, { kind: "package", id })` makes one). The picked file is local to the body, so carrying it over needs an initial value on `useBuiltFile`.
- **The preview (issue 15)** goes in `UpdateDialogBody`, in the scroller after `BuiltFileZone`; `picked.file` has the bytes and `target` the registered side. The line `ASSEMBLY_UPDATE_NOTE` goes when issue 16 registers the Plug-in Types of a build.
- Focus: "Update again from" or "Choose file" when the dialog has opened, then Update once a file is chosen, so a remembered build takes Enter three times. Update stays focusable while it runs, so Escape works after a rejection. Closing returns to the row's button.

### The remembered file and "New build"

- `fileHandleKey(origin, id, owner = "package")`: a Package keeps `<origin>:<id>`, an Assembly has `<origin>:assembly:<id>`.
- `readFileWithoutAsking(handle, timeoutMs = 2000)` in `filePicker.ts`: `queryPermission` only, then `getFile`, each with the timeout; `null` for anything but a readable file. `isNewBuild({ builtAt, modifiedOn })` in `src/shared/lib/pluginRegistration/builtFile.ts`, beside the file type rule and the name matches.
- `useNewBuild(target)` is called by `UpdateAction` in the row. The last-modified time is cached for the visit; `useNewBuildRefresh()` asks again when the window gets the focus. The comparison is made when the row renders, so a new modified time takes the badge away.

### Unregister

- `unregisterPlan(registration, target): UnregisterPlan | null`, pure: `{ target, ownerPackage, pluginTypes, steps, images, items }`. An item is `{ kind: "step", step, secureConfiguration }` or `{ kind: "parent", parent }`, the steps first in the order of the list, the parent last. With an `ownerPackage` (a Plug-in Type in a Package) there is no parent item. It reads the whole Registration, never the narrowed list.
- `unregisterExecutor(plan, { deleteStep, deleteParent })` runs one item. It holds the steps that are left, so the parent is skipped with the reason while any is left, and a retry that deletes the last one lets the parent go. Issue 15 can use it for "Delete the steps and update", with the upload as the last item.
- `withoutUnregistered(registration, { stepIds, parent })` updates the cached list, with what the platform cascades.
- `hooks/useUnregister.ts`, `lib/unregister.ts` (`unregisterMenuItem`, `unregisterRun`, `unregisteredBy`), the store's `unregisterRun`, and a second `BulkRunDialog` in `PluginRegistration.tsx` with `concurrency={1}`.
- `GROUP_ROW_ATTRIBUTE` and `focusGroupRow(groupKey)` in `lib/rowFocus.ts`: focus returns to the group's row, or to the tree when the row is gone.

Changes to the shared Bulk Run, all optional for other callers: `execute` may answer a `BulkRunNote` (`{ kind: "succeeded" | "skipped", message }`), `summary` replaces the count line of the preview, `confirmLabel`, and `onClosed`. Two changes reach every caller: a run that ends after its window was closed no longer shows its result in the next one, and the focus goes to Stop and then to Close, where it used to fall out of the dialog.

### Harness

`?registrationFailUpdate=4300` refuses an update (`4300`, `4301`, `4101`). `?registrationFailDelete` takes the id of a step, and now of a Package, Assembly or Plug-in Type. `?registrationFailCreate=cleanup` also refuses to delete the secure configuration row of a deleted step. Every `DELETE` is logged by the stub and the route alike. `dev/harness/README.md` has the paragraph, with a way to see the remembered file and the badge (a handle from the browser's private file system).

### Decisions the issue did not dictate

- **The secure configuration id is read by `deleteStep`**, just before the step is deleted, and not in a separate preparation. That read was there already, and it cannot be out of date.
- **One managed notice at a time**, as in the step modal: the Active layer notice takes the place of the managed one. The old dialog shows both.
- **The steps are deleted one after another**, and the run goes on after a step that fails; only the parent is held back.
- **An Assembly inside a Package has no Unregister item**, and "Delete 0 steps…" is off.
- **A count of zero is left out** of the sentence ("together with 2 Plug-in Types and 2 steps").
- **The modal waits for the Registration to be read again** before it closes, so the toast can say what changed.
- **Dropping a file on a row** is not carried over from the Packages Area; the file is dropped in the modal.

- **Added in review:** the Bulk Run tables use the width of the dialog, and a step's line says what goes with it before its stage and mode, so the clipped part is the less important one.

### Not verified

- A real org: both uploads, a multi-megabyte file over the Page connection, the three deletes, whether a Package or an Assembly cascades or is refused, whether the platform removes the secure configuration row with the step, and whether an Assembly's version follows its content.
- A real file handle: the permission question behind "Update again from", the browser's file picker, and the badge after a rebuild and after a browser restart. The paths were driven with a handle from the private file system, which always has permission; `prompt`, `denied` and a query that never settles are unit tests with fake handles.
- A managed classic Assembly (the seed has none), and a Package with more than one Assembly (unit tests only).
- A screen reader, and the animations in a real Chrome window.
