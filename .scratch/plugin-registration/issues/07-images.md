# Images in the step modal

Status: ready-for-agent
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
