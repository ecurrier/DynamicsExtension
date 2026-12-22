# Register a Package

Status: resolved
Type: task
Phase: 1
Blocked by: 08, 10

See `../spec.md`, decision 32 and "Architecture > Package file reading". Facts in `../research.md`, sections 1 and 10 ("NuGet package").

Before starting, read the `## Comments` sections of issues 08 and 10.

Package file reading, `src/shared/lib/nupkg/`, pure, with a barrel and colocated tests, imported from `@/shared/lib/nupkg` and not re-exported from the `@/shared/lib` barrel:

- Read the ZIP central directory from the file's bytes and list the entries with their compression method, sizes and offsets. Support stored (method 0) and deflate (method 8); refuse anything else, ZIP64 and encrypted archives with a clear error.
- Inflate one entry with `DecompressionStream("deflate-raw")`. No dependency is added.
- `readPackageIdentity(bytes)`: find the `.nuspec` in the archive root and return its `<id>` and `<version>`. Parse the XML with `@lezer/xml`, which is already a dependency, so the tests run in node without `DOMParser`.
- The list of `.dll` entries under `lib/` is returned too; phase 2 uses it.

Register Package:

- A "Register Package" button in the bar opens a modal that asks only for the file: drop it or choose it.
- Once a file is chosen the modal shows the name that will be registered (`<publisher prefix>_<id>`), the version from the `.nuspec`, and the solution from the header with its publisher prefix. With the Default Solution chosen there is no publisher of the user's own to take a prefix from: say so and ask the user to pick a solution in the header first; the Register button stays disabled.
- A name that is already registered in the Environment is caught before upload and offers to open that Package's Update modal instead.
- Operation `registerPackage({ name, version, content })`: a POST to `pluginpackages` with `name` and `uniquename` both set to the name, `version`, and `content` as base64, carrying the solution header. The timeout is generous; the server registers every Plug-in Type before it answers.
- After success, remember the file for the new Package, reload the Registration, expand the new Package and highlight it.
- The platform's message is shown when the create is rejected.

Acceptance:

- Unit tests read a fixture `.nupkg` built in the test from bytes (a stored entry and a deflated entry), return its id and version, and refuse a ZIP64 marker and a file that is not a ZIP.
- In the harness: choosing a `.nupkg` shows the name, version and solution; registering sends one POST with the solution header and the new Package appears, expanded.
- With the Default Solution chosen the modal asks for a solution and cannot register.
- Choosing a file whose name is already registered offers Update instead.
- No console errors. `npm run typecheck`, `npm run lint` and `npm test` pass. Verify in the harness and include a screenshot in your report.

Not verifiable here, for the smoke test in issue 13: the name form and version rule Dataverse accepts, how long the create takes, and which solution the Package's Assemblies and Plug-in Types land in.

## Comments

Resolved 2026-12-19. Built by a worker, reviewed, and re-run by the reviewer. `npm run typecheck`, `npm run lint`, `npm test` (218 files, 2319 tests) and `npm run build` pass. Checked in the harness on the Page connection at 1100px and 720px, and one registration on the Environment connection at 720px.

### The package reader, `src/shared/lib/nupkg/`

Import it only as `@/shared/lib/nupkg`. After the build the reader is in the Plug-in Registration chunk alone, not in `page.js` or `background.js`.

- `readZipEntries(bytes): ZipEntry[]`: `{ name, method, compressedSize, size, crc, headerOffset }`, from the central directory.
- `readZipEntry({ bytes, entry, maxSize }): Promise<Uint8Array>`: one entry, stored or inflated. The declared size is checked against `maxSize` before anything is inflated, the stream is stopped when it gives more than the declared size, and the CRC-32 is checked.
- `readPackageIdentity(bytes): Promise<PackageIdentity>`: `{ id, version, assemblies }`. `assemblies` are the `.dll` entries under `lib/`, in any folder depth and any case.
- `parseNuspec(source)`: the id and version from the XML, with `@lezer/xml`.
- **Error style: every function throws `PackageFileError`**, with a `code` and a `message` that is a sentence for the user. Nothing comes back as an error value.
- The compressed bytes go into the inflater in pieces of 16 KB, because a browser inflates a whole piece at once.
- **Issue 14**: `const { assemblies } = await readPackageIdentity(bytes)`, then `readZipEntry({ bytes, entry, maxSize })` for each. Research records 16 MB as the limit of one Assembly. Issue 14 wants errors as values, so catch `PackageFileError` at the edge of `readPackageAssemblies`.
- `src/shared/lib/xmlReferences.ts` (`decodeXmlReference`) was taken out of `fetchxml/parse.ts`, which now uses it too. Nothing else of Fetch XML is shared.
- `src/test/zipFile.ts` writes a ZIP for tests (`zipFile`, `nuspecOf`), with options for a data descriptor, flags and wrong sizes.

### The operation

`registerPackage({ name, version, content, solution }): Promise<{ id }>`, command `pluginRegistration.registerPackage`, 300 seconds in both places. One `POST pluginpackages?$select=pluginpackageid` with `Prefer: return=representation` and the solution header. The `$select` keeps the platform from sending the whole content back. `isTimeoutError` is new in `dataverse/errors.ts`.

### The modal

- `RegisterPackageDialog.tsx`, `PackageFacts.tsx`, `hooks/useRegisterPackage.ts`, `lib/registerPackage.ts` (`reviewPackage` decides the name, the registered Package, the problem and the plan), and the store's `registerPackageModal` (`{ visit, busy, failure }`).
- The name rules are in `src/shared/lib/pluginRegistration/packageRegister.ts`. One check of 100 characters covers the unique name too, because both columns get the same text.
- `usePackageIdentity(file)` reads the file through TanStack Query. The key is a number for each `File` object, because a `File` in a query key turns into `{}`.
- `useBuiltFile(kind, { initial, onPicked })` takes options now. `openUpdateModal(target, file)` and `openUpdate(target, { file, opener })` carry a file into the Update modal. `rememberFile` in `useRememberedFile.ts` is shared by both modals.

### The reveal of a group (issue 12)

`hooks/useReveal.ts` replaces `useRevealStep.ts` and exports `useRevealStep(gateway)`, unchanged, and `useRevealGroup(gateway)`, which returns `revealGroup({ kind, id }): boolean` for a Package, Assembly or Plug-in Type. It switches to By Assembly, where alone these have rows, opens the group and the groups above it, clears a search or filter that hides it, and then focuses, scrolls to and highlights the row. `false` means that there is no row; an Assembly that is the only one in its Package has none. `revealStep` keeps the grouping, so issue 12 must set By Assembly itself before it reveals the step of a launch.

### Harness

`?registrationFailRegister=1` refuses every Package create. The stub and the route add one Assembly and two Plug-in Types; ids from `...4311`, `...4111` and `...4221`. `dev/harness/README.md` has the paragraph.

### Decisions the issue did not dictate

- **The modal offers the solution picker** when the Default Solution is chosen, without the solutions that have no prefix. The picker stays for the rest of that visit, so a wrong choice can be corrected. Until there is a prefix the first fact is "Package id".
- **A timeout is not called a rejection.** The modal says that Dataverse can still register the Package, and to reload before another try.
- **An unsupported compression method is refused when that entry is read**, not for the whole file. An encrypted, divided or ZIP64 archive is refused at once.
- **The grouping change after a registration is remembered**, as a change by hand is.
- **The bar has two rows below 860px** of list width: the groupings and the search, then Filter, Expand all and Register Package.
- **After the hand-over the focus returns to "Register Package"** when the Update modal closes.

### Not verified

- A real org: the name form, the version rule, `$select` on the create, how long it takes, what happens after a timeout, and the solution of the Assemblies and Plug-in Types.
- A `.nupkg` of a real plug-in project in the page. The reader itself was checked in review on 149 real packages, one from `dotnet pack` and the rest from the local NuGet cache: every id and version matched, and all 453 `.dll` entries inflated with a good CRC.
- The browser's file picker and the permission question of a real file. The remembered file was driven with a handle from the private file system.
- The timeout message and an Environment with no solution to choose, in the page. The timeout check is a unit test; the sentence for no solution has no test.
- The hand-over to a managed Package in the page, and a screen reader.
