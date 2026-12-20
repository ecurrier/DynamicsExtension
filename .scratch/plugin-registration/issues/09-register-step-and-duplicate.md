# Register a step, and Duplicate

Status: resolved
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

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (206 files, 2202 tests, 64 of them new) and `npm run build` pass. Checked in the harness on the Page connection, on the Environment connection (one step registered), and at 720px.

### What was added, and where

- **`src/shared/lib/pluginRegistration/stepRegister.ts`**, pure, exported from the barrel:
  - `newStepDraft(seed, pluginTypes)`: the defaults (PreOperation, Synchronous, execution order 1, Calling User, derived name, no Images, no configuration) over a `StepSeed` (`{ pluginTypeId?, message?, table? }`). A Plug-in Type that is not registered or is a workflow activity is left out.
  - `duplicateStepDraft(step)`: every field of the step, the name left derived, the Images as copies with new local ids (`imageCopies` in `stepImages.ts`), the secure configuration `unchanged` (so nothing is created for it).
  - `canRegisterStep({ draft, binding, problems })`, `NO_STEP_BINDING` (the "original" that `useStepBinding` is given, so the binding is always resolved for a create).
  - `stepRegisterPlan({ draft, binding }): StepRegisterPlan | null`: `{ secureConfiguration, step, images }`, in the order of the spec. `null` until there is a Plug-in Type, a message, an execution order and a resolved binding.
  - `runStepRegister(plan, actions): StepRegisterOutcome`: the secure configuration, then the step, then each Image through `runStepSave`. Outcomes: `registered`; `notRegistered` (`failed` says which write was refused; `orphan` is set when the secure configuration row could not be deleted again); `registeredInPart` (the step exists, `images` is the `StepSaveOutcome` of its Images).
  - `stepRegisterSummary(outcome)`, `registeredStep(...)` (the `RegistrationStep` for the list: enabled, unmanaged, only the Images that were created) and `registeredImages(...)`.
  - `stepSave.ts` now exports `stepSaveParts` and `partsSentence`, which the summary reuses.
- **Types** (`src/shared/types/pluginRegistration.ts`): `StepCreate`, `NewStep`, `NewStepImage`, `StepRegisterPlan`, `StepSeed`, `StepRegisterOutcome`, `OrphanedSecureConfiguration`. `SecureConfigurationCreate.stepId` and `SecureConfigurationRemoval.stepId` are now `string | null`.
- **Operations** (`pluginRegistrationOperations`):
  - `createStep(request: StepCreate): Promise<{ id }>`, command `pluginRegistration.createStep`, a mutation with the default timeout; page handler and the Gateway's `operations` list are updated. One `POST sdkmessageprocessingsteps` with `Prefer: return=representation` and the solution header through `solutionHeaders`. Body, in this order: `name`, `eventhandler_plugintype@odata.bind` and `plugintypeid@odata.bind` (both, as `updateStep` does), `sdkmessageid@odata.bind`, `sdkmessagefilterid@odata.bind` (only with a filter id), `stage`, `mode`, `rank`, `filteringattributes` (only when there are any), `description` (only when there is one), `impersonatinguserid@odata.bind` (only when not Calling User), `asyncautodelete`, `configuration` (only when there is one), `supporteddeployment: 0`, `sdkmessageprocessingstepsecureconfigid@odata.bind` (only with an id). Ids, Column names, whole numbers and an empty name are refused before the request. Statecode is not sent: the platform creates a step enabled.
  - `createSecureConfiguration({ stepId: null, value })` creates the row and links nothing; `deleteSecureConfiguration({ stepId: null, id })` deletes a row that no step uses with one `DELETE`. With a `stepId` both behave as before.
- **Workspace**, `src/plugin-registration/`:
  - `GroupActions.tsx`: the contents of a group row's actions slot (see below). `lib/stepRegister.ts`: `groupStepSeed(group, parent)`, `addStepLabel`, `firstEmptyStepField`.
  - `RegisterStepBody.tsx`: the body of "Register step". It reuses `StepForm` and `StepImages` over the register draft. `StepFailureBar.tsx` and `stepDialogStyles.ts` are what it shares with the edit body.
  - `StepDialog.tsx` is still the one Fluent `Dialog`. It now reads two slots of the store, `stepModal` (edit) and `registerModal`, and renders `StepDialogBody` or `RegisterStepBody`. The edit body is as it was, plus the Duplicate button, a focus effect, and the shared failure bar.
  - Store: `registerModal: RegisterModal | null` (`{ visit, draft, sourceStepId, secureConfigurationLeftOut, busy, failure }`) with `openRegisterModal`, `closeRegisterModal`, `changeRegisterDraft`, `patchRegisterModal`, and `continueInStepModal(visit, outcome)`, which swaps the register modal for the edit modal of the new step in one update. Opening either modal closes the other; visits share one counter; `setConnection` closes both. `showGroups({ groupKeys, widen })` is the store half of the reveal.
  - `lib/stepModal.ts`: `RegisterModal`, `openedRegisterModal`, `registerFailure`, `registeredStepModal`, `withNewStep`, and the sentences. `lib/view.ts`: `stepReveal`. `lib/rowFocus.ts`: `whenStepRowShown`, `showStepRow`, `focusStepField`.
  - `hooks/useStepModal.tsx` returns three more: `openRegisterStep(seed)`, `duplicateStep()`, `registerStep(plan)`. `openRegisterStep` is in `RegistrationActions`. `returnFocus` now takes `string | null`.
  - `StepForm` has one new optional prop, `secureConfigurationHint`, passed to `SecureConfigurationField` as the field's hint. Nothing else in the form changed.

### The reusable "reveal a step" piece (issue 12)

`useRevealStep(gateway)` from `@/plugin-registration/hooks` returns `revealStep(stepId): boolean`. It reads the cached Registration, expands the groups above the step in the current grouping, waits for the row to be in the page (up to 120 animation frames), then moves the focus to it, scrolls it to the middle of the list and fades a brand background over its row for 2.4 seconds. It returns `false`, and does nothing, when the step is not in the cached Registration.

- Issue 12: call `useRevealStep(gateway)` in `PluginRegistrationWorkspace` and call `revealStep(launch step id)` once, when `registration.data` is first there. A `false` means the step is not in the Environment.
- If the search or a filter hides the step, the search and all filters are cleared (`stepReveal` says so with `widen`); a narrowing that still shows the step is kept, and a group that was closed during it is opened again.
- The step's own Images are not expanded.
- The highlight is the Web Animations API on the row's `TreeItemLayout`, so there is no state to clear and a second reveal of the same row starts it again.
- After a registration the reveal runs when the dialog has finished closing (`returnFocus`), so the dialog's own focus handling does not take the focus back.

### The group row's actions slot (issue 10)

`GroupItem` puts `<GroupActions group parent steps />` in the `actions` slot; `GroupActions` returns its buttons as siblings, in order: "+ Step" (when `groupStepSeed` gives a seed), then `GroupMenu`. `rowStyles.actions` lays them out with `alignItems: center` and a gap of `spacingHorizontalXS`. Add the Update button of issue 10 as the first child in `GroupActions`, for `group.kind` of `package` or `assembly`; those rows hold only the menu today. `GroupItem` now passes `parent` (the group above, `null` at the top level) to its children.

"+ Step" is on a Plug-in Type row (managed or not, never a workflow activity), on a message under a Table and on a Table under a message, including the "No Table" rows. Its accessible name is "Register a step for <Plug-in Type>" or "Register a step on <message> of <Table>". Fluent makes the actions of a row one arrow-key group: Tab from the row lands on the first button, Left and Right move between the buttons. On a row with "+ Step" the menu is therefore one Right arrow further than it was.

### Harness

- Stub `pluginRegistration.createStep` and route `POST sdkmessageprocessingsteps`. Both log `[harness] POST sdkmessageprocessingsteps <body>` and then the solution header line, and both change the one seed. A registered step gets an id from `...4021` upward and is in the Default Solution, `Active` and the solution its create named.
- `createSecureConfiguration` and `deleteSecureConfiguration` with `stepId: null` are answered by the stubs; the routes for `POST` and `DELETE` on `sdkmessageprocessingstepsecureconfigs` now log their request line as the stubs do.
- `?registrationFailCreate=1`: the platform refuses every step create. `?registrationFailCreate=cleanup`: it also refuses to delete a secure configuration row that no step uses.
- The first Image of a new step: `?registrationFailImage=4021` (the existing parameter, with the id the first registered step gets; `4022` is the second).
- `pluginRegistration.harness.test.ts` has a new block, "the harness stub and route for registering a step", that runs each of the above through the stub and through the real operation over the route. `dev/harness/README.md` has the paragraph.

### Decisions the issue and the brief did not dictate

- **A second slot in the store, one dialog.** The register draft is `registerModal`, beside `stepModal`, so every existing action of the edit modal is untouched. One `Dialog` shows whichever is set, so "the modal becomes the edit modal" is a change of body, with no second dialog opening over the first.
- **The secure configuration for a new step reuses the two existing commands with `stepId: null`**, in place of two more commands.
- **`description` and `configuration` are left out of the `POST` when empty**, as `filteringattributes` is. The brief lists `description` without "(when any)"; a `null` was not sent because nothing needs it.
- **`asyncautodelete` is `false` for a synchronous step**, whatever the draft holds.
- **A duplicate is created enabled**, also when its source is disabled, and is unmanaged.
- **The copies of the Images get the request property of the message** (the table of issue 01), as issue 07's handover says, not the value the source Image was read with.
- **"Register step" of a duplicate has a second title line**, "A copy of <Plug-in Type>: <message> of <Table>", so it can be told from an empty one.
- **Focus.** From "+ Step" the focus goes to Plug-in Type or to Message, whichever is empty first, when the dialog has finished opening (focusing a picker opens its list, and a list opened during the scale-in was placed wrong). A duplicate has no empty field; the focus goes to the Close button, where the edit modal has it. Cancel returns the focus to the "+ Step" button, or to the source step's row.
- **Duplicate while there are unsaved changes** is `aria-disabled` and still focusable, so the tooltip "Save or cancel your changes before you duplicate this step." can be reached with the keyboard. It is fully disabled while a write runs and for a step that is not in the Environment.
- **The copy is of `original`**, the step as stored (as read by `getStep` once that has answered).
- **After an Image is refused** the edit modal opens with a failure titled "Not everything was registered", the sentence "The step was registered. The Image PreImage was not registered." and the platform's message; the Images that were created are stored, the others are still in the draft and Save sends only those. Closing that modal reveals the new step's row.
- **The body of a closing dialog keeps the Registration it had.** `StepDialog` stops passing new Registration data to a body while the dialog animates out. Without this the closing "Register step" showed the duplicate warning against the step it had just created.
- **The edit body moves the focus into the dialog when it is not there** (on mount and when a write ends). This is what makes Escape work after the register body became the edit body.
- **A refused secure configuration opens More options**, as in the edit modal.

### Not verified

- A real org on either Connection, for issue 13: the create payload (whether both Plug-in Type binds are accepted together, `supporteddeployment`, a create with no message filter); that a new step is enabled; the secure configuration bind in the `POST`; deleting an unlinked secure configuration row, and as a user who is not an administrator; the solution header on a step create; registering on a managed Plug-in Type; what the platform says to a duplicate registration.
- A step on a message with no Table, registered end to end in the page. The operation, the plan and the harness test cover it (`PublishAll`).
- The orphan path in the page with a real refusal; in the harness it was seen with `?registrationFailCreate=cleanup`.
- A registration raced against a change of Connection. The guard (`registerModal?.visit !== visit`) was read in code.
- A screen reader. Names and roles were read from the DOM; the keyboard was driven in the harness (Enter and Space on "+ Step", Tab and arrows in the actions, Escape).
- A real Chrome window. The in-app browser freezes Fluent's animations between screenshots, so the timing of the focus after the opening animation, the exit, and the 2.4 second highlight were checked from the DOM (`getAnimations`) and from screenshots, not by eye at speed.
- `useRevealStep` and `useStepModal` in a unit test. Their pure parts (`stepReveal`, the store actions, the plan and runner) are tested; the hooks were exercised in the harness page.
