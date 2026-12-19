# Plug-in registration over the Dataverse Web API: research

Researched 2026-12-18. Every claim is tagged:

- **VERIFIED** `[key]`: stated by the linked primary source (link definitions at the end).
- **UNVERIFIED**: not stated by any primary source found; the reason and any indirect evidence are given.

Source classes used: Microsoft Learn (docs and table reference), Microsoft-owned MIT repositories on GitHub (sample scripts and shipped solution files), Chrome for Developers, MDN, WHATWG/WICG specs and explainers, Chromium issue tracker and Chromium source at tag 159.0.8154.113, ECMA-335 6th edition. No GPL code was read.

Evidence from a Microsoft sample script or from Chromium source is a fact about that code, not a documented contract. It is marked "(sample)" or "(source)" where that distinction matters.

---

## 1. Plug-in packages (`pluginpackage`)

### Server behaviour

- VERIFIED `[build-and-package]`: the .nupkg is stored on the `pluginpackage` row; its contents are held in file storage, not SQL. On upload, every assembly in the package that contains `IPlugin` classes is registered as a `pluginassembly` row associated with the package, and on later updates of the package row the related assemblies are managed by the server.
- UNVERIFIED (no explicit sentence anywhere on Learn): that the server also creates, updates and removes the `plugintype` rows. Indirect evidence that it does:
  - (sample) `[ms-bpa-script]`: a Microsoft script POSTs `pluginpackages` with `name`, `uniquename`, `version`, `content`, then only reads `pluginassemblies` filtered on `_packageid_value` and `plugintypes` filtered on `_pluginassemblyid_value`, and binds a custom API to the type it finds. It never POSTs `pluginassemblies` or `plugintypes`.
  - VERIFIED `[build-and-package]`: registration time scales with the number of `IPlugin` classes (about 15 minutes observed for a thousand types), whichever client is used.
  - VERIFIED `[plugintype-ref]`: `plugintypeexportkey` exists to identify a type that belongs to a package during solution export.
- VERIFIED `[cli-create-package]`: an update is rejected when it removes an assembly, or a type, that is used by a step registration. The steps must be removed first.
- UNVERIFIED: the error code and message of that rejection (the error-code reference has no entry naming packages for this case), and what happens to a removed type that has no steps (belief: the `plugintype` row is deleted silently).
- VERIFIED `[cli-create-package]`: package and assembly version play no part in update behaviour; the assembly version can change freely between updates.
- VERIFIED `[build-and-package]` `[cli-create-package]`: `name` and `version` of the package row cannot be changed after create; trying through the API is an error.
  - Unresolved conflict: (sample) `[ms-bpa-script]` sends `version` together with `content` on PATCH. Whether the server accepts an unchanged value, or a changed one, is untested.
- Deleting a package, conflicting documentation:
  - VERIFIED `[cli-create-package]`: a package cannot be unregistered while any step exists for its assemblies.
  - VERIFIED `[vs-create-package]`: deleting a package deletes its assemblies, types and step registrations.
  - VERIFIED `[error-codes]`: `UnableToDeletePluginAssembly` (0x80081117) exists for deleting an assembly that belongs to a package, so package assemblies are removed through the package, not individually.
- VERIFIED `[pluginassembly-ref]`: relationship `pluginpackage_pluginassembly` cascades delete from package to assembly; the assembly's lookup column is `packageid`, navigation property `PackageId`.

### Columns and API surface

- VERIFIED `[pluginpackage-ref]`: entity set `pluginpackages`; Create, Update, Delete, Upsert, CreateMultiple, UpdateMultiple, SetState are supported; organization-owned.
- VERIFIED `[pluginpackage-ref]`: writable columns of interest: `name` (ApplicationRequired, max 100), `uniquename` (SystemRequired, max 128), `version` (SystemRequired, max 100), `content` (Memo, max 1,073,741,823 characters, no description), `managedidentityid`, `iscustomizable`, `statecode`/`statuscode`. Read-only file columns `package` and `fileid` (MaxSizeInKB 10,485,760), `ismanaged`, `solutionid`.
- UNVERIFIED: that `content` is the base64 of the .nupkg bytes. No description on the column; (sample) `[ms-bpa-script]` sends base64 of the package bytes.

### Constraints

- UNVERIFIED (no documented rule): `name`/`uniquename` must be `<publisher prefix>_<nuspec id>` and `version` must equal the nuspec version. Evidence: the Visual Studio tooling reports registering `sample_<PackageId>` `[vs-create-package]`; (sample) `[ms-bpa-script]` builds `name` and `uniquename` as `<prefix>_<package id>` and takes `version` from the nuspec.
- UNVERIFIED: any size limit for the package. Only the per-assembly limit of 16 MB is documented `[build-and-package]`.
- VERIFIED `[build-and-package]`: assemblies inside a package need not be signed. If any assembly is signed, everything it depends on must be signed too, otherwise loading fails.
- VERIFIED `[build-and-package]`: packages cannot contain custom workflow activities, are not supported on-premises, and cannot reference unmanaged code.
- VERIFIED `[build-and-package]`: every custom assembly in the package must come from an SDK-style project; the generated project targets `net462`.
- VERIFIED `[supported-customizations]`: plug-in and workflow assemblies must target .NET Framework 4.6.2 through 4.8.
- VERIFIED `[cli-create-package]`: the Plug-in Registration Tool lets the user pick or create a solution when registering a package. VERIFIED `[compose-http]`: over Web API the equivalent is the `MSCRM.SolutionUniqueName` request header on create. (sample) `[ms-bpa-script]` uses it on the package POST.
- UNVERIFIED: which solution the child assemblies and types of a package land in.

---

## 2. Classic assemblies (`pluginassembly` outside a package)

### Who creates `plugintype` rows

- UNVERIFIED either way. No primary source says whether the server creates `plugintype` rows when a classic `pluginassembly` is created or its content is updated.
  - The one sentence saying classes implementing `IPlugin` or deriving from `CodeActivity` are registered automatically sits in a paragraph describing what the tool does `[register-plug-in]`.
  - VERIFIED `[tutorial-write]` `[tutorial-update]`: in the tool the user selects which plug-ins to register or update, which implies the tool issues the per-type writes.
  - VERIFIED `[legacy-register]`: the legacy SDK documentation lists `PluginType` among the entities a client creates, updates and deletes to register plug-ins, and lists a create privilege for it among those required.
  - VERIFIED `[plugintype-ref]`: `POST /plugintypes` is supported.
  - Belief: the client must create one `plugintype` per class for a classic assembly, and delete rows for classes that disappear.

### `pluginassembly` columns

- VERIFIED `[pluginassembly-ref]`: entity set `pluginassemblies`; Create, Update, Delete, Upsert supported.

| Column | Required | Notes (VERIFIED `[pluginassembly-ref]`) |
| --- | --- | --- |
| `name` | SystemRequired | max 256 |
| `version` | SystemRequired | VersionNumber format, max 48; description says it is obtained by reflection |
| `culture` | SystemRequired | max 32 |
| `publickeytoken` | SystemRequired | max 32; description says it is obtained by reflection |
| `isolationmode` | SystemRequired | 1 None, 2 Sandbox, 3 External |
| `sourcetype` | SystemRequired | 0 Database, 1 Disk, 2 Normal, 3 AzureWebApp, 4 File Store |
| `content` | None | base64 of the assembly bytes |
| `description` | None | max 256 |
| `packageid` | None | lookup to `pluginpackage` |
| `managedidentityid` | None | lookup to `managedidentity` |
| `major`, `minor` | read-only | derived by the server |

- VERIFIED `[register-plug-in]`: for Dataverse always use Sandbox and Database.
- UNVERIFIED: whether the server derives or validates `name`/`version`/`culture`/`publickeytoken` against `content`. The docs attribute the reflection to the registration tool `[workflow-extensions]`. Design assumption: the client must read them from the DLL and send them.
- VERIFIED `[build-and-package]`: a classic assembly must be strong-name signed and at most 16 MB.

### `plugintype` columns

| Column | Required | Notes (VERIFIED `[plugintype-ref]`) |
| --- | --- | --- |
| `typename` | SystemRequired | fully qualified type name, max 256 |
| `friendlyname` | SystemRequired | max 256 |
| `name` | None | max 256 |
| `pluginassemblyid` | None | lookup; navigation property `pluginassemblyid` |
| `description` | None | max 256 |
| `workflowactivitygroupname` | None | max 256 |
| `assemblyname`, `culture`, `publickeytoken`, `version`, `major`, `minor` | read-only | copied from the assembly |
| `isworkflowactivity`, `customworkflowactivityinfo` | read-only | set by the server |

- VERIFIED `[workflow-extensions]` `[tutorial-workflow]`: for workflow activities `name` is the menu entry and `workflowactivitygroupname` the submenu in the process designer; if both are null the activity is not shown. The tool's defaults are `name` = type name, group = `<assembly name> (<version>)`, `friendlyname` = a GUID.
- VERIFIED `[workflow-extensions]`: no steps are registered for workflow activities.
- UNVERIFIED: that `friendlyname` must be unique, and any rule about changing `name`/group after the activity is used.

### Update validation and errors

- VERIFIED `[register-plug-in]` (solution import behaviour): a change to build or revision is an in-place upgrade; a change to major or minor makes a different assembly, and existing steps keep pointing at the old one.
- VERIFIED `[plugin-component]`: after a major or minor version change the assembly cannot be updated in place with the registration tool; it is registered side by side.
- VERIFIED `[workflow-extensions]`: for in-place update change only build and revision; a side-by-side version must keep the same name, public key token and culture.
- VERIFIED `[error-codes]` (name, code and meaning only; the page does not say which operation raises each):

| Error | Code | Meaning |
| --- | --- | --- |
| `InvalidPluginAssemblyContent` | 0x8004418B | assembly lacks the required types, or content cannot be updated |
| `InvalidPluginAssemblyVersion` | 0x8004417B | assembly full names must be unique ignoring build and revision |
| `PluginAssemblyContentSizeExceeded` | 0x8004418F | content larger than the sandbox maximum |
| `InvalidPluginStrongNameRequired` | 0x80081114 | not strong-name signed |
| `PluginAssemblyMustHavePublicKeyToken` | 0x8004416C | missing public key token |
| `InvalidAssemblySourceType` | 0x8004417D | source type not allowed for sandboxed assemblies |
| `InvalidAssemblyProcessorArchitecture` | 0x8004417E | unsupported target platform |
| `InvalidTargetFrameworkVersion` | 0x8004420B | unsupported .NET Framework version |
| `InvalidXrmSdkReference` | 0x8004419B | references a newer Microsoft.Xrm.Sdk than the server |
| `InvalidPluginTypeImplementation` | 0x8004418C | type must implement exactly one of the plug-in or activity base types |
| `PluginTypeMustBeUnique` | 0x8004417C | duplicate `typename` in one assembly |
| `PluginDoesNotImplementCorrectInterface` | 0x8004A200 | type does not implement `IPlugin` |
| `CannotCreatePluginInstance` | 0x8004A201 | abstract type or no supported public constructor |
| `UnableToLoadPluginAssembly` / `UnableToLoadPluginType` | 0x80044191 / 0x80044190 | load failure |
| `ImportNewPluginTypesError` | 0x80048071 | existing types removed; bump major or minor (solution import) |
| `UnableToDeletePluginAssembly` | 0x80081117 | assembly is part of a package |

- UNVERIFIED: that a direct PATCH of `content` with a DLL missing a registered type returns `InvalidPluginAssemblyContent`. The only documented cause of that code concerns solution import with a changed name, version, isolation, token or culture `[invalid-content-ts]`.
- VERIFIED `[register-plug-in]`: an assembly cannot be deleted while steps depend on it; images cannot be removed separately in the tool's sense that they go with their step.
- VERIFIED `[step-ref]` `[plugintype-ref]`: delete cascades assembly → type, and type → step through `eventhandler`; the `plugintypeid` relationship on the step is Restrict.
- VERIFIED `[register-plug-in]`: a classic assembly registered by the tool lands in the Default Solution, and steps are never added to a solution along with their assembly.

---

## 3. Steps (`sdkmessageprocessingstep`)

- VERIFIED `[step-ref]`: entity set `sdkmessageprocessingsteps`; Create, Update, Delete, Upsert; enable/disable is a PATCH of `statecode`/`statuscode`.

### Tool field to column

| Tool field | Column | Facts (VERIFIED `[step-ref]` unless noted) |
| --- | --- | --- |
| Message | `sdkmessageid` | SystemRequired lookup; nav property `sdkmessageid` |
| Primary / Secondary Entity | `sdkmessagefilterid` | optional lookup; nav property `sdkmessagefilterid`; null means all tables that support the message `[register-plug-in]` |
| Event Handler | `eventhandler` | SystemRequired polymorphic lookup to `plugintype` or `serviceendpoint`; nav properties `eventhandler_plugintype`, `eventhandler_serviceendpoint` |
| (legacy) | `plugintypeid` | lookup to `plugintype`, nav property `plugintypeid`; the reference page mis-states its target as `sdkmessagefilter` |
| Step Name | `name` | SystemRequired, max 256 |
| Run in User's Context | `impersonatinguserid` | lookup to `systemuser`; null means calling user; needs System Administrator, System Customizer or the dedicated privilege `[register-plug-in]` |
| Execution Order | `rank` | SystemRequired integer |
| Description | `description` | max 256 |
| Stage | `stage` | 10 Pre-validation, 20 Pre-operation, 40 Post-operation; 30 and the other values are internal; 50 deprecated |
| Execution Mode | `mode` | 0 Synchronous, 1 Asynchronous |
| Deployment | `supporteddeployment` | 0 Server Only, 1 Outlook client only, 2 Both |
| Delete AsyncOperation if successful | `asyncautodelete` | Boolean, default false |
| Filtering Attributes | `filteringattributes` | comma-separated logical names, max 100,000 |
| Unsecure Configuration | `configuration` | string |
| Secure Configuration | `sdkmessageprocessingstepsecureconfigid` | lookup to `sdkmessageprocessingstepsecureconfig`; nav property of the same name |
| Enabled | `statecode` / `statuscode` | 0/1 Enabled, 1/2 Disabled |
| (not in tool) | `iscustomizable`, `ishidden` | managed properties |
| (not in tool) | `canbebypassed`, `enablepluginprofiler`, `invocationsource` (-1 Internal, 0 Parent, 1 Child), `category`, `eventexpander`, `fxexpressionid`, `powerfxruleid`, `canusereadonlyconnection`, `runtimeintegrationproperties` | writable but internal or newer; leave at defaults |

- VERIFIED `[register-plug-in]` `[event-framework]`: asynchronous mode is only valid in Post-operation.
- VERIFIED (sample) `[ms-webhook-script]`: a POST to `sdkmessageprocessingsteps` with `eventhandler_serviceendpoint@odata.bind`, `sdkmessageid@odata.bind`, `sdkmessagefilterid@odata.bind`, `name`, `description`, `stage`, `rank`, `mode`, `supporteddeployment`, optional `filteringattributes`, and no `plugintypeid`.
- UNVERIFIED: for a plug-in step, whether `eventhandler_plugintype@odata.bind` alone is enough or `plugintypeid@odata.bind` must also be sent. No Microsoft sample posts a plug-in step over Web API. The webhook sample shows `plugintypeid` is not required when the handler is an endpoint.
- VERIFIED `[register-plug-in]`: filtering attributes apply to `Update` (and similar) with a primary table set; do not include the primary key column.
- VERIFIED `[multiple-ops]`: filtering attributes also apply to `UpdateMultiple`, matching when any entity in `Targets` contains a listed column.

### Secure configuration

- VERIFIED `[secureconfig-ref]`: separate table, entity set `sdkmessageprocessingstepsecureconfigs`, supports Create/Update/Delete; only writable data column is `secureconfig`; no lookup back to the step and no solution columns.
- VERIFIED `[write-plug-in]`: only system administrators have privilege to read that table.
- VERIFIED `[register-plug-in]`: secure configuration is not exported with a solution.
- VERIFIED (sample) `[ms-coe-script]`: create the secure config row first, then set the step's lookup; if the step already has one, update `secureconfig` on the existing row.
- UNVERIFIED: deep insert of the secure config through the step's navigation property, and whether deleting a step deletes its secure config row (the relationship is Restrict from the config side `[step-ref]`, so the config row probably has to be deleted by the client after the step).
- VERIFIED `[register-web-hook]`: webhook steps take no configuration.

### Which messages and tables allow steps

- VERIFIED `[sdkmessagefilter-ref]`: `sdkmessagefilter` is read-only over the API (Retrieve and RetrieveMultiple only). Columns: `iscustomprocessingstepallowed` (Boolean), `isvisible` (Boolean), `primaryobjecttypecode` and `secondaryobjecttypecode` (EntityName, i.e. logical-name strings), `sdkmessageid` (nav property `sdkmessageid`), `availability` (integer: 0 server, 1 client, 2 both).
- VERIFIED `[sdkmessage-ref]`: `sdkmessage` is read-only over the API; `name`, `isprivate`, `categoryname`, `customizationlevel`; collection navigation property `sdkmessageid_sdkmessagefilter`.
- VERIFIED `[event-framework]`: the documented eligibility query selects `sdkmessages` where `isprivate eq false`, name is not `SetStateDynamicEntity`, `RemoveRelated`, `SetRelated` or `Execute`, and at least one related filter has `iscustomprocessingstepallowed eq true and isvisible eq true`; expanding `sdkmessageid_sdkmessagefilter` with the same filter returns the tables per message.
- VERIFIED `[use-messages]` `[bulk-operations]`: messages valid for one table: `sdkmessagefilters?$select=sdkmessagefilterid&$filter=primaryobjecttypecode eq 'account'&$expand=sdkmessageid($select=name)`. One message and table: add `sdkmessageid/name eq 'Update'`; an empty result means unsupported. `primaryobjecttypecode` filters and returns as a logical name.
- VERIFIED `[use-messages]`: an expanded filter collection pages with an `@odata.nextLink` per message, so the per-table query is the cheaper shape.
- VERIFIED `[event-framework]`: do not register on `Execute`; table-definition operations expose no events; custom actions and custom APIs appear as messages.
- VERIFIED `[bulk-operations]`: `UpsertMultiple` has no filter rows; `CreateMultiple`/`UpdateMultiple` share a merged pipeline with `Create`/`Update`, so registering both can run logic twice.
- UNVERIFIED: how messages with no filter row (global messages, unbound custom APIs) should be offered, and stage limits for `Retrieve`/`RetrieveMultiple`. Only performance guidance against those two exists `[retrieve-guidance]`.
- VERIFIED `[custom-api-tables]` `[custom-api]`: a custom API's `allowedcustomprocessingsteptype` (0 None, 1 Async Only, 2 Sync and Async) decides whether third parties may add steps to its message; it is fixed at create.

---

## 4. Images (`sdkmessageprocessingstepimage`)

- VERIFIED `[image-ref]`: entity set `sdkmessageprocessingstepimages`; Create, Update, Delete supported.

| Column | Required | Notes (VERIFIED `[image-ref]`) |
| --- | --- | --- |
| `sdkmessageprocessingstepid` | None (in metadata) | lookup; nav property `sdkmessageprocessingstepid`; delete cascades from the step |
| `imagetype` | SystemRequired | 0 PreImage, 1 PostImage, 2 Both |
| `name` | SystemRequired | max 256 |
| `entityalias` | SystemRequired | key used in `PreEntityImages`/`PostEntityImages`, max 256 |
| `messagepropertyname` | SystemRequired | name of the request property, max 256 |
| `attributes` | None | comma-separated logical names, max 100,000; empty means all columns |
| `description`, `relatedattributename`, `iscustomizable` | None | |

- VERIFIED `[register-plug-in]`: the documented table of messages that support images and their request property:

| Message | Property |
| --- | --- |
| `Create`, `Update`, `Delete`, `Assign`, `Route` | `Target` |
| `SetState` | `EntityMoniker` |
| `Merge` | `Target` or `SubordinateId` |
| `Send` | `FaxId`, `EmailId` or `TemplateId` |
| `DeliverIncoming`, `DeliverPromote` | `EmailId` |

- VERIFIED `[register-plug-in]`: no pre-image on `Create`; no post-image on `Delete`; post-images only for steps in Post-operation; `Update` in Post-operation can have both.
- VERIFIED `[register-plug-in]`: avoid the all-columns default.
- VERIFIED `[multiple-ops]`: images registered on `CreateMultiple`/`UpdateMultiple` steps are delivered as one collection per target entity.
- UNVERIFIED and conflicting, `messagepropertyname` for a post-image on `Create`:
  - the Learn table says `Target`;
  - a Microsoft-shipped solution file `[ms-nonprofit-step]` has a Post-operation Create step whose post-image uses `Id`;
  - (sample) `[ms-webhook-script]` sends `Target` for post-images on Create and Update.
  - Belief: the registration tool uses `Id` for Create post-images.
- UNVERIFIED: `messagepropertyname` for `CreateMultiple`/`UpdateMultiple` images (belief: `Targets`), images on `Upsert` or `SetStateDynamicEntity`, and when `imagetype` 2 is accepted.
- No further documented table beyond the one above was found.

---

## 5. `plugintypestatistic`

- VERIFIED `[analyze-performance]`: Learn states the statistics feature is no longer operational or supported and should not be used; the section is slated for removal. The replacement is the Plug-ins dashboard of Dataverse analytics in the Power Platform admin center.
- VERIFIED `[analyze-performance]`: when it worked, rows were populated 30 to 60 minutes after execution.
- VERIFIED `[statistic-ref]`: entity set `plugintypestatistics`; Retrieve and RetrieveMultiple only; all columns read-only: `plugintypeid` (nav property `plugintypeid`), `executecount`, `averageexecutetimeinmilliseconds`, `failurecount`, `failurepercent`, `crashcount`, `crashpercent`, `crashcontributionpercent`, `terminatecpucontributionpercent`, `terminatememorycontributionpercent`, `terminatehandlescontributionpercent`, `terminateothercontributionpercent`, `createdon`, `modifiedon`.
- UNVERIFIED: which roles can read it (no privilege matrix on Learn), whether rows still exist or update in current orgs, and what resets them.
- VERIFIED `[logging-tracing]`: the related `plugintracelog` table hides `messageblock`, `configuration` and `secureconfiguration` from users without the System Administrator role (returned as null); the setting is `organization.plugintracelogsetting` (0 Off, 1 Exceptions, 2 All); rows older than 24 hours are bulk-deleted daily.

---

## 6. Solution components

- VERIFIED `[solutioncomponent-ref]`: `componenttype` values: 90 Plugin Type, 91 Plugin Assembly, 92 SDK Message Processing Step, 93 SDK Message Processing Step Image, 95 Service Endpoint.
- VERIFIED `[register-web-hook]`: a webhook is a `serviceendpoint` row (contract 8), hence type 95 by inference.
- VERIFIED `[solutioncomponent-ref]` `[addsolutioncomponent-sdk]`: Plugin Package, Custom API, Custom API Request Parameter and Custom API Response Property have no entry in the `componenttype` choice; the docs acknowledge that newer component types are missing from it and that `AddSolutionComponent` cannot be used without knowing the number.
- VERIFIED `[power-pages-cli]`: the one documented way to get such a number is `solutioncomponentdefinitions?$select=name,solutioncomponenttype` with a filter on `name`.
- UNVERIFIED: other columns of `solutioncomponentdefinitions` (for example a primary-entity column) and whether the number is stable across orgs. Design assumption: look it up per environment.
- VERIFIED `[addsolutioncomponent]`: `AddSolutionComponent` parameters: `ComponentId` (Guid), `ComponentType` (Int32), `SolutionUniqueName` (String), `AddRequiredComponents` (Boolean), `DoNotIncludeSubcomponents` (Boolean, nullable), `IncludedComponentSettingsValues` (Collection of String). It only works for components that already exist.
- VERIFIED `[addsolutioncomponent]` `[compose-http]` `[optional-parameters]`: the preferred route is the `MSCRM.SolutionUniqueName` header on Create, Update, Upsert or Delete. An unknown or invalid solution name is an error; a managed solution name is silently ignored. The component is also in the Default Solution.
- VERIFIED `[addsolutioncomponent-sdk]`: caller needs System Administrator or System Customizer.
- VERIFIED `[removesolutioncomponent]`: `RemoveSolutionComponent` takes `SolutionComponent` (entity), `ComponentType`, `SolutionUniqueName`.
- VERIFIED `[register-plug-in]`: adding an assembly to a solution does not bring its steps; each step is added separately; adding a step whose assembly is missing triggers a required-components prompt in the maker UI.
- VERIFIED `[solutioncomponent-ref]`: `solutioncomponents` supports Retrieve/RetrieveMultiple; read-only columns `objectid`, `componenttype`, `solutionid` (nav property `solutionid`), `rootcomponentbehavior` (0 include subcomponents, 1 do not include, 2 shell only), `rootsolutioncomponentid`, `ismetadata`.
- UNVERIFIED as a documented pattern (columns are verified): solutions containing a step = `solutioncomponents?$filter=objectid eq <step id> and componenttype eq 92&$expand=solutionid($select=uniquename,friendlyname,ismanaged)`.
- VERIFIED `[componentlayer-ref]`: virtual table `msdyn_componentlayers` exposes solution layers with `msdyn_componentid`, `msdyn_solutioncomponentname`, `msdyn_solutionname`, `msdyn_publishername`, `msdyn_order`, `msdyn_componentjson`, `msdyn_changes`.
- UNVERIFIED: the filters `msdyn_componentlayers` and `msdyn_solutioncomponentsummaries` require; the English reference page for the latter is gone.

---

## 7. Managed components

- VERIFIED `[step-ref]`: a step has `ismanaged` (read-only) and the managed properties `iscustomizable` and `ishidden`.
- VERIFIED `[use-managed-properties]`: `SdkMessageProcessingStep.IsCustomizable` and `ServiceEndpoint.IsCustomizable` are listed managed properties; when false on a managed component the component cannot be customized, and it has no effect while the component is unmanaged. Check both `iscustomizable` and `ismanaged`.
- VERIFIED `[iscomponentcustomizable]`: function `IsComponentCustomizable(ComponentId, ComponentType)` answers this server-side.
- VERIFIED `[register-plug-in]`: Microsoft and out-of-box plug-ins and steps can no longer be disabled or unregistered; a support request is required.
- VERIFIED `[solution-concepts]` `[solution-layers]`: editing a managed component creates an unmanaged (active) layer and a dependency that blocks uninstalling the managed solution; the layer is removed with "Remove active customizations", which is irreversible.
- VERIFIED `[removeactivecustomization]`: action `RemoveActiveCustomization(LogicalName, Id)`.
- VERIFIED `[block-unmanaged]`: where the environment blocks unmanaged customizations, edits to managed components are blocked but enabling and disabling components stays allowed.
- VERIFIED `[custom-api]`: for custom APIs, setting Is Customizable to false in a managed solution prevents modification and deletion.
- UNVERIFIED (no step-specific statement on Learn):
  - that disabling or editing a managed step with `iscustomizable` true succeeds and creates an active layer (belief: yes);
  - that `iscustomizable` false blocks enable/disable as well as edits;
  - that a managed step, type or assembly cannot be deleted directly and the exact error (belief: delete is rejected; removal is by solution upgrade or uninstall);
  - whether `RemoveActiveCustomization` accepts `sdkmessageprocessingstep`.

---

## 8. Custom APIs, service endpoints, webhooks, other tool features

### Custom API

- VERIFIED `[customapi-ref]`: `customapis`, user-owned. Key columns: `uniquename` (max 128), `name`, `displayname`, `description`, `bindingtype` (0 Global, 1 Entity, 2 Entity Collection), `boundentitylogicalname`, `isfunction`, `isprivate`, `allowedcustomprocessingsteptype` (0, 1, 2), `executeprivilegename`, `workflowsdkstepenabled`, `plugintypeid` (nav property `PluginTypeId`), `sdkmessageid` (nav property `SdkMessageId`), `iscustomizable`.
- VERIFIED `[customapi-param-ref]` `[customapi-prop-ref]`: `customapirequestparameters` and `customapiresponseproperties`; columns `uniquename`, `name`, `displayname`, `description`, `type`, `logicalentityname`, `customapiid` (nav property `CustomAPIId`), plus `isoptional` on parameters. `type`: 0 Boolean, 1 DateTime, 2 Decimal, 3 Entity, 4 EntityCollection, 5 EntityReference, 6 Float, 7 Integer, 8 Money, 9 Picklist, 10 String, 11 StringArray, 12 Guid.
- VERIFIED `[custom-api-tables]`: immutable after create. API: `uniquename`, `bindingtype`, `boundentitylogicalname`, `isfunction`, `allowedcustomprocessingsteptype`, `workflowsdkstepenabled`. Parameter: `uniquename`, `type`, `isoptional`, `logicalentityname`, `customapiid`. Property: `uniquename`, `type`, `logicalentityname`, `customapiid`. Changing them means delete and re-create, which also deletes parameters and properties `[create-custom-api-prt]`.
- VERIFIED `[custom-api-tables]`: `uniquename` must carry the solution publisher's customization prefix and becomes the name of the message.
- VERIFIED `[custom-api]`: the plug-in type is optional; the main-operation plug-in is set on the custom API row, not as a step, and cannot receive configuration.
- VERIFIED `[create-custom-api-prt]`: the tool's designer does not expose `workflowsdkstepenabled` or the Is Customizable managed property.
- VERIFIED (sample) `[ms-bpa-script]`: POST `customapis` with `PluginTypeId@odata.bind`.

### Service endpoints and webhooks

- VERIFIED `[serviceendpoint-ref]`: `serviceendpoints`; Create/Update/Delete. `contract`: 1 OneWay, 2 Queue, 3 Rest, 4 TwoWay, 5 Topic, 6 Queue (Persistent), 7 Event Hub, 8 Webhook, 9 Event Grid, 10 Managed Data Lake, 11 Container Storage.
- VERIFIED `[serviceendpoint-ref]`: `authtype`: 0 Not Specified, 1 ACS, 2 SAS Key, 3 SAS Token, 4 Webhook Key, 5 Http Header, 6 Http Query String, 7 Connection String, 8 Access Key, 9 Managed Identity. `messageformat`: 1 Binary XML, 2 Json, 3 Text XML. `userclaim`: 1 None, 2 UserId, 3 UserInfo. `namespaceformat`: 1 Namespace Name, 2 Namespace Address. `connectionmode`: 1 Normal, 2 Federated.
- VERIFIED `[serviceendpoint-ref]`: other writable columns: `name`, `description`, `namespaceaddress`, `solutionnamespace` (SystemRequired), `path` (SystemRequired), `url`, `saskeyname`, `saskey`, `sastoken`, `authvalue`, `messagecharset`, `schematype`, `keyvaultreferenceid`, `managedidentityid`, `usekeyvaultconfiguration`, `iscustomizable`. The secrets `saskey`, `sastoken`, `authvalue` cannot be read back; `issaskeyset`, `issastokenset`, `isauthvalueset` tell whether they are set.
- VERIFIED `[register-web-hook]`: webhook auth options are HttpHeader (key/value headers), WebhookKey (query string `code=<value>`), HttpQueryString (key/value query parameters).
- UNVERIFIED: the `authvalue` wire format. (sample) `[ms-webhook-script]` sends, for HttpHeader, an XML string of the shape `<settings><setting name="..." value="..."/></settings>` with `contract` 8, `authtype` 5, `name`, `url`. Formats for WebhookKey and HttpQueryString are undocumented.
- VERIFIED `[azure-walkthrough]`: steps are registered against the endpoint itself (the endpoint is the event handler); endpoints support only ports 80 and 443.
- VERIFIED `[use-webhooks]`: webhook timeout 60 seconds; payloads above 256 KB are truncated with a marker header.
- VERIFIED `[event-hub]`: Event Hub endpoints allow XML or JSON and SAS authorization only.

### Other things the tool registers

- VERIFIED `[ve-providers]` `[ve-sample]`: "Register New Data Provider" writes `entitydataprovider` (plug-in per event plus a data source table) for custom virtual table providers; no steps are registered and the plug-ins run in stage 30.
- VERIFIED `[tutorial-debug]`: "Install Profiler" imports a managed solution named Plug-in Profiler; profiling is started per step.
- VERIFIED `[custom-api]`: the main-operation plug-in of a custom API cannot be profiled through the tool.

---

## 9. Browser: File System Access from an extension page

Stable Chrome on Windows at the time of research: 159 `[chromiumdash]`.

### Availability

- VERIFIED `[fsa-article]` `[mdn-picker]`: `showOpenFilePicker()` needs a secure context and transient user activation.
- UNVERIFIED as documentation: that it works on `chrome-extension://` pages and needs no manifest permission. Evidence: Chromium issues in which extension pages call it successfully, one from an extension with no permissions `[crbug-570122817]` `[crbug-376939529]`.
- VERIFIED `[fs-feature-file]`: `chrome.fileSystem` is restricted to platform apps and a short allowlist; it is not available to ordinary extensions.

### Stored handles

- VERIFIED `[fsa-article]` `[fs-spec]`: `FileSystemFileHandle` is serializable and can be stored in IndexedDB.
- VERIFIED `[fsa-article]` `[mdn-query]` `[mdn-request]`: after retrieval call `queryPermission()`, which usually reports `prompt`, then `requestPermission({ mode: 'read' })`, which needs transient user activation and a window context.
- VERIFIED `[mdn-getfile]`: `getFile()` throws `NotAllowedError` without read permission and `NotFoundError` when the entry is missing.
- VERIFIED `[ext-storage]`: IndexedDB is shared across the extension origin, including the service worker, and survives clearing browsing data.
- VERIFIED `[crbug-588328253]` `[crbug-587468319]`: Chrome 158 shipped a regression where `queryPermission()` on handles stored before 158 never settled; fixed in 158 respins and 159. A timeout around the call is prudent.

### Persistent permissions

- VERIFIED `[persist-blog]`: since Chrome 122, when a site calls `requestPermission()` on a stored handle that was granted in an earlier session, a three-way prompt offers "Allow this time", "Allow on every visit", or "Don't allow". It appears only after all tabs of the origin were closed (a reload does not trigger it). "Allow on every visit" persists until revoked and also covers files picked later. Dismissing or denying more than three times suppresses the prompt. Installed web apps persist automatically.
- UNVERIFIED as documentation: that this applies to extension origins. Evidence:
  - `[crbug-376939529]`: an extension developer reports getting the three-way prompt on an extension page after restart; a Chromium engineer states the permission code special-cases installed web apps but not extensions and that the intended stance toward extensions is unsettled; after the three-dismissal embargo, extension pages have no settings UI to recover.
  - (source) `[fsa-permission-context]`: extended permission is granted through the content setting or an installed web app; nothing grants it to extensions automatically.
  - `[crbug-377384888]`: the prompt can open behind a window created with `chrome.windows.create({ type: 'popup' })` (reproduced on macOS only).
- VERIFIED (source) `[chrome-strings]`: the plain re-prompt asks to allow the site to view and copy the file, with Allow / Don't Allow; without a persistent grant access lasts until all tabs of the origin close.

### Re-reading a rebuilt file

- VERIFIED `[fsa-article]` `[mdn-getfile]`: a `File` obtained from `getFile()` becomes unreadable once the file on disk changes; call `getFile()` again.
- VERIFIED `[fs-issue-59]`: Chromium handles are path-based, so a file deleted and recreated at the same path is the same entry.
- UNVERIFIED (follows from the above, untested): after a compiler replaces the DLL or nupkg, `getFile()` on the stored handle returns the new bytes; behaviour while the file is locked or absent mid-build.

### Observing changes

- VERIFIED `[chromestatus-fso]` `[chrome-133]`: `FileSystemObserver` is enabled by default since Chrome 133 (stable 4 February 2025), desktop only.
- VERIFIED `[mdn-fso]`: it observes both the user-visible file system and OPFS; MDN marks it experimental and non-standard; no Firefox or Safari support.
- VERIFIED `[fso-explainer]`: observing requires read permission on the handle; losing permission produces an `errored` record; changes are only reported while a tab is open; local watching is best-effort and can fail.
- VERIFIED `[fso-blog]`: an `unknown` record means events may have been missed and the page should poll; on Windows, moves between directories are not reported as moves.
- UNVERIFIED: what a single watched file reports when it is replaced by a build on Windows, whether observation continues afterwards, and whether it works on extension pages. Belief: watching the handle and falling back to polling is needed.
- VERIFIED `[mdn-lastmodified]`: the polling fallback is `handle.getFile()` then compare `File.lastModified` (milliseconds, precision depends on the file system) and `size`.

### Popup, side panel, service worker

- VERIFIED `[ext-popup]`: an action popup closes when focus leaves it.
- VERIFIED `[crbug-570122817]`: open macOS bug since Chrome 154 where the popup closes when a file is picked, with `<input type=file>` and `showOpenFilePicker()` alike; drag and drop onto the popup still works.
- VERIFIED (source) `[fsa-permission-context]`: in extension contexts that have no permission request manager (popup, side panel), Chrome 159 auto-grants after the picker instead of prompting. Earlier versions auto-rejected permission UI there `[crbug-40278454]`.
- VERIFIED `[crbug-40237487]`: `requestPermission()` cannot prompt from a service worker or an offscreen document.
- VERIFIED `[mdn-getfile]` `[ext-storage]`: `getFile()` and IndexedDB are available in workers, so a worker can read a stored handle only while permission is already granted.
- UNVERIFIED: side panel behaviour on Windows; no issue or doc found.

### Alternatives

- VERIFIED `[mdn-dnd-handle]`: `DataTransferItem.getAsFileSystemHandle()` yields a handle from a drop; it must be called synchronously in the event handler.
- UNVERIFIED: whether a dropped handle starts with read permission. `<input type="file">` gives a one-shot `File` with no handle (belief, not fetched).

---

## 10. Reading .NET assembly metadata without .NET

All section numbers refer to ECMA-335 6th edition, Partition II, and were checked against the PDF `[ecma-335]`. Table numbers also against `[tableindex]`.

### Path from file bytes to tables

| Step | Section | Facts (VERIFIED `[ecma-335]`) |
| --- | --- | --- |
| DOS header | II.25.2.1 | u4 at 0x3C points to the `PE\0\0` signature |
| PE file header | II.25.2.2 | 20 bytes; NumberOfSections u2 at 2; OptionalHeaderSize u2 at 16 |
| Optional header | II.25.2.3 | data directories start at offset 96 (PE32) |
| Data directories | II.25.2.3.3 | 16 entries of RVA u4 + Size u4; the CLI header is entry 14 (offset 208) |
| Section headers | II.25.3 | 40 bytes each; VirtualSize at 8, VirtualAddress at 12, SizeOfRawData at 16, PointerToRawData at 20 |
| RVA to file offset | II.25 introduction | find the section containing the RVA; offset = PointerToRawData + (RVA - VirtualAddress) |
| CLI header | II.25.3.3 | MetaData RVA and size at offset 8 |
| Metadata root | II.24.2.1 | signature 0x424A5342; version string length at 12, padded to 4; then Flags u2, stream count u2 |
| Stream header | II.24.2.2 | Offset u4 (from metadata root), Size u4, null-terminated name padded to 4 |
| Heaps | II.24.2.3 to II.24.2.5 | `#Strings` null-terminated UTF-8; `#Blob` and `#US` length-prefixed; `#GUID` 16-byte entries |
| Table stream `#~` | II.24.2.6 | HeapSizes u1 at 6 (0x01 strings, 0x02 GUID, 0x04 blob use 4-byte indexes); Valid u8 at 8; Sorted u8 at 16; then one u4 row count per set bit; then table rows in table-number order |

- VERIFIED `[pe-format]`: ECMA assumes PE32 (magic 0x10B). For PE32+ (magic 0x20B) the data directories start at 112 and the CLI header entry is at 224; read the magic and branch.
- VERIFIED `[ecma-335]` II.24.2.4 and II.23.2: blob length and compressed integers: one byte below 0x80; two bytes with top bits `10`; four bytes with top bits `110`; big-endian.
- VERIFIED `[ecma-335]` II.24.2.6: a simple index is 2 bytes when the target table has fewer than 2^16 rows, else 4. A coded index is 2 bytes when the largest target table has fewer than 2^(16 - tag bits) rows, else 4; value = (row << tag bits) | tag.
- VERIFIED `[ecma-335]` II.22: row indexes are 1-based, 0 is null; TypeDef row 1 is the `<Module>` pseudo-type.
- VERIFIED `[srm-reader]` (MIT source, not ECMA): an unoptimised stream named `#-` and the pointer tables may exist in unusual assemblies; `System.Reflection.Metadata` treats their presence in `#~` as invalid, so a reader can reject them.

### Coded index tags (VERIFIED `[ecma-335]` II.24.2.6)

| Coded index | Bits | Tags |
| --- | --- | --- |
| TypeDefOrRef | 2 | TypeDef 0, TypeRef 1, TypeSpec 2 |
| HasConstant | 2 | Field 0, Param 1, Property 2 |
| HasCustomAttribute | 5 | MethodDef 0, Field 1, TypeRef 2, TypeDef 3, Param 4, InterfaceImpl 5, MemberRef 6, Module 7, DeclSecurity 8, Property 9, Event 10, StandAloneSig 11, ModuleRef 12, TypeSpec 13, Assembly 14, AssemblyRef 15, File 16, ExportedType 17, ManifestResource 18, GenericParam 19, GenericParamConstraint 20, MethodSpec 21 |
| HasFieldMarshal | 1 | Field 0, Param 1 |
| HasDeclSecurity | 2 | TypeDef 0, MethodDef 1, Assembly 2 |
| MemberRefParent | 3 | TypeDef 0, TypeRef 1, ModuleRef 2, MethodDef 3, TypeSpec 4 |
| HasSemantics | 1 | Event 0, Property 1 |
| MethodDefOrRef | 1 | MethodDef 0, MemberRef 1 |
| MemberForwarded | 1 | Field 0, MethodDef 1 |
| Implementation | 2 | File 0, AssemblyRef 1, ExportedType 2 |
| CustomAttributeType | 3 | MethodDef 2, MemberRef 3 |
| ResolutionScope | 2 | Module 0, ModuleRef 1, AssemblyRef 2, TypeRef 3 |
| TypeOrMethodDef | 1 | TypeDef 0, MethodDef 1 |

UNVERIFIED: that tag 8 of HasCustomAttribute (printed as "Permission") is the DeclSecurity table; recalled, not confirmed in the text.

### Tables and columns

Legend: u1/u2/u4 fixed width; S, G, B index into `#Strings`, `#GUID`, `#Blob`; T(X) simple index into table X; C(X) coded index X. VERIFIED `[ecma-335]` for every table with a section; the pointer and edit-and-continue tables are not in ECMA and come from `[srm-reader]`.

| No. | Table | Section | Columns |
| --- | --- | --- | --- |
| 0x00 | Module | II.22.30 | Generation u2, Name S, Mvid G, EncId G, EncBaseId G |
| 0x01 | TypeRef | II.22.38 | ResolutionScope C(ResolutionScope), TypeName S, TypeNamespace S |
| 0x02 | TypeDef | II.22.37 | Flags u4, TypeName S, TypeNamespace S, Extends C(TypeDefOrRef), FieldList T(Field), MethodList T(MethodDef) |
| 0x03 | FieldPtr | none | Field T(Field) |
| 0x04 | Field | II.22.15 | Flags u2, Name S, Signature B |
| 0x05 | MethodPtr | none | Method T(MethodDef) |
| 0x06 | MethodDef | II.22.26 | RVA u4, ImplFlags u2, Flags u2, Name S, Signature B, ParamList T(Param) |
| 0x07 | ParamPtr | none | Param T(Param) |
| 0x08 | Param | II.22.33 | Flags u2, Sequence u2, Name S |
| 0x09 | InterfaceImpl | II.22.23 | Class T(TypeDef), Interface C(TypeDefOrRef) |
| 0x0A | MemberRef | II.22.25 | Class C(MemberRefParent), Name S, Signature B |
| 0x0B | Constant | II.22.9 | Type u1, padding u1, Parent C(HasConstant), Value B |
| 0x0C | CustomAttribute | II.22.10 | Parent C(HasCustomAttribute), Type C(CustomAttributeType), Value B |
| 0x0D | FieldMarshal | II.22.17 | Parent C(HasFieldMarshal), NativeType B |
| 0x0E | DeclSecurity | II.22.11 | Action u2, Parent C(HasDeclSecurity), PermissionSet B |
| 0x0F | ClassLayout | II.22.8 | PackingSize u2, ClassSize u4, Parent T(TypeDef) |
| 0x10 | FieldLayout | II.22.16 | Offset u4, Field T(Field) |
| 0x11 | StandAloneSig | II.22.36 | Signature B |
| 0x12 | EventMap | II.22.12 | Parent T(TypeDef), EventList T(Event) |
| 0x13 | EventPtr | none | Event T(Event) |
| 0x14 | Event | II.22.13 | EventFlags u2, Name S, EventType C(TypeDefOrRef) |
| 0x15 | PropertyMap | II.22.35 | Parent T(TypeDef), PropertyList T(Property) |
| 0x16 | PropertyPtr | none | Property T(Property) |
| 0x17 | Property | II.22.34 | Flags u2, Name S, Type B |
| 0x18 | MethodSemantics | II.22.28 | Semantics u2, Method T(MethodDef), Association C(HasSemantics) |
| 0x19 | MethodImpl | II.22.27 | Class T(TypeDef), MethodBody C(MethodDefOrRef), MethodDeclaration C(MethodDefOrRef) |
| 0x1A | ModuleRef | II.22.31 | Name S |
| 0x1B | TypeSpec | II.22.39 | Signature B |
| 0x1C | ImplMap | II.22.22 | MappingFlags u2, MemberForwarded C(MemberForwarded), ImportName S, ImportScope T(ModuleRef) |
| 0x1D | FieldRVA | II.22.18 | RVA u4, Field T(Field) |
| 0x1E | EncLog | none | Token u4, FuncCode u4 |
| 0x1F | EncMap | none | Token u4 |
| 0x20 | Assembly | II.22.2 | HashAlgId u4, MajorVersion u2, MinorVersion u2, BuildNumber u2, RevisionNumber u2, Flags u4, PublicKey B, Name S, Culture S |
| 0x21 | AssemblyProcessor | II.22.4 | Processor u4 |
| 0x22 | AssemblyOS | II.22.3 | OSPlatformID u4, OSMajorVersion u4, OSMinorVersion u4 |
| 0x23 | AssemblyRef | II.22.5 | MajorVersion u2, MinorVersion u2, BuildNumber u2, RevisionNumber u2, Flags u4, PublicKeyOrToken B, Name S, Culture S, HashValue B |
| 0x24 | AssemblyRefProcessor | II.22.7 | Processor u4, AssemblyRef T(AssemblyRef) |
| 0x25 | AssemblyRefOS | II.22.6 | OSPlatformId u4, OSMajorVersion u4, OSMinorVersion u4, AssemblyRef T(AssemblyRef) |
| 0x26 | File | II.22.19 | Flags u4, Name S, HashValue B |
| 0x27 | ExportedType | II.22.14 | Flags u4, TypeDefId u4, TypeName S, TypeNamespace S, Implementation C(Implementation) |
| 0x28 | ManifestResource | II.22.24 | Offset u4, Flags u4, Name S, Implementation C(Implementation) |
| 0x29 | NestedClass | II.22.32 | NestedClass T(TypeDef), EnclosingClass T(TypeDef) |
| 0x2A | GenericParam | II.22.20 | Number u2, Flags u2, Owner C(TypeOrMethodDef), Name S |
| 0x2B | MethodSpec | II.22.29 | Method C(MethodDefOrRef), Instantiation B |
| 0x2C | GenericParamConstraint | II.22.21 | Owner T(GenericParam), Constraint C(TypeDefOrRef) |

Row sizes are needed for every present table up to the last one read (NestedClass 0x29 for nested type names; Assembly 0x20 for identity).

### Types, base types, interfaces, identity

- VERIFIED `[ecma-335]` II.22.37, II.22.38, II.22.23: the list of types is the TypeDef table; a type's base is `Extends`, a TypeDefOrRef coded index; implemented interfaces are InterfaceImpl rows (Class, Interface), sorted by Class; referenced types in other assemblies are TypeRef rows whose ResolutionScope is an AssemblyRef (or another TypeRef for nested types).
- VERIFIED `[ecma-335]` II.22.23: the spec says "The InterfaceImpl table records the interfaces a type implements explicitly." Interfaces inherited from a base class have no row on the derived type (II.12.1).
- VERIFIED `[ecma-335]` II.23.1.15: TypeAttributes: VisibilityMask 0x7, Public 0x1, NestedPublic 0x2, Interface 0x20, Abstract 0x80, Sealed 0x100.
- VERIFIED `[ecma-335]` II.23.2.14, II.23.2.8: a generic base or interface is a TypeSpec whose blob starts GENERICINST (0x15), then CLASS (0x12) or VALUETYPE (0x11), then a compressed TypeDefOrRef token.
- VERIFIED `[ecma-335]` II.22.2: assembly name, culture (null or empty for neutral), four u2 version parts, and the full public key blob are in the single Assembly row.
- VERIFIED `[ecma-335]` II.6.3 and `[publickeytoken-doc]`: the public key token is the last 8 bytes of the SHA-1 hash of the public key. The byte reversal used when printing it is not in ECMA; it is in the runtime source `[srm-strongname]` and reproduces the well-known `b77a5c561934e089` from the ECMA standard key. An empty key means no token.
- VERIFIED `[iplugin-doc]` `[codeactivity-doc]`: the names to match are `Microsoft.Xrm.Sdk.IPlugin` (assembly Microsoft.Xrm.Sdk) and `System.Activities.CodeActivity` (assembly System.Activities).
- VERIFIED `[write-plug-in]`: the `PluginBase` class generated by `pac plugin init` implements `IPlugin` and lives in the plug-in's own project, so a derived plug-in class has no InterfaceImpl row of its own; the reader must walk `Extends` through TypeDefs of the same module.
- Limits of a single-file reader (VERIFIED by the table design above): a base class in another assembly is only a name, so its interfaces cannot be resolved; treat such types as "unknown" unless the base is a known Dataverse type.
- UNVERIFIED: that the C# compiler emits InterfaceImpl rows for the base interfaces of each declared interface (belief: yes); `CodeActivity<TResult>` appearing as a TypeSpec over ``CodeActivity`1`` (recalled).
- VERIFIED `[error-codes]`: the server-side rule for a valid type names four roots: `Microsoft.Crm.Sdk.IPlugin`, `Microsoft.Xrm.Sdk.IPlugin`, `System.Activities.Activity`, `System.Workflow.ComponentModel.Activity`; abstract types and types without a supported public constructor are rejected.

### NuGet package

- VERIFIED `[nuget-what]` `[nuget-create]`: a .nupkg is a ZIP archive; assemblies sit under `lib/<tfm>/`; the `.nuspec` is in the package root.
- VERIFIED `[nuspec-ref]`: `<id>` and `<version>` are required elements under `<metadata>`; the id is case-insensitive.
- UNVERIFIED: that Dataverse expects `lib/net462/` specifically. The generated project targets `net462` `[build-and-package]`, so that folder follows from NuGet convention; other supported frameworks would produce `lib/net47x/` or `lib/net48/`.
- VERIFIED `[mdn-decompression]`: `DecompressionStream('deflate-raw')` inflates raw deflate natively, so only the ZIP directory needs parsing. UNVERIFIED (recalled from the ZIP format note): ZIP method 8 is raw deflate, method 0 is stored.

### Libraries

| Library | Licence | State | Reads metadata tables |
| --- | --- | --- | --- |
| `jsilnet` `[jsilnet]` | MIT | first published late 2026, single author, about 50 downloads a week, 2.9 MB, depends on `fflate` and `node-forge` | yes (types, type refs, type specs, assembly refs); browser entry point exists; read API for base and interfaces not confirmed |
| `pe-struct` `[pe-struct]` | MIT | last release 2016, abandoned | claims CLI metadata support |
| `pe-library` `[pe-library]` | MIT | actively maintained, about 12 million downloads a week | no, PE headers and resources only |
| `fflate` | MIT | active | ZIP only |
| `@zip.js/zip.js` | BSD-3-Clause | active | ZIP only |
| `jszip` | MIT or GPL-3.0-or-later | maintained | ZIP only |

No mature permissive JavaScript reader for the metadata tables exists. All library facts are VERIFIED from the npm registry and repositories on the research date.

---

## Things only a real org (or a real extension build) can confirm

Dataverse:

1. Whether POST/PATCH of a classic `pluginassembly` creates or removes `plugintype` rows, or the client must.
2. Whether the server validates `name`, `version`, `culture`, `publickeytoken` against the DLL, and the error when they differ.
3. The exact error (code and message) when a `pluginassembly.content` PATCH drops a type that has steps, and when it drops a type without steps.
4. For `pluginpackage`: that `plugintype` rows appear automatically; how long the POST blocks; the required form of `name`/`uniquename` relative to the publisher prefix and nuspec id; whether `version` must match the nuspec; the error when a PATCH changes `version`; the size limit; the rejection error when a type with steps disappears; whether delete cascades or is refused when steps exist.
5. Which solution a package's assemblies and types land in when the package is created with `MSCRM.SolutionUniqueName`, and the `solutioncomponenttype` number for `pluginpackage` and the custom API tables.
6. Step create payload for a plug-in: `eventhandler_plugintype@odata.bind` alone versus also `plugintypeid@odata.bind`.
7. `messagepropertyname` accepted for a post-image on `Create` (`Id` versus `Target`), for `CreateMultiple`/`UpdateMultiple` images, and whether `imagetype` 2 is accepted where both are valid. Existing image rows in the org show the convention.
8. Secure configuration: whether a System Customizer can create or read `sdkmessageprocessingstepsecureconfig`, whether deep insert works, and whether the row must be deleted separately after the step.
9. Whether `plugintypestatistics` still returns current rows, and who can read it.
10. Managed steps: whether disable, edit and delete are allowed, the errors returned, the effect of `iscustomizable` false, and whether `RemoveActiveCustomization` works for steps.
11. The filters required by `msdyn_componentlayers` and `msdyn_solutioncomponentsummaries`.
12. `authvalue` format for WebhookKey and HttpQueryString endpoints.

Browser:

13. That `showOpenFilePicker()` works on the extension's tab page with no manifest permission.
14. Whether the three-way persistent prompt appears for the extension origin on Windows, whether "Allow on every visit" survives a browser restart and an extension update, and recovery after three dismissals.
15. Whether `getFile()` on a stored handle returns the new bytes after a build replaces the file, and what it throws while the file is locked or missing.
16. What `FileSystemObserver` reports for a single replaced file on Windows and whether it works on extension pages.
17. Popup and side panel behaviour on Windows (popup staying open through the picker; the auto-grant path).

[build-and-package]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/build-and-package
[cli-create-package]: https://learn.microsoft.com/en-us/power-platform/developer/howto/cli-create-package
[vs-create-package]: https://learn.microsoft.com/en-us/power-platform/developer/howto/vs-create-package
[register-plug-in]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/register-plug-in
[tutorial-write]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/tutorial-write-plug-in
[tutorial-update]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/tutorial-update-plug-in
[tutorial-debug]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/tutorial-debug-plug-in
[tutorial-workflow]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/workflow/tutorial-create-workflow-extension
[workflow-extensions]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/workflow/workflow-extensions
[write-plug-in]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/write-plug-in
[legacy-register]: https://learn.microsoft.com/en-us/previous-versions/dynamicscrm-2016/developers-guide/gg309620(v=crm.8)
[supported-customizations]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/supported-customizations
[plugin-component]: https://learn.microsoft.com/en-us/power-platform/alm/plugin-component
[invalid-content-ts]: https://learn.microsoft.com/en-us/troubleshoot/power-platform/dataverse/working-with-solutions/invalidpluginassemblycontent-error-when-importing-solution
[error-codes]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/web-service-error-codes
[event-framework]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/event-framework
[use-messages]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/org-service/use-messages
[bulk-operations]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/bulk-operations
[multiple-ops]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/write-plugin-multiple-operation
[retrieve-guidance]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/best-practices/business-logic/limit-registration-plugins-retrieve-retrievemultiple
[analyze-performance]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/analyze-performance
[logging-tracing]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/logging-tracing
[compose-http]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/compose-http-requests-handle-errors
[optional-parameters]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/optional-parameters
[pluginpackage-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/pluginpackage
[pluginassembly-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/pluginassembly
[plugintype-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/plugintype
[step-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/sdkmessageprocessingstep
[image-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/sdkmessageprocessingstepimage
[secureconfig-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/sdkmessageprocessingstepsecureconfig
[sdkmessagefilter-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/sdkmessagefilter
[sdkmessage-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/sdkmessage
[statistic-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/plugintypestatistic
[solutioncomponent-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/solutioncomponent
[componentlayer-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/msdyn_componentlayer
[customapi-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/customapi
[customapi-param-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/customapirequestparameter
[customapi-prop-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/customapiresponseproperty
[serviceendpoint-ref]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/serviceendpoint
[addsolutioncomponent]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/addsolutioncomponent
[addsolutioncomponent-sdk]: https://learn.microsoft.com/en-us/dotnet/api/microsoft.crm.sdk.messages.addsolutioncomponentrequest?view=dataverse-sdk-latest
[removesolutioncomponent]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/removesolutioncomponent
[removeactivecustomization]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/removeactivecustomization
[iscomponentcustomizable]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/iscomponentcustomizable
[power-pages-cli]: https://learn.microsoft.com/en-us/power-pages/configure/power-platform-cli-solution-management
[use-managed-properties]: https://learn.microsoft.com/en-us/power-platform/alm/use-managed-properties
[solution-concepts]: https://learn.microsoft.com/en-us/power-platform/alm/solution-concepts-alm
[solution-layers]: https://learn.microsoft.com/en-us/power-apps/maker/data-platform/solution-layers
[block-unmanaged]: https://learn.microsoft.com/en-us/power-platform/alm/block-unmanaged-customizations
[custom-api]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/custom-api
[custom-api-tables]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/custom-api-tables
[create-custom-api-prt]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/create-custom-api-prt
[register-web-hook]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/register-web-hook
[use-webhooks]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/use-webhooks
[azure-walkthrough]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/walkthrough-register-azure-aware-plug-in-using-plug-in-registration-tool
[event-hub]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/work-event-data-azure-event-hub-solution
[ve-providers]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/virtual-entities/custom-ve-data-providers
[ve-sample]: https://learn.microsoft.com/en-us/power-apps/developer/data-platform/virtual-entities/sample-ve-provider-crud-operations
[ms-bpa-script]: https://github.com/microsoft/copilot-agentic-business-process/blob/main/core/plugins/business-process-api/scripts/register-business-process-api.ps1
[ms-webhook-script]: https://github.com/microsoft/Dataverse/blob/main/Public/New-PSDVTableWebHook.ps1
[ms-coe-script]: https://github.com/microsoft/coe-alm-accelerator-templates/blob/main/PowerShell/sdk-message-helper.ps1
[ms-nonprofit-step]: https://github.com/microsoft/Nonprofits/blob/281bf4bb354be61602d0f368df628a98ff158243/VolunteerManagement/VolunteerManagement/Solution/SdkMessageProcessingSteps/%7B659e5220-eae9-430a-b1a0-75f423107a4a%7D.xml
[chromiumdash]: https://chromiumdash.appspot.com/fetch_releases?channel=Stable&platform=Windows&num=3
[fsa-article]: https://developer.chrome.com/docs/capabilities/web-apis/file-system-access
[persist-blog]: https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api
[fso-blog]: https://developer.chrome.com/blog/file-system-observer
[chrome-133]: https://developer.chrome.com/release-notes/133
[chromestatus-fso]: https://chromestatus.com/feature/4622243656630272
[fso-explainer]: https://github.com/whatwg/fs/blob/main/proposals/FileSystemObserver.md
[fs-spec]: https://fs.spec.whatwg.org/
[fs-issue-59]: https://github.com/whatwg/fs/issues/59
[mdn-picker]: https://developer.mozilla.org/en-US/docs/Web/API/Window/showOpenFilePicker
[mdn-query]: https://developer.mozilla.org/en-US/docs/Web/API/FileSystemHandle/queryPermission
[mdn-request]: https://developer.mozilla.org/en-US/docs/Web/API/FileSystemHandle/requestPermission
[mdn-getfile]: https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/getFile
[mdn-fso]: https://developer.mozilla.org/en-US/docs/Web/API/FileSystemObserver
[mdn-lastmodified]: https://developer.mozilla.org/en-US/docs/Web/API/File/lastModified
[mdn-dnd-handle]: https://developer.mozilla.org/en-US/docs/Web/API/DataTransferItem/getAsFileSystemHandle
[mdn-decompression]: https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream/DecompressionStream
[ext-storage]: https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies
[ext-popup]: https://developer.chrome.com/docs/extensions/develop/ui/add-popup
[fs-feature-file]: https://raw.githubusercontent.com/chromium/chromium/main/extensions/common/api/_permission_features.json
[fsa-permission-context]: https://raw.githubusercontent.com/chromium/chromium/159.0.8154.113/chrome/browser/file_system_access/chrome_file_system_access_permission_context.cc
[chrome-strings]: https://raw.githubusercontent.com/chromium/chromium/159.0.8154.113/chrome/app/generated_resources.grd
[crbug-376939529]: https://issues.chromium.org/issues/376939529
[crbug-377384888]: https://issues.chromium.org/issues/377384888
[crbug-570122817]: https://issues.chromium.org/issues/570122817
[crbug-588328253]: https://issues.chromium.org/issues/588328253
[crbug-587468319]: https://issues.chromium.org/issues/587468319
[crbug-40278454]: https://issues.chromium.org/issues/40278454
[crbug-40237487]: https://issues.chromium.org/issues/40237487
[ecma-335]: https://ecma-international.org/wp-content/uploads/ECMA-335_6th_edition_june_2012.pdf
[tableindex]: https://learn.microsoft.com/en-us/dotnet/api/system.reflection.metadata.ecma335.tableindex
[pe-format]: https://learn.microsoft.com/en-us/windows/win32/debug/pe-format
[srm-reader]: https://github.com/dotnet/runtime/blob/main/src/libraries/System.Reflection.Metadata/src/System/Reflection/Metadata/MetadataReader.cs
[srm-strongname]: https://github.com/dotnet/runtime/blob/main/src/libraries/System.Private.CoreLib/src/System/Reflection/AssemblyNameHelpers.StrongName.cs
[publickeytoken-doc]: https://learn.microsoft.com/en-us/dotnet/api/system.reflection.assemblyname.getpublickeytoken
[iplugin-doc]: https://learn.microsoft.com/en-us/dotnet/api/microsoft.xrm.sdk.iplugin
[codeactivity-doc]: https://learn.microsoft.com/en-us/dotnet/api/system.activities.codeactivity
[nuget-what]: https://learn.microsoft.com/en-us/nuget/what-is-nuget
[nuget-create]: https://learn.microsoft.com/en-us/nuget/create-packages/creating-a-package
[nuspec-ref]: https://learn.microsoft.com/en-us/nuget/reference/nuspec
[jsilnet]: https://github.com/Th3C0D3R/jsILNET
[pe-struct]: https://github.com/anders-liu/pe-struct
[pe-library]: https://github.com/jet2jet/pe-library-js
