# Power Tools for Power Platform

A browser extension that acts on and explains a Power Platform environment, usually the one already open in the user's tab. This glossary fixes the words used for the extension's own structure and for the platform concepts it touches.

## Extension structure

**Module**:
A top-level grouping in the extension's navigation, owning one or more Areas.
_Avoid_: Tool, feature, plugin, section

**Area**:
A single screen within a Module, and the unit the user navigates to and the extension remembers between sessions.
_Avoid_: Page, screen, tab, view

**Surface**:
One of the three places the Areas render: the popup, the pinned window, or the browser side panel. A Surface changes layout and lifetime, never which Modules and Areas exist.
_Avoid_: Mode, host, view, container

**Utility**:
A one-shot action on a Utilities Area, shown as a card, that acts on the open page or shows its result in a dialog.
_Avoid_: Task, card, shortcut, helper, tool

**Template**:
A user-authored pattern in logic-less, Mustache-style syntax that a generator fills in with a table, its columns, or a choice, so the output matches how the user's codebase is written. It carries a kind (table or choice), a language, settings with defaults, and a filename pattern.
_Avoid_: Code template, blueprint, scaffold, snippet

**Form Preset**:
Saved form values that are applied to a new record of the same Table.
_Avoid_: Template (that is code generation), prefill, snapshot

**Dialect**:
The syntax a generator emits for one place its output will be used: Fetch XML, Web API, C#, JavaScript, or Flow.
_Avoid_: Flavour, target, format, language (language is a property of a Template, not of an output)

**Flow**:
A Power Automate cloud flow, and the Dialect whose output is pasted into one: List rows fields, row bodies, and expressions.
_Avoid_: Automation (that is the wider term), workflow, Logic App

**Workspace**:
A full-window experience for one long-running job: the Data Transporter, the Trace Viewer, the Results Viewer, the Query Builder, Plug-in Registration, Schema Tools, and Security Tools. It opens in its own browser tab, or, when Power Tools is pinned in a window, fills that window in place of the Areas until the user goes back. From the side panel it always opens in a tab, because a Workspace cannot be read at panel width. An Area whose width tier is "workspace" opens one directly when the user selects it in the navigation drawer; the Results Viewer is the exception, launched from the Retrieve Records results footer.
_Avoid_: Tool page, full-page tool, viewer tab, standalone page

**Query**:
A question asked of one Table and the Tables related to it: which Columns, which Records, in what order. Its canonical written form is Fetch XML, and every other Dialect is an output derived from that.
_Avoid_: Fetch, FetchXML (that is the Dialect), search, view, request

**Query Builder**:
The Workspace where a Query is written, as a tree or as Fetch XML, run over a Connection, and its results checked. It reads and never writes.
_Avoid_: FetchXML Builder (that is another product), query designer, advanced find

**Exclude**:
To leave one row of a Query out for a test without deleting it, and **Include** to put it back. An Excluded row travels in the Fetch XML as a comment, because that is the only place the format has for it; the comment is how it is stored, not what it is for.
_Avoid_: Switch off, disable, mute, comment out

**Query Run**:
One execution of a Query over one Connection, and the Records it returned.
_Avoid_: Run on its own (a Bulk Run writes), execution, result

**Stored Query**:
A Query the user keeps under a name in Power Tools, shown as "My queries".
_Avoid_: Saved query (that is the platform's name for a System View), favourite, bookmark

**Comparison**:
The Records of two Query Runs of the same Query, paired by a Match Key and sorted into those only in one, only in the other, and in both with differing values.
_Avoid_: Diff, sync check, Role Compare (that compares Security Roles)

**Match Key**:
What a Comparison pairs Records by: the primary key, or Columns the user chooses when the two Environments do not share GUIDs.
_Avoid_: Join key, identity, alternate key (that is a platform feature a Match Key may happen to use)

**Plug-in Registration**:
The Workspace where a Registration is read and changed over one Connection.
_Avoid_: Plugin Registration Tool, PRT (that is another product), plug-in manager

**Page Context**:
The kind of Power Platform surface the active tab is showing: a model-driven app or a Power Pages portal.
_Avoid_: Host type, app type, site type

**Page Requirement**:
The condition an Area states about the active tab before it will render.
_Avoid_: Gate, guard, precondition

**Area shell**:
The shared chrome every Area renders inside. It owns the one toolbar row, at the top of the Area's own page, and takes named slots: search, filters, actions, and at most one primary action. An Area has nowhere else to put a toolbar. The row is on the page rather than in the app header, because a form control belongs on the page it works on and the header has too little room to hold one without squeezing its labels.
_Avoid_: Toolbar, header, command bar, action bar

**Width tier**:
The width an Area declares it needs: "panel" (the default, which works from about 400px up), "window" (which needs the pinned window or a tab), or "workspace" (the Area is a Workspace). A gate enforces it, the way a Page Requirement is enforced. See ADR 0003.
_Avoid_: Breakpoint, minimum width, size class

**Step explainer**:
The numbered 1-2-3 display an Area shows while it has nothing to show yet. It renders full size on an empty screen and collapses to a "How it works" button after the user's first action. The state follows the work: there is no stored preference.
_Avoid_: Onboarding, tour, wizard, intro

## Reaching an environment

**Environment**:
A Power Platform environment, and the saved record describing how to reach one: its URLs, cloud, and Service Principal.
_Avoid_: Instance, tenant, org

**Service Principal**:
The Entra application registration the extension authenticates as when it talks to an Environment directly instead of through the open tab.
_Avoid_: App registration, client credentials, SPN

**Connection**:
The user's choice of where an Area's requests go: through the active tab, or straight to a saved Environment.
_Avoid_: Mode, endpoint, source

**Page connection**:
A Connection that rides the open tab's own Dataverse session, acting as the signed-in user.

**Environment connection**:
A Connection that goes directly to a saved Environment, authenticated as its Service Principal.

**Page Bridge**:
The extension's foothold inside the open Dynamics tab, giving it that page's own Xrm session.
_Avoid_: Content script, injected script, page script

**Host Access**:
The per-origin browser permission the user grants so the extension may talk to a given environment's host.
_Avoid_: Permission, origin grant, CORS

**Gateway**:
The set of operations an Area calls, bound to the current Connection, so one Area works unchanged against the page or a saved Environment.
_Avoid_: Client, service, API layer, repository

## Platform concepts

**Table**:
A Dataverse table definition and the records in it. Say table in prose and UI; the platform's own `entity` spelling survives only in API and type names, and in the Query Builder's tree and details pane, which show Fetch XML in its own words.
_Avoid_: Entity, object

**Column**:
A single field on a Table. Fetch XML calls it an `attribute`, and the Query Builder's tree and details pane keep that spelling for the same reason they keep `entity`.
_Avoid_: Attribute, field, property

**Choice**:
A Dataverse option set; one of its values is a choice option.
_Avoid_: Option set, picklist, dropdown, enum

**Record**:
A single instance of a Table, identified by a GUID.
_Avoid_: Item, object, entity instance

**System View**:
A Query and its column layout saved in an Environment for everyone who uses a Table.
_Avoid_: Saved query, public view, view on its own when the kind matters

**Personal View**:
A Query and its column layout that one user saved for themselves, visible to them and to whoever they shared it with.
_Avoid_: User query, my view, private view

**Dirty**:
A Column on the open form whose value has changed since the Record was loaded or last saved, so the next save sends it unless the Column's submit mode is never.
_Avoid_: Modified, changed, pending, touched

**Draft**:
A value the user has entered for a Column in Power Tools that has not yet been saved to the Record. A Draft lives in the extension and is written to the server; Dirty belongs to the open form.
_Avoid_: Edit, staged change, pending change, Dirty

**Polymorphic Lookup**:
A Column that may reference Records on more than one Table, implemented underneath as several relationships sharing one lookup Column.
_Avoid_: Multi-table lookup, customer field, generic lookup

**Requirement Level**:
Whether the platform requires a Column to have a value: None, Recommended, or ApplicationRequired.
_Avoid_: Required level, mandatory flag, optionality

**Privilege Depth**:
How far a Security Role's privilege reaches: None, User, BusinessUnit, ParentChild, or Organization. Power Tools writes depth with AddPrivilegesRole, so privileges that were not selected are left untouched.
_Avoid_: Scope, access level, permission level

**Record Set**:
The ordered list of Records loaded from one grid or view that the user steps through without returning to the list. Power Tools rebuilds it by re-running the grid's own query, so the filters and sort the user applied are preserved.
_Avoid_: Result set, list, selection

**Bulk Run**:
A set of changes previewed, confirmed, and then applied one at a time, reporting an outcome per item. A Bulk Run is not a transaction: it can stop part way, and what did not succeed is retried rather than rolled back.
_Avoid_: Batch, job, transaction

**Solution Layer**:
One solution's contribution to a component, ordered so the top layer is the one the platform actually applies.
_Avoid_: Override, customization, layer stack

**Automation**:
Anything the platform runs in response to a change on a Table: plug-in steps, workflows, business rules, business process flows, actions, and cloud flows.
_Avoid_: Process, trigger, logic, side effect

**Plug-in Step**:
A single registered plug-in execution, described by its message, stage, mode, and filtering columns.
_Avoid_: SDK message processing step, registration (that is the whole set), handler

**Registration**:
Everything an Environment has registered for plug-ins: its Packages, Assemblies, Plug-in Types, Plug-in Steps, and Images.
_Avoid_: Plug-in configuration, deployment, registration for a single Plug-in Step

**Register** and **Unregister**:
To add a Package, Assembly, Plug-in Type, Plug-in Step or Image to an Environment's Registration, and to remove one together with everything registered under it.
_Avoid_: Deploy, install, publish; delete for anything that has parts under it

**Run Order**:
The sequence in which the platform runs the Plug-in Steps of one message on one Table: by stage, then synchronous before asynchronous, then by execution order.
_Avoid_: Pipeline order, rank (that is one step's execution order number), priority

**Image**:
A copy of a Record's Columns that the platform hands a Plug-in Step, taken before the operation (a pre-image) or after it (a post-image).
_Avoid_: Snapshot, entity image

**Package**:
A NuGet package registered in an Environment that carries one or more Assemblies, and the unit a new build is uploaded to.
_Avoid_: Nupkg (that is the file it is updated from), bundle, deployment

**Assembly**:
A compiled plug-in library registered in an Environment, on its own or inside a Package, that owns the Plug-in Types the platform can run.
_Avoid_: DLL, library

**Plug-in Type**:
A class inside an Assembly that a Plug-in Step is registered against.
_Avoid_: Class, handler, type, plug-in on its own

**Trace Log**:
One execution record the platform writes while plug-in tracing is on.
_Avoid_: Telemetry, diagnostic, log entry

**Environment Variable**:
A Dataverse configuration value with a definition (schema name, type, default) and an optional current value.
_Avoid_: Config setting, parameter, app setting

**Security Role**:
A named set of privileges assignable to a user or a team. Dataverse replicates a role into every business unit, so Power Tools lists one row per logical role rather than one per copy, operates on the root copy, and lets the platform carry the change to the inherited copies.
_Avoid_: Permission set, profile, access level

**Impersonation**:
Running the open tab's Dataverse requests as another user, for as long as that tab stays impersonated.
_Avoid_: Sudo, act-as, user switch, spoof

## Transport

**Transport**:
Copying records from one Environment to another.
_Avoid_: Migration, sync, import/export, ETL

**Source** and **Target**:
The Environments a Transport reads from and writes to.
_Avoid_: From/to, origin/destination

**Row**:
One record's worth of data in flight during a Transport, before it is created or updated in the Target.
_Avoid_: Item, entity, payload

**Transport Plan**:
The decision, per Row, to create, update, or skip it in the Target, computed and shown before anything is written.
_Avoid_: Diff, dry run, preview, changeset
