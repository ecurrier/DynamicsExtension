# Messages, Tables and the shared searchable picker

Status: resolved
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

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (196 files, 1916 tests, 55 of them new) and `npm run build` pass. The Query Builder harness page was compared with the build from before the change, and `harness-plugin-registration` was opened on both Connections.

### The shared picker

`import { SearchPicker, type SearchPickerProps } from "@/shared/components"` (`src/shared/components/SearchPicker/`). Options are `SearchPickerOption` from `@/shared/lib`: `{ value, text, secondary?, keys? }`. `text` is what the row and the closed control show, `secondary` is the small second line, and all three are searched. The name is `SearchPickerOption` because `@/shared/components` already exports a `PickerOption` for `MultiSelectPicker`, which is `{ value, label }`; a step form uses both.

Props:

- `label`: the accessible name (`aria-label`). Required, also inside a Fluent `Field`: give it the same text as the Field's label.
- `value: string | null`, `options`, `onPick(value)`. `onPick` is not called for the value that is already chosen. There is no "clear": add an option such as `{ value: "", text: "(none)" }` and map it back, as the Query Builder does with `NOT_SET_OPTION`.
- `text?`: what to show for a `value` that is not among `options` (for example while they load). `placeholder?` (default "(select)"), `disabled?`.
- `appearance?: "field" | "inline"`, default `"field"`.
  - `"field"`: Fluent `Combobox`, medium, outline, a chevron, the full width of its container. This is the control the Query Builder's details pane has always shown, now chosen by a prop.
  - `"inline"`: small, underlined, for a row of text. It takes its width from `fit?: (text) => ({ width, clipped })`, and shows the whole text as a tooltip when `clipped`. Only the Query Builder uses it.
- `listWidth?: "field" | "content"`. `"field"` (the default for a field) makes the list as wide as the control, at least 220px. `"content"` sizes the list by its options, 220px to 420px, which is what the Query Builder passes in both places.
- `monospace?`.

```tsx
<Field label="Message" required>
	<SearchPicker label="Message" value={draft.messageId} options={messageOptions} placeholder="Type to find a message" onPick={setMessage} />
</Field>
```

Inside a `Field` the control gets the Field's `required` and `aria-invalid`, and the label's `for` points at it. Behaviour is as the Query Builder's decision 28: it opens on focus or click, filters as the user types, ranks names that start with the text first, highlights the match, renders at most 50 options and then says "N more. Type more to find them.", keeps the current value in the list, and Escape or leaving restores the value. Arrow keys and Enter pick; Tab does not.

The Query Builder now uses `QuerySearchPicker` (`src/query-builder/editors/QuerySearchPicker.tsx`), a wrapper that keeps the `kind` prop and supplies `appearance` from `useInPane()`, `listWidth="content"`, `monospace` and `fit` from its own `CONTROL_SIZES` and `fittedControl`. Those stay in the Query Builder.

### Operations

In `pluginRegistrationOperations(http)`, types in `src/shared/types/pluginRegistration.ts`:

- `listMessages(): Promise<StepMessage[]>`, each `{ id, name, isCustomApi }`, sorted by name.
- `listMessagesForTable({ table }): Promise<TableMessage[]>`, each `{ id, name, filterId }`, sorted by name. `id` is the message id, the same id `listMessages` gives.
- `listTablesForMessage({ messageId }): Promise<MessageTables>`: `{ tables: { table, filterId }[], allowsNoTable, noTableFilterId }`. `tables` is sorted by logical name. `noTableFilterId` is the id of the filter whose Table is `none`, or `null` when the message has no filter.

Commands `pluginRegistration.listMessages`, `.listMessagesForTable`, `.listTablesForMessage`, all `kind: "query"` with stale time `Infinity`. `listMessages` has 90 seconds; the other two the default 30.

The requests:

- `sdkmessages?$select=sdkmessageid,name&$filter=isprivate eq false and (name ne 'SetStateDynamicEntity' and name ne 'RemoveRelated' and name ne 'SetRelated' and name ne 'Execute')&$expand=sdkmessageid_sdkmessagefilter($select=sdkmessagefilterid;$filter=iscustomprocessingstepallowed eq true and isvisible eq true;$top=1)`, every page. A message is kept when a filter came back, or when it belongs to a Custom API that allows steps.
- `customapis?$select=uniquename,allowedcustomprocessingsteptype`, every page, best effort: when it fails no message is marked and only messages with a filter are kept.
- `sdkmessagefilters?$select=sdkmessagefilterid,secondaryobjecttypecode,_sdkmessageid_value&$filter=primaryobjecttypecode eq '<table>' and iscustomprocessingstepallowed eq true and isvisible eq true&$expand=sdkmessageid($select=name,isprivate)`. Private messages and the four excluded names are dropped in memory.
- `sdkmessagefilters?$select=sdkmessagefilterid,primaryobjecttypecode,secondaryobjecttypecode&$filter=_sdkmessageid_value eq <id> and iscustomprocessingstepallowed eq true and isvisible eq true`.

### Hooks

From `@/plugin-registration/hooks`. Each is a TanStack query keyed through `gateway.key(...)`, so another Connection has its own entry, with `staleTime` and `gcTime` of `Infinity` and no retry: one read for each Connection for the visit, also when the modal is closed and opened again.

- `useStepMessages(connection)`: `data` is `StepMessage[]`.
- `useMessagesForTable(connection, table)`: `table` is a logical name or `null`; with `null` nothing is read.
- `useTablesForMessage(connection, messageId)`: the same with a message id.
- `useTableColumns(connection, table)`: `data` is `QueryColumn[]` of one Table, read with the existing `query.getTable` (which uses `codegen.getTableModel`, base `$select` and typed casts). No new metadata read was written. A Column whose `attributeOf` is not null is a derived name Column (`primarycontactidname`); the Query Builder leaves those out of its pickers, and the modal should too.
- `useRegistrationTables(connection)`: the `query.listTables` query that `useTableNames` is built on, `data` is `QueryTableSummary[]` (`logicalName`, `displayName`). `useTableNames(connection)` still gives the map.
- The query builders behind them (`stepMessagesQuery(gateway)`, `messagesForTableQuery`, `tablesForMessageQuery`, `tableColumnsQuery`) are exported for `queryClient.fetchQuery` and for tests.

How the options are obtained:

- Message: `useStepMessages`, narrowed to the ids in `useMessagesForTable` once a Table is chosen. `{ value: id, text: name, secondary: isCustomApi ? "Custom API" : undefined }`.
- Primary table: with a message chosen, `useTablesForMessage(...).tables`, with the display name from `useTableNames` as `secondary`, and "(none)" when `allowsNoTable`. With no message chosen, `useRegistrationTables`.
- The filter to bind a step to: `filterId` of the chosen Table from `useTablesForMessage`, or `noTableFilterId`, or nothing.
- Filtering Columns and Image Columns: `useTableColumns` into `MultiSelectPicker` options.
- Plug-in Type: the Registration that is already loaded.
- An existing step carries the message name and the Table, not their ids. Find the message by name in `useStepMessages`.

### Harness

`dev/harness/chrome-shim.js`, and a paragraph in `dev/harness/README.md`.

- 182 messages from `listMessages`: 170 with real Dataverse names and twelve Custom API messages: `contoso_CalculateCreditScore` (account), `contoso_CloseOpportunityAsWon` (opportunity), `contoso_MergeDuplicateContacts` (contact), `contoso_RecalculateOrderTotals` and `contoso_SendOrderConfirmation` (salesorder), `contoso_GetExchangeRate`, `contoso_SyncToErp`, `contoso_ValidateAddress` and `fabrikam_SyncOrders` (a `none` filter), `contoso_ImportPriceList`, `contoso_NotifyWarehouse` and `fabrikam_GetShippingQuote` (no filter).
- Message ids are `00000000-0000-4000-8000-000000030000` upward in seed order. Filter ids start at `...000000040000`, ten apart for each message and one for each of its Tables, so `Create` (the 47th message) has `...040460` to `...040463` for account, contact, opportunity and salesorder.
- account and contact support 22 messages each, opportunity and salesorder 28 each. 34 of the platform's messages have filters on the four Tables; the other 136 have one `none` filter and so `allowsNoTable`.
- Seeded and never offered: `Execute`, `SetStateDynamicEntity`, `RemoveRelated`, `SetRelated`, the private `RetrieveTimelineWallRecords`, `RetrieveEntity` and `RetrieveAttribute` (a filter that does not allow steps, or is not visible), `UpsertMultiple` (no filter), and the Custom API `contoso_InternalRecalculate` (allows no steps).
- The `sdkmessages` route answers in pages of 100. The `sdkmessagefilters` route answers 400 unless the request names one Table or one message.
- salesorder ("Order") and opportunity ("Opportunity") are now in the Table list with Columns and relationships, and no Records. account gained `creditlimit` and `creditonhold` and contact `telephone1`, so every filtering Column and Image Column of a seeded step exists in its Table. These fixtures are shared with the Query Builder, Data Transporter and Investigate pages, which now list the two Tables.
- `pluginRegistration.harness.test.ts` checks the stubs against the real operations over the routes for all of this.

### Decisions the issue did not dictate

- **The ranking logic is in `src/shared/lib/pickerSearch.ts`, not in the component's folder.** The Query Builder's pure code uses it too (the Fetch XML completion filter and the option builders in `lib`), and importing the component barrel into those tests costs about five seconds a file. It follows `bulkRun` and `controlState`: logic in `@/shared/lib`, component in `@/shared/components`. Its tests moved with it.
- **The list of a form field is as wide as the field**, which is Fluent's own default; the Query Builder keeps its content-sized list through `listWidth="content"`.
- **A Custom API that allows no steps is not offered because of its Custom API alone.** The brief said to read `uniquename` only and keep every Custom API message. `allowedcustomprocessingsteptype` is read as well, because its default is None and most Custom APIs would otherwise be offered and then refused. A message with a filter is kept whatever the Custom API says, and is still marked.
- **The brief's query shape was kept**, not the documented one. The documented query filters with `sdkmessageid_sdkmessagefilter/any(...)`, which would drop a Custom API message that has no filter. If `$top` inside `$expand` misbehaves on a real org, that documented `$filter` without the `$expand` is the fallback for messages with filters.
- **Both narrowing reads ask only for filters that allow custom steps and are visible**, and a Table or message is given once, with the filter that has no secondary Table when there is one (decision 22).
- **`allowsNoTable` is narrow**, as the brief defined it: a `none` filter, or no filter. The platform documents that any step may have no filter, which means every Table that supports the message; the flag does not say that.
- **`gcTime: Infinity`** on these queries, so "for the visit" holds while the modal is closed.
- **The component test runs in happy-dom** and starts with the `// @vitest-environment happy-dom` line, as `formEvents.test.ts` does. It is the only comment added.

### Not verified

- **The field appearance in a page.** The control itself (medium, outline, chevron, full width) is what the Query Builder's details pane shows, and that was seen. A list as wide as its field (`listWidth="field"`), the picker inside a Fluent `Field`, and the picker inside a dialog have only been exercised by the component test, which cannot measure where the list is placed.
- **Every request against a real org**, for issue 13: `$top` and `$filter` inside the `$expand` on `sdkmessages`; how many public messages come back and how long it takes; `customapis` with `allowedcustomprocessingsteptype`, and that a Custom API's `uniquename` is exactly its message name; whether a global message or an unbound Custom API has a `none` filter, an empty one, or none; `_sdkmessageid_value` and `secondaryobjecttypecode` in `$select` on `sdkmessagefilters`; the size of the answer for `Create` and `Update`.
- **The hooks in a rendered component.** The query builders were run through a `QueryClient` and a `QueryObserver` against the Gateway on both Connections, and the stubs and routes were called by hand in the served harness.
- A screen reader.
