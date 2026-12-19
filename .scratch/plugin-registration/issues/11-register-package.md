# Register a Package

Status: ready-for-agent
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
