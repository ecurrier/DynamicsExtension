# Register a step, and Duplicate

Status: ready-for-agent
Type: task
Phase: 1
Blocked by: 06, 07, 08

See `../spec.md`, decisions 14, 15, 17, 20, 23, 24 and "Saving a step is a sequence, not a transaction". The create payload is in `../research.md`, section 3.

Before starting, read the `## Comments` sections of issues 06, 07 and 08.

- A "+ Step" button on each Plug-in Type row (not on a workflow activity) and on each leaf group under By Table and By message. It opens the step modal titled "Register step", filled in from where it was pressed: the Plug-in Type, or the Table and message.
- Defaults for a new step: PreOperation, Synchronous, execution order 1, enabled, Calling User, no Images. With `Update` chosen and no filtering Columns the warning shows at once, as in issue 06.
- The primary button reads "Register step" and is enabled once Plug-in Type and Message are set. A message that needs a Table (every filter of it has one) also needs the Primary table.
- Operation `createStep`: binds `sdkmessageid`, `sdkmessagefilterid` (when there is a Table) and the Plug-in Type. Send `eventhandler_plugintype@odata.bind` and `plugintypeid@odata.bind` both; the documentation does not say whether the first alone is enough, and the smoke test settles it. The secure configuration is created first when one was typed. Images are created after the step. The create carries the solution header from issue 08.
- A step being registered is not in the list until the create succeeds. If the step is created and an Image then fails, the modal becomes the edit modal for the new step, says what was saved, and shows the platform's message.
- Duplicate, in the step modal's footer (decision 23): opens "Register step" filled in from the step with its Images, a derived name, and nothing written. A typed name on the source is not copied.
- After registering, the new step's parents are expanded and its row is highlighted and scrolled into view.

Acceptance (in the harness):

- "+ Step" on a Plug-in Type opens the modal with that Plug-in Type; picking `Update` and `account` and registering sends one POST with the solution header and the row appears under that Plug-in Type, highlighted.
- "+ Step" on "Update" under "account" (By Table) opens with both filled in and only the Plug-in Type to choose.
- Registering with a PreImage sends the step then the Image.
- Duplicate on a step with an Image opens "Register step" with the Image present; Cancel writes nothing and the list is unchanged.
- A stubbed failure on the Image after the step succeeded leaves the edit modal open on the new step.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 13: the create payload, and a step on a message with no Table.

## Comments
