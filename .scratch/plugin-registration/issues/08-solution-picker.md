# The solution for new registrations

Status: resolved
Type: task
Phase: 1
Blocked by: 06

See `../spec.md`, decisions 13, 14 (solutions shown in the modal), 24. Facts in `../research.md`, section 6.

Before starting, read the `## Comments` section of issue 06.

- Operation `listSolutions()`: unmanaged, visible solutions with unique name, friendly name and the publisher's customization prefix, plus the Default Solution. Reuse `src/shared/lib/solutions.ts` and any existing solution reader before writing a new one.
- A searchable picker in the Workspace header, labelled "New registrations go to". The choice is stored per Environment (keyed the way the file handle store keys by origin) and restored on the next visit. With nothing stored it starts on the Default Solution. A stored solution that no longer exists falls back to the Default Solution and says so once.
- Every create in the Workspace sends the `MSCRM.SolutionUniqueName` header with the chosen solution, through one place in the operations so later issues (09, 11) get it without thinking. The Default Solution sends no header.
- Operation `getStepSolutions({ id })`: the solutions that hold a step, from `solutioncomponents` filtered on the step id and component type 92, expanded to the solution's names and managed flag. The step modal shows them as one quiet line.
- "Add to solution" beside that line, when the step is not already in the header's solution: calls `AddSolutionComponent` with component type 92 and the header's solution, then refreshes the line. A step's Images follow their step; do not add them separately.
- Harness: four solutions, two with the same publisher prefix, and solution membership for the seeded steps.

Acceptance (in the harness):

- Choosing a solution, reloading the page, and reopening shows the same solution for that Environment; switching Connection shows that Environment's own choice.
- The step modal lists the step's solutions, and "Add to solution" sends the action and updates the line.
- A create made through a test hook or the next issue carries the header; with the Default Solution chosen it does not.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 13: the `solutioncomponents` read on a real org, and that an invalid solution name fails loudly.

## Comments

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (204 files, 2138 tests, 44 of them new) and `npm run build` pass. Checked in the harness on the Page connection, the Environment connection, and the pinned window at 720px, 640px, 600px and 460px.

### The hook

`useRegistrationSolution(connection)` from `@/plugin-registration/hooks` returns a `RegistrationSolutionChoice`:

- `solution: RegistrationSolution`, never null: `{ uniqueName, friendlyName, publisherPrefix, isDefault }`. With nothing stored it is the Default Solution as the Environment lists it, so `publisherPrefix` is the default publisher's prefix. Until the list has answered it is a stand-in: the Default Solution with `publisherPrefix: null`, or the stored unique name with `friendlyName` equal to it and `publisherPrefix: null`.
- `ready`: the stored choice and the list are both read. Wait for it before `publisherPrefix` is used (issue 11).
- `solutions`: what the picker offers, the Default Solution first. `loading`, `error` (the platform's message when the list could not be read), `canChoose`.
- `forgotten`: the stored unique name when the Environment no longer has it; `solution` is then the Default Solution.
- `setSolution(uniqueName)`: stores the choice for the Environment. The Default Solution removes the entry.

It is called once, in `PluginRegistrationWorkspace` (`PluginRegistration.tsx`), and the result is passed to the header, to `StepDialog` and (the unique name only) to `useStepModal`. Call it there and pass it down; a second call works (it only reads two cached queries) but the header is the one place that tells the user about a forgotten solution.

Storage: `registrationSolutionsItem` (`local:registrationSolutions`, version 1), a map from the Environment's origin to the solution's unique name. The origin is the tab's origin for the Page connection and the origin of `modelDrivenAppUrl` for an Environment connection, so both Connections to one org share the choice. The pure parts are in `src/plugin-registration/lib/solutions.ts`: `storedSolution`, `withSolutionChoice`, `chosenSolution`, `solutionOptions`, and the sentences.

### How a create passes the solution (issues 09 and 11)

- The args type extends `InSolution` (`{ solution?: string | null }`, in `src/shared/types/pluginRegistration.ts`). `ImageCreate` already does.
- In `pluginRegistrationOperations`, give the `POST` its headers through `solutionHeaders(request.solution, headers?)`, which is private to `pluginRegistration.ts`: `http.request("POST", path, body, solutionHeaders(request.solution, RETURN_REPRESENTATION))`. It adds `MSCRM.SolutionUniqueName` for a unique name, and nothing for the Default Solution (any casing), an empty name, `null` or `undefined`. It is built on the existing `withSolution` in `http.ts`.
- In the Workspace, pass `solution.solution.uniqueName`. `useStepModal(gateway, solution)` takes it as its second argument and `execute` already sends it with `createImage`; a `createStep` case there only has to add `solution`.
- `createSecureConfiguration` sends no header, and its args have no `solution`: the table has no solution columns.
- Proof today: unit tests of the operations (the header for a unique name, none for `Default`, `default`, absent, `null` and blank), and the harness test, which runs `createImage` through the stub and through the real operation over the route and compares the logged header lines. In the harness page an Image added in the step modal with Contoso Plug-ins chosen logged `[harness] MSCRM.SolutionUniqueName ContosoPlugins` on the Page connection and `ContosoCore` over the Environment connection; with the Default Solution chosen no line was logged. No step or Package create exists yet.

### Operations

Commands `pluginRegistration.<name>`, page handlers and the Gateway's `operations` list are updated.

- `listSolutions(): Promise<RegistrationSolution[]>`, a query. One read, every page: `solutions?$select=uniquename,friendlyname,ismanaged,isvisible&$filter=(ismanaged eq false and isvisible eq true) or uniquename eq 'Default'&$expand=publisherid($select=customizationprefix)`. Managed and hidden rows are dropped again in memory. The Default Solution is first, the others by friendly name. If the platform returns no Default Solution one is added with `publisherPrefix: null`.
- `getStepSolutions({ id }): Promise<StepSolution[]>`, a query: `solutioncomponents?$select=solutioncomponentid&$filter=objectid eq <id> and componenttype eq 92&$expand=solutionid($select=uniquename,friendlyname,ismanaged,isvisible)`. Each is `{ uniqueName, friendlyName, isManaged, isDefault }`. A hidden solution (`Active`) is left out; the Default Solution is kept and flagged.
- `addStepToSolution({ id, solution })`, a mutation: `POST AddSolutionComponent` with `{ ComponentId, ComponentType: 92, SolutionUniqueName, AddRequiredComponents: false }`. The Default Solution, an empty name and a bad id are refused before the request.

### Where the pieces are

- **Header.** `SolutionPicker.tsx`, rendered by `PluginRegistrationHeader` between the `ConnectionPicker` and the spacer, in a 240px box that may shrink to 140px. It is a Fluent `Field` whose label, "New registrations go to", is in the quiet colour, over the shared `SearchPicker` in its field appearance. Each option is the friendly name with `<unique name> · <prefix>_` beneath. The list is as wide as the field.
- **Modal.** `StepSolutions.tsx`, in `StepDialogBody` inside the scroller, after `StepForm`. Props: `gateway`, `stepId`, `chosen` (the header's solution, or `null` while it is not `ready`), `disabled`. It reads through `useStepSolutions(gateway, stepId)`, which also holds the "add" mutation. The line reads "In solutions: A, B (managed)", "In solution: A", or "In no solution of its own". "Add to <friendly name>" is a subtle button beside it, there only when the header's solution is not the Default Solution and does not hold the step. It writes at once, refreshes the line, and moves the focus to the line (the button is gone by then). A failure shows the platform's message in red beside the line. The line is not rendered for a step that is not in the Environment; a register modal (issue 09) should not render it either.
- **Reload.** The header's reload button also reads the solutions again. Otherwise the list is kept for five minutes.

### The shared `MultiSelectPicker`

Choosing or removing a value in the list now clears the typed text. The list stays open and the focus stays in the input (Fluent already did both), so the next value is typed at once. `MultiSelectPicker.test.ts` (happy-dom) covers it. Checked in the step modal (two filtering Columns in a row, by mouse and by keyboard) and in Schema Tools, New polymorphic lookup, Target tables. A multiselect `Option` has the role `menuitemcheckbox`, not `option`; the test selects on that.

### Harness

`dev/harness/chrome-shim.js`, with a paragraph in `dev/harness/README.md`.

- Solutions: Default Solution (`Default`, prefix `new`); four unmanaged: Contoso Core (`ContosoCore`, `contoso`), Contoso Plug-ins (`ContosoPlugins`, `contoso`), Contoso Field Service (`ContosoFieldService`, `cfs`), Integration Sandbox (`IntegrationSandbox`, `sbx`); one managed, Fabrikam Integration (`FabrikamIntegration`); and the hidden `Active`.
- Membership: every step is in the Default Solution. `4000`, `4001`: Contoso Core. `4002`: Contoso Core and Contoso Plug-ins. `4004`, `4005`, `4008`: Contoso Plug-ins. `4011` to `4013`: Fabrikam Integration. `4003`, `4006`, `4007`, `4009`, `4010`: none of their own. Unmanaged steps are in `Active` too, which the operation must leave out.
- Stubs for the three commands and routes for `solutions?`, `solutioncomponents?` and `POST AddSolutionComponent`. Both log `[harness] POST AddSolutionComponent <body>` and change the one seed.
- A create with the solution header logs `[harness] MSCRM.SolutionUniqueName <unique name>` after its `POST` line, from the stub (`createInSolution(solutionHeaderFor(args.solution))`) and from the route (`createInSolution(solutionHeaderOf(init))`), and is refused when the seed has no such solution. `createSeededImage(body, solution)` shows the pattern for `createStep` and `registerPackage`.
- Parameters: `?registrationSolution=<unique name>` seeds the stored choice for both origins (use a name the seed does not hold, such as `ContosoGone`, to see the fallback); `?registrationFailAddToSolution=4006` refuses to add that step; `?registrationFailSolutions=1` fails the read of the solutions with a 403.
- The stored choice survives a reload of the same tab (`sessionStorage` key `harness:local:registrationSolutions`), and what the tab stored wins over `?registrationSolution`.
- `pluginRegistration.harness.test.ts` has a new block that checks every stub against the real operation over its route.

### Decisions the issue and the brief did not dictate

- **The existing reader was not reused.** `global.getSolutions` reads through `Xrm.WebApi` on the page, so it cannot serve an Environment connection, and it does not filter on `isvisible`. `listSolutions` is a Web API read in `pluginRegistrationOperations`. `global.getSolutions` and its callers (Schema Tools, and the Areas that use `useSolutionPicker`) are unchanged. `DEFAULT_SOLUTION_UNIQUE_NAME` from `src/shared/lib/solutions.ts` is reused, and `isDefaultSolution(uniqueName)` was added beside it.
- **A forgotten solution is told by a toast, and the stored entry is removed**, so it is said once. It is only "forgotten" when the list was read and does not hold it; while the list is loading or failed, the stored unique name stays chosen and creates carry it.
- **When the solutions cannot be read** the picker is disabled and a warning mark beside its label gives the platform's message as a tooltip. Nothing else in the Workspace is blocked.
- **`AddRequiredComponents` is `false`.** Only the step is added, as the issue says for Images. Whether the platform then wants the Assembly and Plug-in Type in the solution first is for the smoke test.
- **Hidden solutions are not shown in the line.** The read asks for `isvisible` beyond what the research lists, so `Active` (and `Basic`) do not appear as solutions that "hold" the step.
- **"In solution: A"** for one solution, "In solutions: A, B" for more.
- **An Image added to an existing step is created in the header's solution**, also when the step itself is not in it. Decision 24 says every Image registered through the Workspace is; what the platform does with an Image whose step is outside the solution is not known.
- **The header's breakpoint moved from 559px to 619px** (the title text hides below it), because the row now holds one more control. Below that the solution picker shrinks to 140px and its label ends in an ellipsis. Nothing overflowed at 460px, the narrowest width measured.
- **`useStepModal` takes the solution as a second argument.**
- **Deselecting in `MultiSelectPicker` also clears the typed text**, not only choosing.

### Not verified

- A real org on either Connection, for issue 13: the `solutions` read with `isvisible` and the `publisherid` expand; which rows `solutioncomponents` returns for a step (whether the Default Solution and `Active` have rows at all) and whether `isvisible` is accepted in that `$expand`; `AddSolutionComponent` with these four parameters, for an unmanaged and for a managed step, as a Service Principal, and its answer when the step's Assembly is not in the solution; the header on an Image create; that an unknown solution name in the header fails loudly.
- `useRegistrationSolution` in a unit test. Its logic is in `lib/solutions.ts`, which is tested; the hook was exercised in the harness page on both Connections.
- Security Tools, Privilege Editor: its depth picker uses the changed `MultiSelectPicker` and was not opened in the browser.
- A screen reader. The line is a `section` named "Solutions", the failure is an `alert`, the picker is named "New registrations go to".
- The toast and the focus move in a real Chrome window. The in-app browser freezes Fluent's animations between screenshots.
