# Enable, disable, filters and warning marks

Status: ready-for-agent
Type: task
Phase: 1
Blocked by: 03

See `../spec.md`, decisions 12, 15 (the switch), 25, 26, 28.

Before starting, read the `## Comments` section of issue 03.

- Operation `setStepState({ ids, enabled })` in `pluginRegistrationOperations`, ported from `pluginSteps.ts` (`statecode`/`statuscode`, a few at a time, a failure per id).
- Every step row gets an Enabled switch that writes at once. It is disabled while its own write is in flight.
- A "⋯" menu on every group row with "Enable N steps" and "Disable N steps", counting the steps under that group as currently filtered. Choosing one runs a Bulk Run through the shared `BulkRun` components: preview, confirm, one outcome per step. "Unregister…" is added to this menu in issue 10.
- The existing setting `pluginStepsRequireToggleConfirmation` still applies, to a single switch and to a group, with the wording the Steps Area uses today, including how many of the steps are managed. A Bulk Run's own confirmation counts as that confirmation; do not ask twice.
- The platform's refusal (for example a Microsoft step that cannot be disabled) shows as that step's outcome with the platform's message.
- A Filter menu in the bar with three checkboxes (decision 12). The button shows how many are on. Filtering opens what matches, as search does.
- The warning mark on a step row, from `stepWarnings` (issue 01), with a tooltip that names the warning in one short sentence each.

Acceptance (in the harness):

- Switching a step off updates the row after the write and the harness logs one PATCH.
- "Disable 9 steps" on the Contoso Package shows the preview, runs, and reports nine outcomes; a stubbed failure on one step shows on that step alone.
- With the setting on, the single switch asks first; with it off, it does not.
- "Only steps with a warning" leaves the three seeded steps that have one. "Hide managed" removes the managed Package and its steps from every grouping.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

## Comments
