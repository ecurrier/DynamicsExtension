---
status: accepted
---

# Power Tools reads built plug-in files with its own reader

Plug-in Registration needs to know what is inside a `.dll` or `.nupkg` before it is uploaded: which classes are plug-ins, and the assembly's name, version, culture and public key token. Two features depend on it. The update preview tells the user which Plug-in Types a new build adds and removes, and stops an upload that Dataverse would reject because a removed type still has steps. Registering a classic Assembly needs the identity values, and, as far as the documentation shows, the client has to create each Plug-in Type itself. The desktop tool gets all of this from .NET reflection. A browser extension has no .NET.

We write a small reader of our own in TypeScript, from ECMA-335 and Microsoft's PE format documentation: the PE headers, the metadata root and streams, the table stream, and from those the assembly identity and the concrete public classes that implement `Microsoft.Xrm.Sdk.IPlugin` or derive from `System.Activities.CodeActivity`. A `.nupkg` is a ZIP, read with a directory parser and the browser's own `DecompressionStream`. The reader is pure, lives in `src/shared/lib/dotnet/`, and is tested against small fixture assemblies built from sources in the repo.

## Considered options

- **No knowledge of the file**: upload and report whatever Dataverse says. Rejected for phase 2, kept as the phase 1 behaviour. It gives up the preview, which is the one thing this Workspace can do that the desktop tool does not, and it cannot register a classic Assembly at all.
- **A third-party JavaScript reader**: rejected. The only library that reads the metadata tables was weeks old with a single author when we looked (see `.scratch/plugin-registration/research.md`, section 10); the maintained PE libraries stop at the headers. The part we need is a few hundred lines against a stable, published format.
- **Reading the file on a server**: rejected. Power Tools transmits nothing to a server of its own (`PRIVACY.md`), and a customer's plug-in binary is the last thing to start with.
- **Asking the user to type the class names**: rejected. It turns the preview into a form and invites the mistake the preview exists to prevent.

## Consequences

The reader sees one file at a time. A class whose base class lives in another assembly is only a name to it, so such a class is reported as "not determined" unless the base is a known Dataverse type; inside a Package the other assemblies in the same `.nupkg` are read too. The Workspace never guesses.

Nothing is ported from the desktop tool or from XrmToolBox plug-ins, which are GPL; implementers do not read them. The references are ECMA-335 (6th edition, Partition II) and learn.microsoft.com.

The reader must stay out of the page and background bundles, so it is imported by its own path and is not re-exported from the `@/shared/lib` barrel, as the Fetch XML core is not.

If Dataverse turns out to create Plug-in Types for a classic Assembly by itself, the reader is still needed for the preview and the identity values; only the client-side creation of Plug-in Types goes away.
