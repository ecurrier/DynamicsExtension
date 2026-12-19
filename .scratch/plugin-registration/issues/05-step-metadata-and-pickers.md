# Messages, Tables and the shared searchable picker

Status: ready-for-agent
Type: task
Phase: 1
Blocked by: 02

See `../spec.md`, decisions 16, 17 and "Architecture > Operations" and "Shared pieces". The queries are in `../research.md`, section 3, "Which messages and tables allow steps".

Everything the step modal needs to offer choices, with no modal yet.

- Promote the Query Builder's `SearchPicker` (`src/query-builder/editors/SearchPicker.tsx` and the ranking logic it uses) to `@/shared/components`, and point the Query Builder at the shared one. It must still behave as the Query Builder's spec decision 28 says. Its sizing is tied to the Query Builder's inline rows today; give the shared control a form-field appearance as well (full width, bordered, a chevron), chosen by a prop, without changing how it looks inside the Query Builder. The Query Builder's tests and harness page must still pass.
- Operations, all reads:
  - `listMessages()`: the messages that allow custom steps, by the documented eligibility query (not private, at least one filter with `iscustomprocessingstepallowed` and `isvisible`, and not `SetStateDynamicEntity`, `RemoveRelated`, `SetRelated` or `Execute`). Each message carries its id, name, and whether it belongs to a Custom API.
  - `listMessagesForTable({ table })` and `listTablesForMessage({ messageId })`, each one filtered read of `sdkmessagefilters` returning the filter id with the message or Table. Never read the whole of `sdkmessagefilters`.
  - Plug-in Types, Tables and a Table's Columns come from what is already loaded or from the existing metadata readers (`codegen.ts`, `tableMetadata.ts`). Column metadata `$select` stays on base properties (see the note in project memory; a harness stub does not catch a wrong one).
- Results are cached with TanStack Query for the visit, keyed by Connection.
- Harness: about 170 messages, including a dozen Custom API messages, and filter fixtures for the four seeded Tables.

Acceptance:

- Tests with `createFakeHttp` cover the eligibility filter, paging of the message list, both narrowing reads, and a message with no Table.
- In the harness, a scratch page or story is not needed: unit tests of the hooks and the Query Builder harness page still working are enough. Open `harness-query-builder`, pick a Table and a Column through the pickers, and confirm they behave as before.
- `npm run typecheck`, `npm run lint` and `npm test` pass.

Not verifiable here, for the smoke test in issue 13: the eligibility query and the two filter reads on a large real org, and how unbound Custom API messages appear.

## Comments
