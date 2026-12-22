# Phase 2: documentation and the smoke test

Status: ready-for-agent
Type: task
Phase: 2
Blocked by: 15, 16

See `../spec.md`, "Verification" and "Acceptance > Phase 2".

Before starting, read the `## Comments` sections of issues 14, 15 and 16.

- Documentation: `README.md` for the update preview and registering an Assembly; `dev/harness/README.md` for the fixtures and how to rebuild them; ADR 0005 only if building the reader changed what it says.
- Write `../smoke-test-phase-2.md` for the user to run against a real org, in the form of the phase 1 checklist. It must cover every "Not verifiable here" line from issues 14 to 16, and at least:
  1. The preview for a real Package after adding one plug-in class and after removing one that has a step; Dataverse's own answer when the step is left in place, and after "Delete the steps and update".
  2. A real plug-in assembly that derives from the generated `PluginBase`, one with ILMerged dependencies, and a Package with a dependent assembly holding the base class.
  3. Registering a signed classic Assembly: whether its Plug-in Types appear without the client creating them; the identity values accepted; a wrong public key token, if the platform checks it.
  4. Updating that Assembly with an added class, a removed class, and a changed minor version.
  5. A workflow activity: it appears in the classic workflow designer under its group.
  6. A large Package: how long the reading takes in the browser.
- If the smoke test shows Dataverse creates Plug-in Types by itself, note in ADR 0005's Consequences that the client-side creation is unused, and leave the code path, which then does nothing.
- Set the spec's Status line to `ready-for-human` with a pointer to both smoke tests.

Acceptance:

- `../smoke-test-phase-2.md` exists and covers every unverified item.
- `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.

## Comments
