# The step modal: open, change, save, delete

Status: resolved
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

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (200 files, 2026 tests, 110 of them new) and `npm run build` pass. Checked in the harness on the Page connection, the Environment connection and the pinned window at 720px.

### Component layout

`src/plugin-registration/`:

- `StepDialog.tsx`: the Fluent `Dialog` for an existing step, 620px wide. `StepDialog` reads `stepModal` from the store, keeps the last one while the dialog animates out, and gives the body a `key` of the visit so every opening starts with fresh local state. `StepDialogBody` computes the binding, the problems and the save plan, and renders the title, the notices, `StepForm` and the footer (Delete on the left, Cancel and Save on the right). The failure notice and the "not in the Environment" notice are pinned above the scrolling part, so they are in view wherever the form is scrolled; the managed notice and the form scroll together.
- `StepForm.tsx`: the form over a draft. Props: `draft`, `onChange(change)`, `connection`, `registration`, `stepId` (`null` when no step exists yet; only the duplicate warning uses it), `problems`, `secureConfiguration` (what was read: `loading`, `failed`, or one of the three states of issue 02), `hasSecureConfiguration` (what the list knows, used for the count until the read answers), `moreOptionsProblem`, `disabled`, and `images` (a slot). It knows nothing about which step is edited, about `getStep`, or about saving. It reads the picker options itself through `useStepFormSources`.
- `SecureConfigurationField.tsx`, `RunAsUserField.tsx`: the two fields with states of their own. `StepImages.tsx`: the read-only placeholder for issue 07.
- `rowKeys.ts`: `onRowEnter`, used by `StepItem` and `ImageItem` (see "Enter on a row" below).
- `lib/stepForm.ts`: option builders for every picker, the "(none)" and "Calling User" mappings, the More options count, the live warning texts. `lib/stepModal.ts`: the `StepModal` state, the cache updates `withStep` and `withoutStep`, every sentence the modal shows. `lib/rowFocus.ts`: `STEP_ROW_ATTRIBUTE` and `focusStepRow`.
- `hooks/useStepModal.tsx`: `openStep(stepId)`, `saveStep(writes)`, `deleteStep()`, `returnFocus(stepId)`. `hooks/useStepFormSources.ts`: `useStepFormSources(connection, draft)` (options) and `useStepBinding(connection, original, draft)`. `hooks/useStepLayers.ts`, `hooks/useRegistrationUsers.ts` (a Gateway over `security.searchSystemUsers`, so nothing is imported from the Security Module).

Pure logic, in `src/shared/lib/pluginRegistration/`: `stepDraft.ts` (the draft, its transitions, the diff, the binding, the problems, the rebase) and `stepSave.ts` (the plan, the runner, the summary sentence). Types are in `src/shared/types/pluginRegistration.ts`: `StepDraft`, `StepDraftChange`, `SecureConfigurationDraft`, `StepChanges`, `StepUpdate`, `SecureConfigurationCreate`, `SecureConfigurationUpdate`, `SecureConfigurationRemoval`, `StepSaveWrite`, `StepSaveOutcome`.

### Where the draft lives

In the Workspace's Zustand store, as `stepModal: StepModal | null` (`{ visit, stepId, original, secureConfiguration, draft, busy, failure, wrote, missing }`). It was put there, and not in a store of its own, because the spec names the open modal and its draft as view state of that store, and because `setConnection` then closes the modal in the one place that already clears the rest. Actions: `openStepModal(step)` (returns the visit number), `closeStepModal(visit?)`, `changeStepDraft(visit, change)`, `patchStepModal(visit, patch)`, `loadStepDetails(visit, details)`. Every action but the first is a no-op for a visit that is over, so an answer that arrives late cannot touch another step's modal.

`original` is what the draft is compared with. It starts as the step from the cached Registration, so the modal opens at once. `getStep` then answers and `loadStepDetails` replaces `original` and rebases the draft (`rebaseStepDraft`): a field the user has not changed follows the step as read, a field the user changed is kept. The same rebase runs after a failed save, which is how the modal "shows what is now true" without losing what is still unsaved.

The draft holds the message by name and id (`messageId` is `null` until the user picks one) and the Table by logical name. `name` is the typed name and is empty while the stored name is derived. `executionOrder` is `null` while the field does not hold a whole number. `secureConfiguration` holds only the user's intent, `{ kind: "unchanged" } | { kind: "replace", value } | { kind: "clear" }`; what is stored stays in `stepModal.secureConfiguration`.

### The save plan, and how Images join it

`stepSavePlan({ original, draft, binding, secureConfiguration }): StepSaveWrite[]`, in the order of the spec: the step (`updateStep`, only when `stepChanges` is not empty), then the secure configuration (`createSecureConfiguration`, `updateSecureConfiguration` or `deleteSecureConfiguration`, or nothing). `runStepSave(writes, execute)` runs them in order, stops at the first failure and returns `{ saved, failed, message, notRun }`. `stepSaveSummary(outcome)` makes the sentence ("Nothing was saved." or "The step was saved. The secure configuration was not saved."). `useStepModal.saveStep` executes the plan: one Gateway call for each write.

Issue 07: add `createImage`, `updateImage` and `deleteImage` to the `StepSaveWrite` union; write a pure `imageWrites(original.images, draft.images)`; spread its result in `stepSavePlan` between the step and the secure configuration (created, then updated, then deleted); give each a part in `stepSavePart` (for example "the Image PreImage") so the summary names them; add the three cases to `execute` in `useStepModal.tsx`. `draft.images` is already in the draft and is what the live "Image with every Column" warning reads; `stepDraftOf` and `stepFromDraft` already carry it, and `rebaseStepDraft` treats it like any other field. A problem that blocks Save (an Image the message or stage no longer allows) belongs in `stepDraftProblems`; `StepDraftField` needs a new member for it.

`stepBinding` is the part of the plan that needs the network. It is `unchanged` while the message and the Table are the step's own (so a step whose message or Table is no longer eligible still saves its other fields), `pending` while the lists load (Save waits), `resolved` with the message id and the filter id, or `unavailable` with a sentence that shows under Primary table and blocks Save.

### Where the next pieces plug in

- **Images (issue 07).** `StepDialog` passes `images={<StepImages images={draft.images} />}`. Replace `StepImages` with the editor and give it the draft and `onChange`; `StepForm` renders the slot between the stage row and More options.
- **The solutions line and "Add to solution" (issue 08).** In `StepDialogBody`, inside the scrolling `div` (`styles.scroller`), after `StepForm`. It is about the step that is edited, not about the draft, so it stays out of `StepForm`.
- **Register and Duplicate (issue 09).** Reuse `StepForm` as it is with `stepId={null}`, `secureConfiguration={{ state: "none" }}` and a draft that starts empty (`pluginTypeId: ""`, `message: ""`; the pickers then show their placeholders). `useStepBinding(connection, { message: "", table: null }, draft)` resolves the message and filter ids for a create, because an original that never matches is always "changed". The state for a step that does not exist yet needs its own shape (there is no `original`); either widen `StepModal` to a union or add a second slot to the store. `DialogActions position="start"` in `StepDialogBody` is where Duplicate goes, beside Delete. `stepNameToSave(draft)` gives the name for the create.
- **"Open traces" (issue 12).** The same start actions.

### Operations and payloads

In `pluginRegistrationOperations(http)`; commands `pluginRegistration.<name>`, all `kind: "mutation"`, default timeout; the page handlers and the Gateway's `operations` list are updated.

- `updateStep({ id, changes })`: one `PATCH sdkmessageprocessingsteps(<id>)` with only the columns in `changes`. `name`; `stage`; `mode`; `executionOrder` as `rank`; `filteringColumns` as `filteringattributes`, joined with commas, `null` for an empty list; `description`; `asyncAutoDelete` as `asyncautodelete`; `unsecureConfiguration` as `configuration`; `pluginTypeId` as both `eventhandler_plugintype@odata.bind` and `plugintypeid@odata.bind` (`/plugintypes(<id>)`); `messageId` as `sdkmessageid@odata.bind`; `filterId` as `sdkmessagefilterid@odata.bind`, or `null`; `runAsUserId` as `impersonatinguserid@odata.bind`, or `null`. Ids, Column names and whole numbers are checked before the request. An empty `changes` sends nothing.
- `deleteStep({ id })`: reads the step's `_sdkmessageprocessingstepsecureconfigid_value`, deletes the step, then deletes that secure configuration row. A failure of that last delete is swallowed (the step is gone; the platform may already have removed the row).
- `createSecureConfiguration({ stepId, value })`: `POST sdkmessageprocessingstepsecureconfigs` with `Prefer: return=representation`, then `PATCH` the step with `sdkmessageprocessingstepsecureconfigid@odata.bind`. If the link fails, the new row is deleted again and the platform's message is thrown. Returns `{ id }`.
- `updateSecureConfiguration({ id, value })`: `PATCH sdkmessageprocessingstepsecureconfigs(<id>)` with `secureconfig`.
- `deleteSecureConfiguration({ stepId, id })`: `PATCH` the step with the bind set to `null`, then `DELETE` the row.

### Harness

- Stubs for the five commands and routes for `PATCH` and `DELETE` on `sdkmessageprocessingsteps(<id>)` and `POST`, `PATCH`, `DELETE` on `sdkmessageprocessingstepsecureconfigs`. Both change the one seed. The stubs log each Web API request they stand for as `[harness] <method> <path> <body>`; the step `PATCH` route logs the same line.
- `?registrationFailSave=4002`: the platform refuses every change of that step's columns. `?registrationFailSecureConfiguration=4005`: it refuses to create, replace or remove that step's secure configuration while its columns still save (a save done in part). `?registrationFailDelete=4003`: it refuses to delete that step. Each takes the last four digits of seeded step ids, separated by commas; they combine with each other and with the older parameters. `dev/harness/README.md` has the paragraph.
- A seeded secure configuration is now `{ id, value, readable }`; one that cannot be read stays that way after it is replaced. A managed step that is changed gets an Active layer.
- `loadHarnessShim()` returns `logs` as well. `pluginRegistration.harness.test.ts` checks that each stub and the real operation over the route leave the same step behind, and that the stub logs the same `PATCH` body the operation sends.

### Decisions the issue and the brief did not dictate

- **Removing a lookup is a `null` bind in the same `PATCH`**, not a `DELETE .../$ref`. Microsoft documents both; one request keeps "what was saved" exact, and Record Columns already sends `"<navigation property>@odata.bind": null`.
- **"(none)" is always offered as a Primary table.** With both lists narrowing each other, an existing step could otherwise never move to a message that has no Table. Choosing "(none)" for a message that needs a Table shows "The message Create needs a Primary table." and blocks Save until one of the two changes.
- **Asynchronous is always listed**, with "PostOperation only" beneath it, and choosing it moves the stage. Moving the stage away from PostOperation makes an asynchronous step synchronous.
- **Filtering columns show** for `Update` and `UpdateMultiple`, and for any other step that already has some. Choosing a message that takes none clears them (the `PATCH` then sends `filteringattributes: null`); choosing "(none)" clears them; choosing another Table keeps the ones that Table has, once its Columns are read.
- **The primary key Column and derived name Columns are not offered** as filtering Columns. A selected Column the Table does not hold stays in the list.
- **Step name and Description are limited to 256 characters by a message, not by `maxLength`**, so a long paste is seen and not cut. This is also a case of "More options opens by itself".
- **More options opens by itself** for a name or description that is too long, for a secure configuration that could not be read, and after a save in which the secure configuration write failed.
- **An empty replacement of a secure configuration that cannot be read changes nothing.** Clear is the explicit way to remove it. Emptying a readable one removes it.
- **The title and the Plug-in Type beneath it are the step as it is stored**, and do not follow the draft.
- **The managed warning** shows until a write of this visit succeeded. Its two wordings are in `managedStepNotice`.
- **A failed delete** shows in the same notice as a failed save.
- **Focus.** Closing returns focus to the row the modal was opened from (a step row or an Image row). If that row is gone (the step moved to another group or was deleted) the step's row is looked up by `data-registration-step`, then the tree's own tab stop.
- **Enter on a row.** Fluent's `TreeItem` turns Enter into a click without preventing the default, so the key press went on to the dialog's first button (Close) and closed the modal as it opened. `onRowEnter` handles Enter on the row itself and prevents the default. A later row action that opens a dialog from Enter needs the same.
- **Three small changes to shared components**, each needed for the modal: `UserPicker`'s dropdown may shrink below Fluent's 250px (it overflowed the dialog); `MultiSelectPicker` takes an optional `listClassName` (its list was as tall as the window; the form caps it at 280px); `SearchPicker`'s input has `spellCheck` off (logical names were underlined in red). The other callers are unchanged.
- **A conflict in the spec, left as the issue has it.** Decision 16 says the user to run as is picked through the searchable picker; this issue and the architecture section say the shared `UserPicker`. `UserPicker` is used: a search box, a Search button and a "System User" dropdown whose first choice is "Calling User". If the user wants one searchable field, `RunAsUserField.tsx` is the only file to change.

### Not verified

- A real org on either Connection: every payload above; that a `null` bind removes the message filter, the user and the secure configuration link; whether deleting a step removes its secure configuration row; the secure configuration writes as a user who is not an administrator; what the platform allows on a managed step, and its messages; `searchSystemUsers` as a Service Principal.
- A screen reader. Roles, names and the Tab order were read from the DOM and driven with the keyboard in the harness.
- A step whose message or Table is no longer eligible, and a step with no Table: the seed has neither. The logic is covered by unit tests only.
- `getStep` failing, and a step deleted by another user while its modal is open: the harness cannot produce either; the states are covered by the store and lib tests.
- Two saves raced against a reload of the list. The cache update and the invalidation were read in code.
- The in-app browser freezes Fluent's animations between screenshots, so the timing of the exit animation (focus return, a second modal opened quickly) was checked there and not in a real Chrome window.
