# The step modal: open, change, save, delete

Status: ready-for-agent
Type: task
Phase: 1
Blocked by: 03, 05

See `../spec.md`, decisions 14 to 22, 25 (the explanation in the modal), 28, and "Saving a step is a sequence, not a transaction". The modal to match is `StepForm` and `StepDialog` in the prototype's `calm.tsx` on the `prototype/plugin-registration` branch; read it for the look, do not copy its code.

Before starting, read the `## Comments` sections of issues 03 and 05.

Editing an existing step. Images are issue 07; registering a new step is issue 09. Leave a clearly bounded place in the form for Images.

- Selecting a step row opens a modal titled with what triggers the step and, beneath, its Plug-in Type. It loads the step in full through `getStep`.
- Fields and order as decision 14. Every picker is the shared `SearchPicker` in its form-field appearance. Filtering columns use the shared `MultiSelectPicker`. Run in user's context uses the shared `UserPicker`, with "Calling User" as the empty choice.
- Message and Primary table narrow each other (decision 17) through the reads from issue 05. Changing the Primary table clears filtering Columns that the new Table does not have.
- Asynchronous is offered only for PostOperation, and choosing it moves the stage there (decision 18).
- More options is collapsed, says how many of its fields are set, and opens by itself when one has a problem. The two configuration fields resize vertically.
- The step name (decision 20): the field shows the derived name as its placeholder while the stored name is derived, and the name is recomputed on save. Once typed, it is sent as typed.
- Secure configuration (decision 21): readable, it is shown and edited; set and not readable, the field says so and offers Replace and Clear; clearing removes the link and deletes the row.
- Warnings (decision 25) are explained at the top of the modal, live as the fields change.
- A managed step shows the Active layer warning before the first save (decision 28), and an existing Active layer is called out, using `getLayers`.
- Save is disabled until something changes. Operations `updateStep`, `deleteStep`, and the secure configuration create, update and delete. Save runs them in the order the spec gives. If one fails, the modal stays open, says what was saved, shows the platform's message, and reloads the step.
- Delete asks first, through `useConfirm`, and says how many Images go with the step.
- Cancel, Escape and the close button discard without asking.
- After a save or delete, the list reflects it without a full reload flash: update the cached Registration, then revalidate.

Acceptance (in the harness):

- Opening "Update of account", changing the stage to PostOperation and saving sends one PATCH with only the changed columns, and the row moves under By Table.
- Choosing Asynchronous on a PreOperation step moves it to PostOperation.
- Choosing the Table "contact" narrows the Message list; choosing a message first narrows the Tables.
- Removing every filtering Column from an `Update` step shows the warning in the modal before saving.
- Typing a step name, saving, and changing the message later keeps the typed name; a step with a derived name gets a new derived name.
- A stubbed failure on save keeps the modal open with the platform's message.
- Delete asks, then removes the row.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 13: the PATCH shapes, the secure configuration cases, and what the platform allows on a managed step.

## Comments
