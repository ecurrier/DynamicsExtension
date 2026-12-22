# Register a classic Assembly, and keep its Plug-in Types in step

Status: ready-for-agent
Type: task
Phase: 2
Blocked by: 14, 15

See `../spec.md`, decision 30 (phase 2). ADR 0005. Columns and the open questions are in `../research.md`, section 2.

Before starting, read the `## Comments` sections of issues 10, 11, 14 and 15.

The documentation does not say whether Dataverse creates Plug-in Types for a classic Assembly by itself. This issue is written so that either answer works: after every create or update, read what Plug-in Types now exist, and create or delete only the difference.

- "Register Package" in the bar becomes a "Register" menu with "Package (.nupkg)" and "Assembly (.dll)".
- Register Assembly: a modal that asks for the file, reads it with the reader, and shows the identity (name, version, culture, public key token) and the Plug-in Types it will register, each ticked, with workflow activities marked and undecided classes listed as "not determined" and not offered. An unsigned assembly is refused before upload, with the reason: Dataverse requires a strong name for a classic Assembly. So is a file over 16 MB.
- Operation `registerAssembly`: a POST to `pluginassemblies` with `name`, `version`, `culture`, `publickeytoken`, `isolationmode` 2, `sourcetype` 0 and `content`, carrying the solution header. Then read the Assembly's Plug-in Types, and create each ticked one that does not exist: `typename`, `friendlyname` (a new GUID, as the desktop tool does), `name` equal to the type name, bound to the Assembly; for a workflow activity also `workflowactivitygroupname` as `<assembly name> (<version>)`.
- Updating a classic Assembly (issue 10's modal, now with the preview from issue 15): after the content is patched, read the Plug-in Types, create those the build added, and delete those it removed that have no steps. This replaces the phase 1 line that said Plug-in Types are not created.
- A build whose major or minor version differs from what is registered cannot update in place. Say so before upload and offer Register instead.
- Every part reports its own outcome, as a Bulk Run: the Assembly, then each Plug-in Type.
- Remember the file for the new Assembly, reload, expand and highlight it.

Acceptance (in the harness, with fixture files from issue 14):

- Registering the signed fixture shows its identity and classes, sends the Assembly then one POST per ticked Plug-in Type, and the Assembly appears with them.
- With the harness set to create Plug-in Types by itself on the Assembly POST, no Plug-in Type POST is sent and the result is the same.
- The unsigned fixture is refused with the reason.
- Updating with a build that adds a class adds its Plug-in Type; one that drops a class without steps removes it.
- A build with a changed minor version is refused for update and offered for Register.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 17: which side creates Plug-in Types; whether Dataverse checks the identity values against the file; the errors it returns.

## Comments
