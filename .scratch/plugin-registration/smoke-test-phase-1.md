# Plug-in Registration phase 1: smoke test on a real org

**This test writes to a real org. Use a development or trial environment. Never use production.**

This checklist covers what the harness cannot prove. Each step tells you what to do, what to expect, and what to report. "Expect" is what Power Tools is built to expect. Several of these facts are not in Microsoft's documentation, so a different result is useful and is not your mistake.

If a step fails, report it as "Step 7 failed: saw ...". Copy the exact message. Then continue with the next step. Where a later step needs the result, the step says how to go on without it.

The preparation takes about 25 minutes. The steps marked **(quick)** take about 35 minutes. Run them first, in order, and then do the clean-up at the end. The full run takes about two hours, and the optional managed steps (27 and 30) take about 20 minutes more. These times are estimates.

Everything that you register comes from the sample below. No step changes a plug-in or a Table that you already have. Step 13 registers a step of the sample on Account and on Email, and deletes it again.

## Before you start

You need:

- A development or trial environment where you are a system administrator.
- One saved Environment in Power Tools for that same org, with a Service Principal. Its application user must have the System Administrator role. Step 26 changes that role for a short time.
- The .NET SDK, and the Plug-in Registration Tool ("the desktop tool" below).
- Google Chrome, for the extension.

### Prepare the org

In the maker portal (make.powerapps.com):

1. Create a solution with the display name `Smoke Test One` and the name `SmokeTestOne`. Give it a new publisher with the prefix `ptst`.
2. Create a second solution, `Smoke Test Two` with the name `SmokeTestTwo`. Use the same publisher.
3. In Smoke Test One, create a Table with the display name `Smoke Test`. Its logical name must be `ptst_smoketest`, and its primary Column `ptst_name`.
4. Add three text Columns: `ptst_one`, `ptst_two` and `ptst_three`.
5. In Smoke Test One, select **New**, **More**, **Other**, **Custom API**. Set the unique name `ptst_SmokeMessage`, the binding type **Global**, **Is Function** to No, **Is Private** to No, and the allowed custom processing step type **Sync and Async**. Leave the plug-in type empty.
6. Publish all customizations.

### Build the sample

Make an empty folder, for example `C:\smoke`. Open PowerShell in it and run this. It makes two project folders and a signing key.

```powershell
mkdir package, classic
$key = New-Object System.Security.Cryptography.RSACryptoServiceProvider 2048
[IO.File]::WriteAllBytes("$PWD\smoke.snk", $key.ExportCspBlob($true))
```

Save this as `package\Plugins.cs`:

```csharp
using System;
using System.Linq;
using Microsoft.Xrm.Sdk;

#if CLASSIC
namespace PowerToolsSmokeTest.Classic
#else
namespace PowerToolsSmokeTest
#endif
{
    public class TraceFirst : TracePlugin
    {
        public TraceFirst(string unsecure, string secure) : base(unsecure, secure) { }
    }

    public class TraceSecond : TracePlugin
    {
        public TraceSecond(string unsecure, string secure) : base(unsecure, secure) { }
    }

    public abstract class TracePlugin : IPlugin
    {
        private const int Build = 1;

        private readonly string unsecure;
        private readonly string secure;

        protected TracePlugin(string unsecure, string secure)
        {
            this.unsecure = unsecure;
            this.secure = secure;
        }

        public void Execute(IServiceProvider services)
        {
            var trace = (ITracingService)services.GetService(typeof(ITracingService));
            var context = (IPluginExecutionContext)services.GetService(typeof(IPluginExecutionContext));

            trace.Trace("Build {0}", Build);
            trace.Trace("Message {0} of {1}, stage {2}, mode {3}", context.MessageName, context.PrimaryEntityName, context.Stage, context.Mode);
            trace.Trace("User {0}, initiating user {1}", context.UserId, context.InitiatingUserId);
            if (context.InputParameters.Contains("Target") && context.InputParameters["Target"] is Entity target)
            {
                trace.Trace("Target: {0}", Columns(target));
            }
            foreach (var image in context.PreEntityImages)
            {
                trace.Trace("PreImage {0}: {1}", image.Key, Columns(image.Value));
            }
            foreach (var image in context.PostEntityImages)
            {
                trace.Trace("PostImage {0}: {1}", image.Key, Columns(image.Value));
            }
            trace.Trace("Unsecure configuration: {0}", unsecure ?? "(none)");
            trace.Trace("Secure configuration: {0}", secure ?? "(none)");
        }

        private static string Columns(Entity record)
        {
            return string.Join(", ", record.Attributes.Select(column => column.Key + "=" + column.Value).ToArray());
        }
    }
}
```

Save this as `package\PowerToolsSmokeTest.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net462</TargetFramework>
    <AssemblyName>PowerToolsSmokeTest</AssemblyName>
    <PackageId>PowerToolsSmokeTest</PackageId>
    <Version>1.0.0</Version>
    <AssemblyVersion>1.0.0.0</AssemblyVersion>
    <Authors>Smoke test</Authors>
    <Description>Sample plug-ins for the Power Tools smoke test</Description>
    <GeneratePackageOnBuild>true</GeneratePackageOnBuild>
    <SignAssembly>true</SignAssembly>
    <AssemblyOriginatorKeyFile>..\smoke.snk</AssemblyOriginatorKeyFile>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.CrmSdk.CoreAssemblies" Version="9.0.2.*" PrivateAssets="All" />
    <PackageReference Include="Microsoft.NETFramework.ReferenceAssemblies" Version="1.0.*" PrivateAssets="All" />
  </ItemGroup>
  <ItemGroup>
    <EmbeddedResource Include="padding.bin" Condition="Exists('padding.bin')" />
  </ItemGroup>
</Project>
```

Save this as `classic\PowerToolsSmokeTest.Classic.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net462</TargetFramework>
    <AssemblyName>PowerToolsSmokeTest.Classic</AssemblyName>
    <AssemblyVersion>1.0.0.0</AssemblyVersion>
    <DefineConstants>$(DefineConstants);CLASSIC</DefineConstants>
    <SignAssembly>true</SignAssembly>
    <AssemblyOriginatorKeyFile>..\smoke.snk</AssemblyOriginatorKeyFile>
  </PropertyGroup>
  <ItemGroup>
    <Compile Include="..\package\Plugins.cs" />
    <PackageReference Include="Microsoft.CrmSdk.CoreAssemblies" Version="9.0.2.*" PrivateAssets="All" />
    <PackageReference Include="Microsoft.NETFramework.ReferenceAssemblies" Version="1.0.*" PrivateAssets="All" />
  </ItemGroup>
</Project>
```

Build both:

```powershell
dotnet build package -c Release
dotnet build classic -c Release
```

The Package file is `package\bin\Release\PowerToolsSmokeTest.1.0.0.nupkg`. The classic Assembly is `classic\bin\Release\net462\PowerToolsSmokeTest.Classic.dll`.

If you prefer the Power Platform CLI, `pac plugin init` in an empty folder named `PowerToolsSmokeTest` gives an equal project. Replace its class file with `Plugins.cs`. You still need the `classic` project for steps 23 and 24.

### Load the extension

1. In the repository, run `npm run build`.
2. In Chrome, open `chrome://extensions` and turn on Developer mode.
3. Select **Load unpacked**, then select the `.output/chrome-mv3` folder.
4. Sign in to the environment and open a model-driven app. This is "the Dynamics tab" below.
5. If Power Tools asks for site access, allow it.
6. In the popup, open the navigation drawer and select **Plug-ins**, then **Traces**. Write down the value of **Trace logging**, then set it to **All**.

### Run the plug-ins

Several steps tell you to run script R. Open DevTools on the Dynamics tab, open the **Console**, and paste this. It creates one Record of the Smoke Test Table and changes it two times.

```js
smokeId = (await Xrm.WebApi.createRecord("ptst_smoketest", { ptst_name: "Smoke", ptst_one: "a", ptst_two: "a", ptst_three: "a" })).id;
await Xrm.WebApi.updateRecord("ptst_smoketest", smokeId, { ptst_one: "b" });
await Xrm.WebApi.updateRecord("ptst_smoketest", smokeId, { ptst_three: "b" });
```

Read the results in the Trace Viewer. A trace can take some seconds to appear.

## Open and read

### 1. Open the Workspace (quick)

Do:

1. In the popup, open the navigation drawer, then select **Plug-ins**, **Registration**.
2. Close the new tab. Open the side panel and select **Registration** again.
3. In the popup, select **Open in a window** (the pin icon), then select **Registration** in the window.

Expect: The popup and the side panel open Plug-in Registration in a new browser tab. The pinned window shows it in place. The Plug-ins Module holds Registration and Traces, and no Steps or Packages. A known problem can make the breadcrumb in the pinned window show the Area that was open before.

Report: what opened instead, or the error text.

### 2. Read the Registration over the Page connection (quick)

Do:

1. Open the Workspace in a tab, with **Current page** in the Connection picker. Measure the time until the list shows.
2. Connect the desktop tool to the same org. Open one Package or Assembly in both, and compare its Plug-in Types, steps and Images.
3. Select **Expand all**. Then select **Collapse all**, and type one letter in **Search steps**. Note if the page stops for more than a second.
4. Select **By Table**, then **By message**.

Expect: The list opens as closed rows. The two tools show the same Plug-in Types, steps and Images. Power Tools does not show hidden steps, or steps of a service endpoint or webhook. Under **By Table**, each Table has its display name beside its logical name.

Report: the load time, the approximate number of steps, whether step 3 was slow, and each difference from the desktop tool. If the list did not load, copy the text under "Cannot read the Registration". Also report a Table row with the name `none`.

### 3. Read the Registration over the Environment connection (quick)

Do: In the Connection picker, select your saved Environment. Open the same Package or Assembly again.

Expect: The same list as step 2. **New registrations go to** offers the same solutions: the Default Solution and the unmanaged solutions, no managed ones.

Report: the error text, or the differences.

### 4. Look at managed components without changing them

This step reads only. Cancel each modal.

Do:

1. Select **Current page**. Find a managed step (for example one of Microsoft's) and select it. Read the notice and the **In solutions** line. Select **Cancel**.
2. Find a managed classic Assembly. Select **Update**, read the notice, and select **Cancel**.

Expect: The step modal says "This step is managed", or "This step already has an Active layer" if somebody changed it. The Update modal says the same for the Assembly. No text starts with "Solution layers could not be checked".

Report: the notices, the **In solutions** line, and any "could not be checked" or "could not be read" text.

## Register

### 5. Register the Package (quick)

Do:

1. Select **Current page**. In **New registrations go to**, select **Smoke Test One**.
2. Select **Register Package**, then **Choose file**. Select the `.nupkg` file.
3. Read the name, the version and the solution. Select **Register Package** and measure the time.

Expect: The file picker opens. The modal shows the name `ptst_PowerToolsSmokeTest`, the version `1.0.0` and Smoke Test One. The Package appears in the list with one Assembly and the Plug-in Types `TraceFirst` and `TraceSecond`. There is no step yet.

Report: "Dataverse accepted the name ... and the version ...", and the time. If it was refused, copy the full message. Also report a missing Plug-in Type, and whether the abstract class `TracePlugin` shows as one.

If it was refused: register the same file with the desktop tool, in Smoke Test One. Reload the Workspace and continue. Report the name and the version that the desktop tool used.

### 6. Register a step on Update with a PreImage (quick)

Do:

1. On the `TraceFirst` row, select **+ Step**.
2. Select the message `Update` and the Primary table `ptst_smoketest`. Select the filtering columns `ptst_one` and `ptst_two`. Keep PreOperation and Synchronous.
3. Select **+ PreImage**. Give it the Columns `ptst_name` and `ptst_one`.
4. Open **More options**. Type `pt-smoke open` as the unsecure configuration and `pt-smoke secret 1` as the secure configuration.
5. Select **Register step**. Look at the new row, then run script R.
6. Open the step again. Select **⋯**, then **Open traces**.

Expect: The list shows the new step, highlighted, with its switch on. The Trace Viewer opens, filtered to this step. There is one trace, not two: the change of `ptst_three` does not run the step. The trace has the lines `Message Update of ptst_smoketest, stage 20, mode 0`, a `PreImage PreImage:` line with `ptst_name=Smoke` and `ptst_one=a`, and both configurations. It can also have the primary key.

Report: the exact failure text in the modal, the number of traces, and the lines that differ. If the step was refused, also copy the request body and the response from the **Network** tab of the Dynamics tab.

### 7. Register a step on Create with a PostImage (quick)

Do:

1. On the `TraceSecond` row, select **+ Step**. Select `Create`, `ptst_smoketest` and the stage **PostOperation**.
2. Confirm that only **+ PostImage** is offered. Add it with the Columns `ptst_name` and `ptst_one`.
3. Register the step, then run script R. Open the traces of this step.

Expect: The trace has a `PostImage PostImage:` line with `ptst_name=Smoke` and `ptst_one=a`. Power Tools sends the request property `Id` for an Image on `Create`. The documentation is not consistent about it.

Report: whether the platform accepted the Image, and whether the trace has the PostImage line. If the modal says "Not everything was registered", copy the message.

If the Image was refused, or the line is missing: add the same Image with the desktop tool and the entity alias `smokecreate`. Run the script below on the Dynamics tab and send its result. It shows the request property that the desktop tool uses.

```js
(
	await (
		await fetch(
			"/api/data/v9.2/sdkmessageprocessingstepimages?$select=entityalias,imagetype,messagepropertyname&$filter=entityalias eq 'smokecreate' or entityalias eq 'PostImage'"
		)
	).json()
).value;
```

### 8. Find where everything landed (quick)

Do:

1. In the maker portal, open **Smoke Test One**. Look for the Package, the Assembly, the Plug-in Types and the two steps.
2. Open a step in Power Tools and read the **In solution** line.

Expect: Power Tools creates the Package, the steps and the Images in Smoke Test One. Nobody has confirmed yet where the Assembly and the Plug-in Types of a Package go. The line reads "In solution: Smoke Test One".

Report: for each of the Package, the Assembly, the Plug-in Types, the steps and the Images: in Smoke Test One, in the Default Solution only, or not shown. Also report the line.

## Change

### 9. Change a step, and set the fields back

Do:

1. Open the `TraceFirst` step. Change it to PostOperation, Asynchronous, execution order 5. Type a step name and a description. In **Run in user's context**, search for another user and select that user. Turn on **Delete AsyncOperation if StatusCode = Successful**. Save.
2. Select **Reload the Registration** (the arrow in the header). Open the step again and compare it with the desktop tool. Run script R and read the `User` line of the trace.
3. Add a PostImage, change the Columns of the PreImage, and save. Then remove the PostImage and save.
4. Set the fields back: Calling User, no description, no unsecure configuration, the step name empty, PreOperation, Synchronous, execution order 1. Remove both filtering columns. Save.
5. Open the step again. Add `ptst_one` and `ptst_two` as filtering columns, and save.

Expect: Each save closes the modal, and the list and the desktop tool show the same values. In step 2, the trace shows the user that you selected. After step 4, the fields are empty in the desktop tool, and the row has the warning about filtering Columns until step 5.

Report: the save that failed and its full text, or the field that kept its old value.

### 10. Replace and clear a secure configuration (quick)

Do:

1. Open the `TraceFirst` step and **More options**. Confirm that the secure configuration reads `pt-smoke secret 1`. Change it to `pt-smoke secret 2` and save.
2. Run script R and read the trace.
3. Remove the text and save. Run script R again.
4. Run the script below on the Dynamics tab. It shows only the rows of this test.
5. Set the text `pt-smoke secret 3` and save, for step 26.

```js
(await (await fetch("/api/data/v9.2/sdkmessageprocessingstepsecureconfigs?$select=secureconfig")).json()).value.filter((row) =>
	row.secureconfig?.startsWith("pt-smoke")
);
```

Expect: The trace shows `pt-smoke secret 2`, then `(none)`. The script returns an empty list, so no row is left behind.

Report: the configuration line of each trace, and the number of rows that the script returned.

### 11. Find messages and Tables (quick)

Do:

1. On the `TraceFirst` row, select **+ Step**. Measure the time until the Message list is complete. Type `upd`, then `ptst`.
2. Select `Create`, and open the Primary table list.
3. Cancel, and select **+ Step** again. Select the Primary table `ptst_smoketest` first. Open the Message list.
4. Compare the messages of `ptst_smoketest` with those that the desktop tool offers for it. Cancel.

Expect: `Update` is first for `upd`. `ptst_SmokeMessage` is in the list with the mark "Custom API". The Table list holds the Tables that support `Create`. In step 3, the Message list holds only the messages of the Table.

Report: the time, a message or Table that is missing or that should not be there, and whether `ptst_SmokeMessage` has its mark. If the Message list stays empty, copy the response of the `sdkmessages` request from the Network tab of the Dynamics tab.

### 12. Register a step on a message with no Table

Do:

1. On the `TraceSecond` row, select **+ Step**. Select `ptst_SmokeMessage` and the stage PostOperation. Leave the Primary table at `(none)`. Register it.
2. Run the script below on the Dynamics tab. Open the traces of the step.
3. Open the step of step 7 (`Create`). Change its message to `ptst_SmokeMessage` and the Primary table to `(none)`. Remove its Image. Save, open it again, then select **Delete**.

```js
(await fetch("/api/data/v9.2/ptst_SmokeMessage", { method: "POST" })).status;
```

Expect: The row reads "ptst_SmokeMessage of any Table". The script returns 200 or 204, and one trace appears. Both saves succeed, and the delete removes the second step. If `ptst_SmokeMessage` was missing in step 11, do this step with `PublishAll`, and publish in the maker portal in place of the script.

Report: the failure text, the status that the script returned, and whether a trace appeared.

### 13. Images in special cases

Do:

1. Register a `TraceSecond` step on `Update` of `ptst_smoketest`, PostOperation, with a PreImage and **no** Columns. Read the warning. Open the step again, give the Image the Column `ptst_one`, save, remove the Column, and save again. Delete the step.
2. Register a `TraceSecond` step on `Merge` of `account` with a PreImage of the Column `name`. Delete it. Do the same for `Send` of `email` with the Column `subject`. These two messages do not need to run.
3. In the desktop tool, register `TraceSecond` on `Update` of `ptst_smoketest`, PostOperation. Add one Image with both **Pre Image** and **Post Image** selected. Add two more Images, a PreImage and a PostImage, that have the same entity alias.
4. In Power Tools, reload and open that step. Type a description and save.
5. In the desktop tool, try to add an Image to a step on `CreateMultiple` or `UpdateMultiple` of `ptst_smoketest`. Then delete the steps of 3 and 5.

Expect: An Image with no Columns carries every Column. Power Tools sends the request property `Target` for `Merge` and `EmailId` for `Send`. In 4, the first Image reads "PreImage and PostImage", and the save succeeds. Power Tools says that Images are not available for `CreateMultiple` and `UpdateMultiple`.

Report: each refusal, with its message. For 3, whether the desktop tool accepted the double Image and the shared alias. For 5, whether it accepted the Image, and the request property that it shows.

### 14. Duplicate a step, and read the warnings

Do:

1. Open the `TraceFirst` step. Select **⋯**, then **Duplicate**. Select **Register step** with nothing changed.
2. Select **Filter**, then **Only steps with a warning**.
3. Open the copy, read its secure configuration, and select **Delete**. Remove the filter.

Expect: The modal says that the same Plug-in Type is registered more than once, and that the secure configuration is not copied. If the platform accepts the copy, both rows have the warning mark and the filter finds both. The copy has the PreImage and no secure configuration.

Report: whether the platform accepted an exact duplicate, or its message.

### 15. Enable and disable (quick)

Do:

1. Turn the switch of the `TraceFirst` step off. Confirm. Run script R. Turn it on again.
2. On the Package row, select **⋯**, then **Disable ... steps**. Read the preview and run it. Then select **Enable ... steps** and run it.
3. Optional: turn two switches off quickly, one after the other, with the confirmation turned off in **Settings**, **Extension Settings**. Turn the confirmation and the switches on again.

Expect: A disabled step does not run and leaves no trace. The Bulk Run shows an outcome for each step, and all of them are "Applied". The desktop tool shows the same states.

Report: the text of an outcome that failed, or a switch that shows the wrong state after a reload.

### 16. Solutions

Do:

1. In **New registrations go to**, select **Smoke Test Two**. Open the `TraceFirst` step and select **Add to Smoke Test Two**.
2. Reload the browser tab, and read the picker.
3. In the maker portal, look at what Smoke Test Two holds. Then delete that solution. This deletes only the solution, not what it held.
4. Reload the browser tab.

Expect: The line reads "In solutions: Smoke Test One, Smoke Test Two". Only the step is added. After the first reload, the picker still shows Smoke Test Two. After the second, a message says that the solution is not in this Environment, and the picker shows Default Solution.

Report: the line or the refusal, whether the platform also wanted or added the Assembly or the Plug-in Type, and the text of the message. Then select **Smoke Test One** again.

### 17. Follow the links (quick)

Do:

1. On the `TraceFirst` row, select **⋯**, then **Open traces**.
2. Select a trace. In the step card, select **Open in Plug-in Registration**.
3. In the popup, open **Investigate**, **Table Automation**. Select the Table `ptst_smoketest`, then select the name of a plug-in step.
4. In Table Automation, select **Account** or another Table with Microsoft's steps. Select some of them.
5. In the pinned window, repeat 3. Then use the back arrow.

Expect: The Trace Viewer shows only traces of `TraceFirst`, and the **Type name** filter holds the full name `PowerToolsSmokeTest.TraceFirst`. The step card shows the Assembly name and version. Each link to a visible step opens the list with that step highlighted, and no modal. For a hidden step, a message says "The list does not show the step". The back arrow names the place it returns to, and Chrome asks for no new permission, or asks once.

Report: the link that went to the wrong place, the text of a message, and whether Chrome showed a permission prompt.

### 18. Keyboard, a screen reader, and a step that is deleted elsewhere

Do:

1. Use only the keyboard. Open the `TraceFirst` step with Enter, close it with Escape, and open **+ Step**, **Update**, **Register Package** and the **⋯** menu. Change a switch and answer the question.
2. Start Narrator (Ctrl+Win+Enter) and move through some rows, a switch, and the step modal.
3. Duplicate the `TraceFirst` step and register it. Open the copy and leave the modal open. Delete the copy in the desktop tool. In Power Tools, change the stage and save.

Expect: After each close, the focus is on the control that you came from. A new or linked row is highlighted for about two seconds. Narrator says the name, the level, "expanded" or "collapsed", the warning text, and which step a switch belongs to. In 3, the save fails, and no step comes back in the desktop tool.

Report: the place where the focus was lost, what Narrator said wrong, and the exact text of 3. Report at once if 3 made a new step.

## Update from a file

### 19. Update from a dropped file (quick)

Do:

1. In `Plugins.cs`, change `Build = 1` to `Build = 2`. Run `dotnet build package -c Release`.
2. In Power Tools, select **Register Package** and drop the same `.nupkg` file on the modal.
3. Select **Update ptst_PowerToolsSmokeTest**, then **Update**. Measure the time.
4. Run script R and read the newest trace.

Expect: The modal says that the Package is registered already. The button opens the Update modal with the file in it. The message after the update shows the new modified time. The trace starts with `Build 2`.

Report: the full text of a rejection, the time, and the `Build` line. If the trace still says `Build 1`, wait one minute and run the script again.

### 20. Update again after a rebuild (quick)

Do:

1. Leave the Workspace open. Change the code to `Build = 3` and build again.
2. Return to the Workspace tab. Look at the Package row.
3. Select **Update**, then **Update again from PowerToolsSmokeTest.1.0.0.nupkg**. Answer the browser's question.
4. Select **Update**. Run script R.

Expect: The browser can ask for permission to view the file. After you allow it, the row shows "New build" when the file is newer than what is registered. The trace starts with `Build 3`, which proves that the remembered file gave the new bytes.

Report: the exact text of the browser's question and its choices, whether "New build" showed before or only after you allowed it, and the `Build` line.

### 21. Update after a browser restart

Do:

1. Close all Chrome windows and open Chrome again. Change the code to `Build = 4` and build.
2. Open the Dynamics tab and the Workspace. Look at the Package row before you select anything.
3. Select **Update**, then **Update again from ...**. If the browser offers "Allow on every visit", select it. Finish the update.
4. Restart Chrome again, and look at the row once more.
5. Delete the `.nupkg` file and select **Update again from ...**. Then build again.

Expect: The file is still remembered. The browser can ask again. After "Allow on every visit", it does not ask in 4. In 5, the modal says that the file could not be read, and nothing is uploaded.

Report: what the browser asked each time, whether "New build" showed after each restart, and the text of 5.

### 22. Upload a large Package

Do:

1. In the sample folder, run the script below. It adds 8 MB to the Assembly.
2. Over **Current page**, update the Package from the new file. Measure the time. Then do it again over your saved Environment.
3. Delete `package\padding.bin`, build, and update again.
4. In `PowerToolsSmokeTest.csproj`, change `<Version>` to `1.0.1`. Build and update from the new file `PowerToolsSmokeTest.1.0.1.nupkg`. Read the version in the row after a reload.

```powershell
$bytes = New-Object byte[] (8MB)
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[IO.File]::WriteAllBytes("$PWD\package\padding.bin", $bytes)
dotnet build package -c Release
```

Expect: Both uploads finish. The limit that Microsoft documents is 16 MB for one Assembly. Nobody has confirmed whether Dataverse takes the new version in 4.

Report: both times, or the full text of the failure and the Connection that it happened on. For 4, the message, or the version that the row and the desktop tool show.

## Classic Assembly

### 23. Update a classic Assembly

Power Tools cannot register a classic Assembly in phase 1, so the desktop tool does that part.

Do:

1. In the desktop tool, register `PowerToolsSmokeTest.Classic.dll` (Sandbox, Database) with both Plug-in Types.
2. In Power Tools, reload. Select **+ Step** on its `TraceFirst` row, and register a step on `Update` of `ptst_smoketest` with the filtering column `ptst_one`. Do the same for `TraceSecond`, with a PreImage and the secure configuration `pt-smoke classic`.
3. Change the code to `Build = 5`. Run `dotnet build classic -c Release -p:AssemblyVersion=1.0.0.1`.
4. Select **Update** on the Assembly row, choose the new `.dll`, and update. Reload, and read the version in the row. Run script R.

Expect: The Update modal says that Power Tools does not add or remove Plug-in Types for a classic Assembly. The trace starts with `Build 5`. Nobody has confirmed whether the registered version follows the file.

Report: the failure text, the version in Power Tools and in the desktop tool, and the `Build` line.

### 24. Unregister a Plug-in Type, then the Assembly

Do:

1. On the classic `TraceSecond` row, select **⋯**, then **Unregister…**. Read the sentence and run it.
2. Run the script of step 10.
3. On the classic Assembly row, select **⋯**, then **Unregister…**, and run it.

Expect: The first run deletes one step with its Image and its secure configuration, and then the Plug-in Type. The second deletes the last step and then the Assembly. The script shows only `pt-smoke secret 3`. The desktop tool shows nothing of the classic Assembly.

Report: the outcome text of each item that failed or that has a remark, and the rows that the script returned.

## Other users

### 25. Write over the Environment connection

Do: Select your saved Environment, and **Smoke Test One**. Register a step on the Package's `TraceSecond` as in step 7, with the secure configuration `pt-smoke principal`. Change its stage and an Image. Search for a user in **Run in user's context**. Turn it off and on. Delete it.

Expect: The same results as over **Current page**. The Service Principal can do each change, because it is a system administrator.

Report: the change that failed, and its message.

### 26. Work as a user who is not a system administrator

Use one of these two:

- a. In the Power Platform admin center, give the application user of your Service Principal the **System Customizer** role and remove **System Administrator**. Use your saved Environment in Power Tools.
- b. Sign in to the org as a second user who has the System Customizer role and access to an app. Use **Current page**.

Do:

1. Open DevTools: on the Workspace tab for a, on the Dynamics tab for b. Open the **Network** tab.
2. Open the `TraceFirst` step and **More options**.
3. Select **Replace**, type `pt-smoke replaced`, and save. Open the step again, select **Clear**, and save.
4. Register a step on `TraceSecond` with the secure configuration `pt-smoke limited`. Turn it off.
5. Give the application user its **System Administrator** role again.

Expect: The field says "A secure configuration is set. Only a system administrator can read it." Replace and Clear are offered. Nobody has confirmed whether this user may do 3 and 4. If not, the modal shows the platform's message and says which parts were saved.

Report: the status code and the message of the request to `sdkmessageprocessingstepsecureconfigs` in 2. For 3 and 4, what succeeded, and the message and status code of each refusal. If the modal says that a secure configuration was left behind, report that too.

## Unregister and managed components

### 27. Export the sample as managed (optional)

Steps 27 and 30 test managed components without touching one that you already have. They need the sample Table, Custom API and solution to be deleted and imported again.

Do:

1. In the maker portal, open Smoke Test One. Add the Package, the Assembly and the steps if step 8 showed that one is not there. Confirm that it holds two steps or more. If not, register one more with **+ Step**.
2. Select one step, **Advanced**, **Managed properties**. Turn off **Allow customizations**. If this command is not there, report that and continue.
3. Export the solution as **Managed** and keep the file.

Expect: The export succeeds.

Report: the message if it fails. Then skip step 30.

### 28. Unregister the Package (quick)

Do:

1. On the Package's `TraceFirst` row, select **⋯**. Read the last item.
2. On the Package row, select **⋯**, then **Unregister…**. Read the sentence and the list, and run it.

Expect: The item in 1 reads "Delete ... steps…", because the Plug-in Type belongs to the Package. The run deletes the steps first and the Package last. After a reload, nothing of the sample is in the list. The desktop tool agrees.

Report: the outcome of each item that failed.

### 29. Ask the platform to delete a Package that has a step

Power Tools deletes the steps first, so it never sees what the platform does by itself. This step finds out.

Do:

1. Register the Package again. Register one step on `TraceFirst` with the secure configuration `pt-smoke cascade`.
2. Run the script below on the Dynamics tab. It stops if it does not find exactly one Package with the name of the sample.
3. Reload the Workspace. Run the script of step 10.
4. If the Package is still there, unregister it in Power Tools.

```js
smokePackages = (await (await fetch("/api/data/v9.2/pluginpackages?$select=name&$filter=name eq 'ptst_PowerToolsSmokeTest'")).json()).value;
if (smokePackages.length === 1) {
	const answer = await fetch(`/api/data/v9.2/pluginpackages(${smokePackages[0].pluginpackageid})`, { method: "DELETE" });
	console.log(answer.status, await answer.text());
} else {
	console.log("Stopped. Packages found:", smokePackages.length);
}
```

Expect: Either status 204, and the step is gone with the Package, or a refusal that names the step.

Report: the status and the text, whether the step is gone, and whether a `pt-smoke cascade` row is left.

### 30. Change managed components (optional)

This step changes only the managed copy of the sample. To put everything back, delete the solution at the end of the step.

Do:

1. In the maker portal, delete the Custom API, the Smoke Test Table and the solution Smoke Test One. Import the managed file from step 27.
2. In Power Tools, reload. Open a managed step that allows customizations. Read the notice. Change its execution order and save. Open it again and read the notice.
3. Turn that step off and on. Add an Image to it and save. Make a new unmanaged solution with the publisher `ptst`, select it in **New registrations go to**, and select **Add to ...** in the step's modal.
4. Select **+ Step** on a managed Plug-in Type and register a step on `Update` of `ptst_smoketest`. Then delete that step, or the solution cannot be deleted later.
5. Select **Register Package** and choose the `.nupkg` file. Select **Update ptst_PowerToolsSmokeTest**, read the notice, and update.
6. Open the step with **Allow customizations** off. Change its execution order, and turn it off.
7. Try to delete a managed step.
8. In the maker portal, delete the managed solution, and the solution that you made in 3. Reload Power Tools.

Expect: The rows have the mark "Managed" and have no **Unregister…**. The notice in 2 is "This step is managed", and later "This step already has an Active layer". Nobody has confirmed which of these changes the platform allows. If it refuses, Power Tools shows the platform's message. After 8, nothing of the sample is left.

Report: for each of 2 to 7: allowed, or the exact message. For 7, also say whether the step came back after a reload. For 8, whether the solution was deleted, or the message. Report what is left in the list.

## Clean up

Do this even if you stopped early. Where something is already gone, go to the next line.

1. In Power Tools, unregister `PowerToolsSmokeTest.Classic` and `ptst_PowerToolsSmokeTest`. Use the desktop tool if Power Tools cannot.
2. Delete the managed solution of step 30, if you imported it.
3. In the maker portal, delete the Custom API `ptst_SmokeMessage` and the Table Smoke Test. This also deletes its Records.
4. Delete the solutions Smoke Test One and Smoke Test Two, and the one that you made in step 30. Then delete the publisher with the prefix `ptst`.
5. Run the script of step 10. If it still shows rows, report them. They are text that no step uses. Run the script below to delete them.
6. Set **Trace logging** back to the value that you wrote down. In the Trace Viewer, filter on the type name `PowerToolsSmokeTest`, select the traces, and delete them.
7. Confirm that your Service Principal's application user has the roles that it had before step 26.
8. Delete the sample folder and the exported file.

```js
smokeRows = (await (await fetch("/api/data/v9.2/sdkmessageprocessingstepsecureconfigs?$select=secureconfig")).json()).value.filter((row) =>
	row.secureconfig?.startsWith("pt-smoke")
);
for (const row of smokeRows) {
	console.log(
		(await fetch(`/api/data/v9.2/sdkmessageprocessingstepsecureconfigs(${row.sdkmessageprocessingstepsecureconfigid})`, { method: "DELETE" })).status
	);
}
```

## Coverage of the source notes

Each note below comes from the `## Comments` of an issue in `issues/`, from the spec, or from the list at the end of `research.md`. The right column gives the steps that cover it.

| Source             | Note                                                                                             | Steps       |
| ------------------ | ------------------------------------------------------------------------------------------------ | ----------- |
| 01                 | `Id` as the request property for an Image on `Create`                                            | 7           |
| 01                 | `Target` for `Merge` and `EmailId` for `Send`                                                    | 13          |
| 01                 | `CreateMultiple` and `UpdateMultiple` take no Images                                             | 13          |
| 01, 02, 03         | The size of a real Registration, its load time, and the speed of Expand all and search           | 2           |
| 02                 | The Gateway hook in a rendered page, on both Connections                                         | 2, 3        |
| 02                 | The Columns in `$select` on steps, Assemblies and Plug-in Types; the event handler is filled     | 2, 3        |
| 02                 | How a service endpoint step looks; a filter whose Table is `none`                                | 2, 12       |
| 02                 | The status code of a refused secure configuration read                                           | 26          |
| 02                 | The solution component names for an Assembly and a step                                          | 4, 30       |
| 03                 | `EntityDefinitions` for the display names on a large org                                         | 2           |
| 03                 | The popup opening the Workspace in a real browser tab                                            | 1           |
| 03 to 12           | A screen reader                                                                                  | 18          |
| 04                 | The `PATCH` of a step's state                                                                    | 15          |
| 04                 | The status code and message of a real refusal                                                    | 26, 30      |
| 04                 | Two switches changed at almost the same moment                                                   | 15          |
| 05                 | The picker in a Field and in a dialog                                                            | 6, 11       |
| 05                 | Every message and filter request; `$top` inside `$expand`; the size of `Create` and `Update`     | 11          |
| 05                 | `customapis` with its step type, and a unique name that equals the message name                  | 11, 12      |
| 05                 | The filter of a global message or an unbound Custom API                                          | 12          |
| 05                 | The hooks in a rendered component                                                                | 6, 11       |
| 06                 | Every payload of a step change, on both Connections                                              | 9, 25       |
| 06                 | A `null` bind removes the filter, the user and the secure configuration link                     | 9, 10, 12   |
| 06                 | Whether deleting a step removes its secure configuration row                                     | 24, 29      |
| 06                 | Secure configuration writes as a user who is not an administrator                                | 26          |
| 06, 07, 10         | What the platform allows on a managed step, its Images, and a managed Package                    | 30          |
| 06                 | `searchSystemUsers` as a Service Principal                                                       | 25          |
| 06                 | A step with no Table                                                                             | 12          |
| 06                 | A step that another user deletes while its modal is open                                         | 18          |
| 06, 08, 09, 10     | Focus, toasts, the highlight and the animations in a real Chrome window                          | 6, 15, 18   |
| 07                 | The three Image payloads; `attributes` left out, and set to `null`                               | 6, 7, 9, 13 |
| 07                 | Two Images with one alias; type Both                                                             | 13          |
| 07                 | The Columns list that opens when an Image is added                                               | 6           |
| 08                 | The read of the solutions                                                                        | 3, 5        |
| 08                 | Which solutions hold a step, and whether hidden ones are left out                                | 4, 8, 16    |
| 08                 | `AddSolutionComponent` for an unmanaged and a managed step, without the Assembly in the solution | 16, 30      |
| 08                 | The solution header on an Image create                                                           | 6, 8        |
| 09                 | The create payload: both Plug-in Type binds, `supporteddeployment`, no filter; a new step is on  | 6, 12       |
| 09                 | The secure configuration bind in the `POST`                                                      | 6           |
| 09                 | The solution header on a step create                                                             | 8           |
| 09                 | Deleting a secure configuration row that no step uses; the left-behind case with a real refusal  | 26          |
| 09                 | Registering on a managed Plug-in Type                                                            | 30          |
| 09                 | What the platform says to a duplicate registration                                               | 14          |
| 09                 | A step on a message with no Table, end to end                                                    | 12          |
| 10                 | Both uploads                                                                                     | 19, 23      |
| 10                 | A multi-megabyte file over the Page connection                                                   | 22          |
| 10                 | The three deletes                                                                                | 24, 28      |
| 10                 | Whether a Package cascades or is refused                                                         | 29          |
| 10                 | Whether an Assembly's version follows its content                                                | 23          |
| 10, 11             | A real file handle: the picker, the permission question, the badge after a rebuild and a restart | 5, 20, 21   |
| 10                 | A managed classic Assembly                                                                       | 4           |
| 11                 | The name form, the version rule, `$select` on the create, and how long it takes                  | 5           |
| 11                 | The solution of the Assemblies and Plug-in Types                                                 | 8           |
| 11                 | A `.nupkg` of a real plug-in project in the page                                                 | 5           |
| 11                 | The hand-over to Update for a Package that is registered already                                 | 19          |
| 11                 | The hand-over to Update for a managed Package                                                    | 30          |
| 12                 | The `pluginstepid` filter, the Assembly on the step card, the full type name in a trace          | 6, 17       |
| 12                 | A hidden step as the target of a link                                                            | 17          |
| 12                 | Real browser tabs, and the permission prompt before the Trace Viewer                             | 17          |
| 12                 | The toast and the tooltips                                                                       | 17          |
| Spec, Verification | Changing the version of a Package                                                                | 22          |
| Spec, Verification | Changing and deleting a managed step                                                             | 30          |
| Spec, Verification | Adding a step to a solution                                                                      | 16          |
| Spec, Verification | The message filter queries on a large org                                                        | 11          |
| Research 4, 5      | `plugintype` rows appear by themselves; how long the `POST` blocks; the size limit               | 5, 22       |
| Research 8         | Secure configuration as a System Customizer                                                      | 26          |
| Research 10        | The effect of "Allow customizations" off                                                         | 27, 30      |
| Research 13 to 15  | The file picker, the three-way permission prompt, new bytes after a build, a missing file        | 5, 20, 21   |
| Research 6, 7      | The step create payload; the request property of each Image, and type Both                       | 6, 7, 13    |
| Research 11        | The filter that `msdyn_componentlayers` needs                                                    | 4, 30       |
| 13                 | 1. The Registration over both Connections, against the desktop tool                              | 2, 3        |
| 13                 | 2. A step on `Update` of a custom Table with two filtering Columns                               | 6           |
| 13                 | 3. An Image on `Create` in PostOperation, and on `Update` in PreOperation                        | 7, 6        |
| 13                 | 4. Secure configuration: create, replace, clear, and the unreadable case                         | 6, 10, 26   |
| 13                 | 5. Changing, disabling and deleting a managed step                                               | 30          |
| 13                 | 6. Bulk disable and enable                                                                       | 15          |
| 13                 | 7. Registering a new Package, and where everything lands                                         | 5, 8        |
| 13                 | 8. Updating from a dropped file, the remembered file, and after a browser restart                | 19, 20, 21  |
| 13                 | 9. A multi-megabyte Package over the Page connection                                             | 22          |
| 13                 | 10. Unregistering a Plug-in Type of a classic Assembly, and a Package that has steps             | 24, 28, 29  |
| 13                 | 11. The Message list on a large org, a Custom API message, and a message with no Table           | 11, 12      |
| 13                 | 12. Opening a step from Table Automation and from a trace                                        | 17          |

### Not covered

| Source          | Note                                                                                        | Reason                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 11              | What happens after a timeout of five minutes                                                | You cannot make Dataverse slow on purpose. If it occurs in step 5 or 22, report the text, and whether the Package appeared later.    |
| 11              | An Environment with no solution that has a prefix                                           | A real org almost always has one. The sentence shows only before a first solution exists.                                            |
| 08              | An unknown solution name in the header of a create                                          | The picker removes a solution that is gone, so it takes a deletion between the choice and the create.                                |
| 03              | The page bridge is unavailable; the saved Environment was removed                           | Both need a broken state. They do not depend on Dataverse.                                                                           |
| 04              | A managed step that is reset by the next solution import                                    | It needs a second version of the managed solution. The text says "may be reset".                                                     |
| 06, 07          | The read of one step fails; one Image is saved and the next one is refused                  | There is no reliable way to cause it. Unit tests cover the logic.                                                                    |
| 06              | A step whose message or Table is no longer eligible                                         | It needs an old registration that the platform does not accept today. If your org has one, open it, change the description and save. |
| 06, 09          | A save raced against a reload, or against a change of Connection                            | The time window is too short for a person. It was read in code.                                                                      |
| 07              | What the platform says for an Image that the message or stage does not allow                | Power Tools does not let you send one.                                                                                               |
| 10              | A Package with more than one Assembly                                                       | The sample has one. If your org has one, compare it in step 2.                                                                       |
| Research 1 to 3 | Plug-in Types of a classic Assembly, its identity, and the error for a dropped Plug-in Type | These belong to phase 2 and to its own smoke test (issue 17).                                                                        |
| Research 5      | The component type number of a Package                                                      | Phase 1 does not use it.                                                                                                             |
| Research 9, 12  | The statistics table; the format of service endpoint keys                                   | Both are out of scope.                                                                                                               |
| Research 16, 17 | Watching the build file; the file picker in the popup and the side panel                    | The file is not watched, and the Workspace never renders in the popup or the side panel.                                             |
