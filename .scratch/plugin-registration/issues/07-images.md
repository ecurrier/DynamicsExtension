# Images in the step modal

Status: resolved
Type: task
Phase: 1
Blocked by: 06

See `../spec.md`, decisions 9, 14, 18, 25. Columns and rules are in `../research.md`, section 4.

Before starting, read the `## Comments` section of issue 06.

- The Images part of the step modal: a heading, one row per Image with Image type, Entity alias and Columns, and a remove button. Buttons to add a PreImage or a PostImage appear only for the types `imageTypesFor` allows for the step's current message and stage. Where none is allowed, the heading says Images are not available for that message at that stage.
- A new Image starts with the alias equal to its type and no Columns selected. No Columns means every Column, shown as "All columns" in the warning colour (decision 25), and the Columns picker opens as soon as the Image is added so choosing them is the next keystroke.
- Columns use the shared `MultiSelectPicker` over the Primary table's Columns.
- Changing the message or stage so that an existing Image is no longer allowed marks that Image as a problem and blocks Save until it is removed or the step is changed back. Nothing is removed silently.
- Operations `createImage`, `updateImage`, `deleteImage`. The `name` is sent equal to the entity alias. `messagepropertyname` comes from `imagePropertyName` (issue 01).
- Saving the step applies Image changes after the step itself: created, then updated, then deleted. Each failure is reported by Image, as issue 06 reports the other parts.
- The list's Image rows (issue 03) reflect the saved state.

Acceptance (in the harness):

- On "Update of account" in PreOperation only PreImage can be added; in PostOperation both can; on a `Create` step no PreImage is offered; on a `Delete` step no PostImage is offered.
- Adding a PreImage, choosing two Columns and saving sends one POST with `imagetype`, `entityalias`, `name`, `attributes` and `messagepropertyname`, and the row appears under the step in the list.
- An Image left on "All columns" shows the warning in the modal and the mark on the step row.
- Moving a step with a PostImage to PreOperation blocks Save and says why.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 13: the request property the platform accepts for an Image on `Create` (`Id` is sent; the documentation says `Target`), and whether Image type "Both" is ever needed.

## Comments

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (202 files, 2094 tests, 68 of them new) and `npm run build` pass. Checked in the harness on the Page connection, the Environment connection and the pinned window at 620px and 480px.

### What was added, and where

- **`src/plugin-registration/StepImages.tsx`** is now the editor (it was the read-only placeholder). Props: `draft`, `onChange(change)`, `connection`, `problems` (`ImageProblems | undefined`). `StepDialog` passes it into `StepForm`'s `images` slot. It reads the Primary table's Columns itself through `useTableColumns` (the same cached query the filtering Columns use). One row for each Image: Image type (`SearchPicker`), Entity alias (`Input`), Columns (`MultiSelectPicker`), a remove button; a problem shows as a red line under its row, and the control it is about is marked invalid.
- **`src/shared/lib/pluginRegistration/stepImages.ts`**, pure, exported from the `@/shared/lib/pluginRegistration` barrel:
  - `newStepImage({ type, message, images })`: id `new-image:<n>` (the first `n` no Image of the draft has), alias and name equal to the type, no Columns.
  - `withNewImage(image)`, `withImageEdit(id, edit)`, `withoutImage(id)`: draft changes for `onChange`. An edit of the alias sets the name to the same text.
  - `imageTypeChoices({ message, stage, current })`, `imageTypeProblem({ type, message, stage })`, `imageProblems({ draft, original })`.
  - `stepImagesToSave({ original, draft, created })`: the Images as the save leaves them (request property resolved, new ids swapped in).
  - `imageWrites({ original, draft })`: created, then updated, then deleted.
  - `storedImagesAfter(...)` and `rebaseStepImages(...)`: see "A save that fails in part".
  - `imagesWithColumnsOf(images, known)`: used by `withTableColumns`.
- **`src/plugin-registration/lib/stepImages.ts`**: the option builder for the type picker, the quiet line beside the heading (`imagesStatusText`), the placeholder and the button names.
- **Types** (`src/shared/types/pluginRegistration.ts`): `ImageCreate` (`stepId, type, entityAlias, columns, messagePropertyName`), `ImageChanges` (each optional), `ImageUpdate` (`id, changes`). `StepSaveWrite` has three new members: `createImage` (an `ImageCreate` plus `imageId`, the draft's local id), `updateImage` (an `ImageUpdate` plus `entityAlias`, for the sentence) and `deleteImage` (`id, entityAlias`).
- **Operations** in `pluginRegistrationOperations(http)`, commands `pluginRegistration.createImage`, `.updateImage`, `.deleteImage`, all `kind: "mutation"`, default timeout; page handlers and the Gateway's `operations` list are updated.
  - `createImage(request)`: one `POST sdkmessageprocessingstepimages` with `Prefer: return=representation`. Body: `sdkmessageprocessingstepid@odata.bind` (`/sdkmessageprocessingsteps(<id>)`), `imagetype` (0, 1, 2), `name` and `entityalias` (the same text), `messagepropertyname`, and `attributes` joined with commas. `attributes` is left out when the Image has no Columns. Returns `{ id }`.
  - `updateImage({ id, changes })`: one `PATCH sdkmessageprocessingstepimages(<id>)` with only what is in `changes`. `entityAlias` sends `name` and `entityalias`; an empty `columns` sends `attributes: null`. Empty `changes` sends nothing.
  - `deleteImage({ id })`: one `DELETE`.
  - Ids, Column names, the type, and an empty alias or request property are refused before the request.
- **The save plan** (`stepSave.ts`): `stepSavePlan` puts `imageWrites` between the step and the secure configuration. `stepSavePart` names an Image write "the Image <alias>" and a delete "the removal of the Image <alias>", so a failure reads "The step was saved. The Image Before and the removal of the Image PostImage were not saved." `isSecureConfigurationWrite` is new; `saveFailure` uses it so only a secure configuration failure opens More options.
- **`stepDraft.ts`**: `stepDraftProblems` takes `original` (optional) and returns `images` (by Image id) beside the four fields; `stepFromDraft` takes `createdImages`; `rebaseStepDraft` rebases Images one by one; `withTableColumns` also drops the Columns of an Image that the new Table does not have; `holdsTableColumns(draft)` says when that read is needed.
- **`MultiSelectPicker`** has three new optional props, the other callers are unchanged: `appearance="compact"` (no visible label, the label is the accessible name; the control may shrink below Fluent's 250px; the selected values are wrapping tags under the control, so a row of controls lines up), `inputClassName`, and `defaultOpen` (the list is open and the input has focus when the picker mounts).
- **Store**: `keepSavedImages(visit, { saved, created })`, and `withSavedImages` in `lib/stepModal.ts`.

### How a new step's Images are created (issue 09)

- Nothing in the Image logic needs an existing step. `imageWrites({ original: { id: <new step id>, message: draft.message, images: [] }, draft })` gives one `createImage` for each Image of the draft, whatever ids they have, because an Image that is not in `original.images` is a new one. Run them after `createStep` with the same three cases of `execute` in `useStepModal.tsx`.
- `stepDraftProblems({ draft, binding })` without `original` checks every Image against the message and stage, which is right for a step that does not exist yet.
- A new Image always gets `imagePropertyName(draft.message)`. Duplicate may copy the source's Images into the draft as they are (the ids do not matter); note that a copy then gets the request property from the table of issue 01, not the one the source Image was read with. If Duplicate must keep the source's value, that is a change in `stepImagesToSave`.
- "If the step is created and an Image then fails, the modal becomes the edit modal": open the edit modal on the created step with `images: []`, keep the draft, then call `keepSavedImages` with the writes that succeeded and the `created` map before the step is read again. That is the path a failed edit takes.
- `createImage` does not send `MSCRM.SolutionUniqueName`. Issue 08 adds the header in one place for every create; `createImage` is one of them.

### A save that fails in part

`createImage` is not safe to repeat, so the modal must know which Images exist after a failed save. `useStepModal.saveStep` collects the id of each created Image, then calls `keepSavedImages`: the modal's `original.images` become what the writes that succeeded left behind (`storedImagesAfter`), and the draft's Images get their new ids and resolved request property. Only then is the step read again and the draft rebased. A second Save therefore sends only what is still open, also when the read fails.

### The harness

- Stubs for the three commands and routes for `POST sdkmessageprocessingstepimages` and `PATCH`, `DELETE` on `sdkmessageprocessingstepimages(<id>)`. Both change the one seed and both log `[harness] <method> <path> <body>`. A created Image gets an id from `...4411` upward.
- `?registrationFailImage=4005`: the platform refuses to create, change or remove the Images of that step (last four digits, several with commas). The step's own columns and its secure configuration still save, so it shows a save that is done in part. It combines with the other parameters. `dev/harness/README.md` has the paragraph.
- `pluginRegistration.harness.test.ts` has a new block that checks each stub against the real operation over the route: the same step afterwards and the same logged requests.

### Decisions the issue and the brief did not dictate

- **A stored state that is already wrong does not block Save.** An Image is checked against the message and stage only when it is new, when its type changed, or when the step's message or stage changed. A step that somehow holds a PostImage in PreOperation can still have its description changed. Entity aliases follow the same rule: two stored Images that already share an alias (a PreImage and a PostImage both called "Image" is plausible on a real org, since the platform keeps them in two collections) are left alone, and the problem appears when one of the two is new or renamed. This is narrower than the brief's "may not share an entity alias"; without it such a step could not be saved at all until an alias the plug-in code reads was renamed.
- **`StepDraftProblems.images` is a map by Image id** (`{ type?, entityAlias? }` for each), not one more member of `StepDraftField` with one sentence. The row needs to know which Image and which control; `hasStepDraftProblems` still blocks Save because the key is only present when an Image has a problem.
- **Type "Both"** is a problem only where a PreImage or a PostImage of that step would be one. It is shown as "PreImage and PostImage" (the text the list already used).
- **An entity alias is sent as typed.** Blank (only spaces) and longer than 256 characters are problems.
- **The request property of existing Images follows a changed message** (decided in the brief); the `PATCH` of each Image then carries only `messagepropertyname`. Where the new message has the same property (`Update` to `Delete`) nothing is sent.
- **Columns of another Table.** Choosing another Primary table drops the Columns that Table does not have from every Image, as it does for the filtering Columns. An Image can so fall back to "All columns", which the warning shows at once. Choosing "(none)" leaves the Images' Columns alone.
- **The primary key Column and derived name Columns are not offered** for an Image either (the same `columnOptions`).
- **The Columns picker opens when an Image is added**, through `defaultOpen` on the shared picker. With no Primary table the picker is disabled and does not open.
- **Removing an Image moves focus to the Images section**, so the keyboard position is not lost with the row.
- **The quiet line** beside the heading: "None"; "Not available for Create at PreOperation"; "Not available for the message Win" where the message supports no Images at all; "Select a message first" for an empty message (issue 09).
- **The row wraps by container query** at 460px (the form's own breakpoint): type and alias on the first line with the remove button, Columns on the second, and the three column labels are hidden.
- **A managed step does not get an Active layer in the harness when only an Image changes.** The seed marks a layer on a step `PATCH` only.

### Found on the way, not changed

- `listClassName` (the 280px cap issue 06 put on the Columns list) does not hold when the list is longer than the space: Fluent's positioning sets an inline `max-height` that wins over the class. The Message list (320px in `SearchPicker`) behaves the same way. The Image Columns list passes the same class, for the same result as the filtering Columns.
- `MultiSelectPicker` keeps the typed text after a Column is chosen, so the second Column needs the text removed first. All callers share this.
- With tags under the control, the open list covers them while it opens downward. The check marks in the list show what is selected.

### Not verified

- A real org on either Connection: the three payloads; `Id` as the request property on `Create`; that `attributes` may be left out of the `POST` and set to `null` in a `PATCH`; that `name` may differ from `entityalias` at all; whether the platform refuses two Images with one alias; type `Both`; what the platform says for an Image the message or stage does not allow; Images on a managed step.
- A screen reader. Roles and names were read from the DOM: each row is a `group` named "Image <alias>", the three controls are named "Image type", "Entity alias" and "Columns", and a problem line is an `alert`.
- An Image of type Both, a step whose stored Image is not allowed, and two stored Images with one alias: the seed has none. Unit tests only.
- A save where one Image is created and a later Image write fails (`registrationFailImage` refuses every Image write of the step), and `getStep` failing after a failed save. Unit tests only (`storedImagesAfter`, `withSavedImages`, `rebaseStepImages`).
- The Columns list opening on add was seen in the in-app browser, which does not give the pane real focus; a real Chrome window was not used.
