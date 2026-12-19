# The solution for new registrations

Status: ready-for-agent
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
