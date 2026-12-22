# The built-file reader

Status: ready-for-agent
Type: task
Phase: 2
Blocked by: 13

See `../spec.md`, decision 33 and "Architecture > Built-file reader". ADR 0005. The byte layouts, table columns and coded index tags are in `../research.md`, section 10; check anything you rely on against ECMA-335 6th edition, Partition II, which is the authority.

Do not read or port code from the Plug-in Registration Tool, XrmToolBox plug-ins, or any GPL project. Microsoft's `System.Reflection.Metadata` source is MIT and may be consulted for behaviour, not copied.

Pure logic in `src/shared/lib/dotnet/`, with a barrel and colocated tests, imported from `@/shared/lib/dotnet` and not re-exported from the `@/shared/lib` barrel. Nothing in the page bundle, the background, or the Gateway operations may import it. It takes bytes and returns data; it never throws on a bad file, it returns an error that says what was wrong.

- PE: the DOS header, the PE signature, PE32 and PE32+, the section table, RVA to file offset, the CLI header.
- Metadata: the root, the stream headers, the `#Strings`, `#Blob` and `#GUID` heaps, and the `#~` table stream: heap index sizes, the present-table bitmap, row counts, and the row size of every table up to the last one read. Reject the unoptimised `#-` stream with a clear error.
- Tables read: Module, TypeRef, TypeDef, InterfaceImpl, TypeSpec (only far enough to find the generic type a base or interface instantiates), Assembly, AssemblyRef, NestedClass.
- `readAssembly(bytes)` returns:
  - the identity: name, the four version parts, culture ("neutral" when empty), and the public key token (the last eight bytes of the SHA-1 of the public key, reversed, lower-case hex; none when the key is empty). SHA-1 comes from Web Crypto, which is available in the browser and in node's test environment, so this part is async.
  - every type with its full name (nested types as `Outer+Inner`), whether it is public, abstract or an interface, its base type, and the interfaces it declares.
  - the plug-in classes: concrete, public, not an interface, reaching `Microsoft.Xrm.Sdk.IPlugin` by a declared interface on the class or on a base class in the same file, or reaching `System.Activities.CodeActivity` (or its generic form) through base classes. Each is marked plug-in or workflow activity.
  - the classes that could not be decided, because the chain leaves the file before reaching a known type, each with the name of the base that could not be followed.
- `readPackageAssemblies(bytes)`: uses `src/shared/lib/nupkg/` (issue 11) to read every `.dll` under `lib/`, and resolves a base class that lives in another assembly of the same Package before giving up on it.
- Fixtures: sources under `dev/fixtures/dotnet/` and the built `.dll` and `.nupkg` files committed beside the tests, with a short README giving the one command that rebuilds them (`dotnet build`; the .NET SDK is installed on the development machine). The fixtures cover: a class implementing `IPlugin` directly; one deriving from a `PluginBase` in the same assembly; an abstract base; a nested plug-in class; a `CodeActivity`; a class whose base is in another assembly; a signed and an unsigned assembly; a Package with two assemblies where one holds the base class. Reference `Microsoft.CrmSdk.CoreAssemblies` and `System.Activities` from NuGet for the build only; do not commit them.

Acceptance:

- Unit tests read every fixture and assert the identity, the plug-in classes, the workflow activity, and the undecided class with its base named.
- The public key token of the signed fixture matches what `sn -T` or the `dotnet` tooling reports, recorded in the fixture README.
- A truncated file, a native DLL with no CLI header, and a text file each return an error, not an exception.
- `npm run build` shows the reader is in the Plug-in Registration chunk only: check that `page.js` and `background.js` do not grow.
- `npm run typecheck`, `npm run lint` and `npm test` pass.

## Comments
