import { describe, expect, it } from "vitest";

import { REGISTRATION_COMPONENT_NAMES } from "@/shared/types";
import { createFakeHttp, type FakeHttpResponse } from "@/test/fakeHttp";

import { DataverseHttpError } from "./http";
import { pluginRegistrationOperations } from "./pluginRegistration";

const PACKAGE = "11111111-1111-4111-8111-111111111111";
const PACKAGED_ASSEMBLY = "22222222-2222-4222-8222-222222222222";
const CLASSIC_ASSEMBLY = "33333333-3333-4333-8333-333333333333";
const TYPE_CREDIT = "44444444-4444-4444-8444-444444444444";
const TYPE_ROLLUP = "55555555-5555-4555-8555-555555555555";
const TYPE_ACTIVITY = "66666666-6666-4666-8666-666666666666";
const STEP_UPDATE = "77777777-7777-4777-8777-777777777777";
const STEP_GLOBAL = "88888888-8888-4888-8888-888888888888";
const STEP_ENDPOINT = "99999999-9999-4999-8999-999999999999";
const SERVICE_ENDPOINT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const IMAGE_PRE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const IMAGE_POST = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const USER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SECURE = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const MISSING = "ffffffff-ffff-4fff-8fff-ffffffffffff";

const FORMATTED = "@OData.Community.Display.V1.FormattedValue";
const FORMATTED_VALUES = { Prefer: 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"' };
const API_URL = "https://org.crm.dynamics.com/api/data/v9.2/";

const packages = [
	{
		pluginpackageid: PACKAGE.toUpperCase(),
		name: "Contoso.Plugins",
		uniquename: "contoso_Contoso.Plugins",
		version: "1.4.0",
		modifiedon: "2026-09-08T14:12:00Z",
		ismanaged: false,
		_modifiedby_value: USER,
		[`_modifiedby_value${FORMATTED}`]: "Jane Doe",
	},
];

const assemblies = [
	{
		pluginassemblyid: PACKAGED_ASSEMBLY,
		name: "Contoso.Plugins",
		version: "1.4.0.0",
		ismanaged: false,
		modifiedon: "2026-09-08T14:12:00Z",
		_packageid_value: `{${PACKAGE}}`,
	},
	{ pluginassemblyid: CLASSIC_ASSEMBLY, name: "Legacy.Plugins", version: "0.9.0.0", ismanaged: true, modifiedon: null, _packageid_value: null },
];

const pluginTypes = [
	{
		plugintypeid: TYPE_CREDIT,
		typename: "Contoso.Plugins.ValidateCreditLimit",
		isworkflowactivity: false,
		ismanaged: false,
		_pluginassemblyid_value: PACKAGED_ASSEMBLY.toUpperCase(),
	},
	{
		plugintypeid: TYPE_ROLLUP,
		typename: "Legacy.Plugins.OpportunityRollup",
		isworkflowactivity: false,
		ismanaged: true,
		_pluginassemblyid_value: CLASSIC_ASSEMBLY,
	},
	{
		plugintypeid: TYPE_ACTIVITY,
		typename: "Legacy.Plugins.SendReminder",
		isworkflowactivity: true,
		ismanaged: true,
		_pluginassemblyid_value: CLASSIC_ASSEMBLY,
	},
	{ plugintypeid: MISSING, typename: "Orphan.Type", isworkflowactivity: false, ismanaged: false, _pluginassemblyid_value: null },
];

const stepRecord = (id: string, overrides: Record<string, unknown> = {}) => ({
	sdkmessageprocessingstepid: id,
	name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
	stage: 20,
	mode: 0,
	rank: 1,
	statecode: 0,
	ismanaged: false,
	filteringattributes: "creditlimit, creditonhold,,",
	description: "Checks the credit limit",
	asyncautodelete: false,
	configuration: '{"limit":5000}',
	_eventhandler_value: TYPE_CREDIT.toUpperCase(),
	_plugintypeid_value: TYPE_CREDIT,
	_impersonatinguserid_value: null,
	_sdkmessageprocessingstepsecureconfigid_value: null,
	sdkmessageid: { name: "Update" },
	sdkmessagefilterid: { primaryobjecttypecode: "account" },
	...overrides,
});

const globalStep = stepRecord(STEP_GLOBAL, {
	name: "Roll up when anything is won",
	stage: 40,
	mode: 1,
	rank: 3,
	statecode: 1,
	ismanaged: true,
	filteringattributes: null,
	description: null,
	asyncautodelete: true,
	configuration: null,
	_eventhandler_value: null,
	_plugintypeid_value: TYPE_ROLLUP,
	_impersonatinguserid_value: USER.toUpperCase(),
	[`_impersonatinguserid_value${FORMATTED}`]: "Integration Service",
	_sdkmessageprocessingstepsecureconfigid_value: SECURE.toUpperCase(),
	sdkmessageid: { name: "Win" },
	sdkmessagefilterid: null,
});

const endpointStep = stepRecord(STEP_ENDPOINT, {
	name: "Send to the service bus",
	_eventhandler_value: SERVICE_ENDPOINT,
	_plugintypeid_value: TYPE_ROLLUP,
});

const imageRecord = (id: string, overrides: Record<string, unknown> = {}) => ({
	sdkmessageprocessingstepimageid: id,
	imagetype: 0,
	name: "PreImage",
	entityalias: "PreImage",
	attributes: "creditlimit,name",
	messagepropertyname: "Target",
	_sdkmessageprocessingstepid_value: STEP_UPDATE.toUpperCase(),
	...overrides,
});

const images = [
	imageRecord(IMAGE_PRE),
	imageRecord(IMAGE_POST, { imagetype: 1, name: "PostImage", entityalias: "Post", attributes: null }),
	imageRecord(MISSING, { _sdkmessageprocessingstepid_value: MISSING }),
];

const tables = (overrides: Record<string, FakeHttpResponse> = {}): Record<string, FakeHttpResponse> => ({
	"pluginpackages?": { value: packages },
	"pluginassemblies?": { value: assemblies },
	"plugintypes?": { value: pluginTypes },
	"sdkmessageprocessingstepimages?": { value: images },
	"sdkmessageprocessingsteps?": { value: [stepRecord(STEP_UPDATE), globalStep, endpointStep] },
	...overrides,
});

const updateStep = {
	id: STEP_UPDATE,
	name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
	pluginTypeId: TYPE_CREDIT,
	pluginTypeName: "Contoso.Plugins.ValidateCreditLimit",
	message: "Update",
	table: "account",
	stage: 20,
	mode: 0,
	executionOrder: 1,
	enabled: true,
	isManaged: false,
	filteringColumns: ["creditlimit", "creditonhold"],
	description: "Checks the credit limit",
	runAsUser: null,
	asyncAutoDelete: false,
	unsecureConfiguration: '{"limit":5000}',
	hasSecureConfiguration: false,
	images: [
		{ id: IMAGE_PRE, type: "PreImage", name: "PreImage", entityAlias: "PreImage", columns: ["creditlimit", "name"], messagePropertyName: "Target" },
		{ id: IMAGE_POST, type: "PostImage", name: "PostImage", entityAlias: "Post", columns: [], messagePropertyName: "Target" },
	],
};

const pathsOf = (calls: { path: string }[]): string[] => calls.map((call) => call.path.split("?")[0] ?? "").sort();

describe("pluginRegistrationOperations.getRegistration", () => {
	it("composes Packages, Assemblies, Plug-in Types, steps and Images from one read of each table", async () => {
		const { http, calls } = createFakeHttp(tables());
		const registration = await pluginRegistrationOperations(http).getRegistration();
		expect(registration.packages).toEqual([
			{
				id: PACKAGE,
				name: "Contoso.Plugins",
				uniqueName: "contoso_Contoso.Plugins",
				version: "1.4.0",
				isManaged: false,
				modifiedOn: "2026-09-08T14:12:00Z",
				modifiedBy: "Jane Doe",
			},
		]);
		expect(registration.pluginTypes).toEqual([
			{ id: TYPE_CREDIT, assemblyId: PACKAGED_ASSEMBLY, typeName: "Contoso.Plugins.ValidateCreditLimit", isWorkflowActivity: false, isManaged: false },
			{ id: TYPE_ROLLUP, assemblyId: CLASSIC_ASSEMBLY, typeName: "Legacy.Plugins.OpportunityRollup", isWorkflowActivity: false, isManaged: true },
			{ id: TYPE_ACTIVITY, assemblyId: CLASSIC_ASSEMBLY, typeName: "Legacy.Plugins.SendReminder", isWorkflowActivity: true, isManaged: true },
		]);
		expect(registration.steps[0]).toEqual(updateStep);
		expect(pathsOf(calls)).toEqual(["pluginassemblies", "pluginpackages", "plugintypes", "sdkmessageprocessingstepimages", "sdkmessageprocessingsteps"]);
	});

	it("asks the platform to leave hidden steps out and for names only where a name is read", async () => {
		const { http, calls } = createFakeHttp(tables());
		await pluginRegistrationOperations(http).getRegistration();
		const call = (entitySet: string) => calls.find((candidate) => candidate.path.startsWith(`${entitySet}?`));
		expect(call("sdkmessageprocessingsteps")?.path).toContain("$filter=ishidden/Value eq false");
		expect(call("sdkmessageprocessingsteps")?.path).toContain("_sdkmessageprocessingstepsecureconfigid_value");
		expect(call("sdkmessageprocessingsteps")?.headers).toEqual(FORMATTED_VALUES);
		expect(call("pluginpackages")?.headers).toEqual(FORMATTED_VALUES);
		expect(call("pluginassemblies")?.headers).toBeUndefined();
		expect(call("plugintypes")?.headers).toBeUndefined();
		expect(call("sdkmessageprocessingstepimages")?.headers).toBeUndefined();
		expect(calls.some((candidate) => candidate.path.includes("secureconfigs") || candidate.path.includes("content"))).toBe(false);
	});

	it("reads a step with no Table, its run-as user and whether a secure configuration is set", async () => {
		const { http } = createFakeHttp(tables());
		const registration = await pluginRegistrationOperations(http).getRegistration();
		expect(registration.steps[1]).toEqual({
			id: STEP_GLOBAL,
			name: "Roll up when anything is won",
			pluginTypeId: TYPE_ROLLUP,
			pluginTypeName: "Legacy.Plugins.OpportunityRollup",
			message: "Win",
			table: null,
			stage: 40,
			mode: 1,
			executionOrder: 3,
			enabled: false,
			isManaged: true,
			filteringColumns: [],
			description: null,
			runAsUser: { id: USER, name: "Integration Service" },
			asyncAutoDelete: true,
			unsecureConfiguration: null,
			hasSecureConfiguration: true,
			images: [],
		});
	});

	it("treats the platform's 'none' Table as no Table", async () => {
		const { http } = createFakeHttp(
			tables({ "sdkmessageprocessingsteps?": { value: [stepRecord(STEP_UPDATE, { sdkmessagefilterid: { primaryobjecttypecode: "none" } })] } })
		);
		const registration = await pluginRegistrationOperations(http).getRegistration();
		expect(registration.steps.map((step) => step.table)).toEqual([null]);
	});

	it("keeps an Assembly with no Package beside one that belongs to a Package", async () => {
		const { http } = createFakeHttp(tables());
		const registration = await pluginRegistrationOperations(http).getRegistration();
		expect(registration.assemblies).toEqual([
			{ id: PACKAGED_ASSEMBLY, packageId: PACKAGE, name: "Contoso.Plugins", version: "1.4.0.0", isManaged: false, modifiedOn: "2026-09-08T14:12:00Z" },
			{ id: CLASSIC_ASSEMBLY, packageId: null, name: "Legacy.Plugins", version: "0.9.0.0", isManaged: true, modifiedOn: null },
		]);
	});

	it("leaves out a step whose event handler is not a Plug-in Type", async () => {
		const { http } = createFakeHttp(tables());
		const registration = await pluginRegistrationOperations(http).getRegistration();
		expect(registration.steps.map((step) => step.id)).toEqual([STEP_UPDATE, STEP_GLOBAL]);
	});

	it("follows every page of a table", async () => {
		const stepPages = (_method: string, path: string): unknown =>
			decodeURIComponent(path).includes("$skiptoken")
				? { value: [globalStep] }
				: { value: [stepRecord(STEP_UPDATE)], "@odata.nextLink": `${API_URL}sdkmessageprocessingsteps?$skiptoken=2` };
		const imagePages = (_method: string, path: string): unknown =>
			decodeURIComponent(path).includes("$skiptoken")
				? { value: [images[1]] }
				: { value: [images[0]], "@odata.nextLink": `${API_URL}sdkmessageprocessingstepimages?$skiptoken=2` };
		const { http, calls } = createFakeHttp(tables({ "sdkmessageprocessingsteps?": stepPages, "sdkmessageprocessingstepimages?": imagePages }));
		const registration = await pluginRegistrationOperations(http).getRegistration();
		expect(registration.steps.map((step) => step.id)).toEqual([STEP_UPDATE, STEP_GLOBAL]);
		expect(registration.steps[0]?.images.map((image) => image.id)).toEqual([IMAGE_PRE, IMAGE_POST]);
		expect(calls).toHaveLength(7);
		expect(calls.find((call) => call.path === "sdkmessageprocessingsteps?$skiptoken=2")?.headers).toEqual(FORMATTED_VALUES);
	});

	it("falls back when optional columns are missing", async () => {
		const { http } = createFakeHttp({
			"pluginpackages?": { value: [{ pluginpackageid: PACKAGE }] },
			"pluginassemblies?": { value: [{ pluginassemblyid: CLASSIC_ASSEMBLY }] },
			"plugintypes?": { value: [{ plugintypeid: TYPE_ROLLUP, _pluginassemblyid_value: CLASSIC_ASSEMBLY }] },
			"sdkmessageprocessingstepimages?": { value: [{ sdkmessageprocessingstepimageid: IMAGE_PRE, _sdkmessageprocessingstepid_value: STEP_GLOBAL }] },
			"sdkmessageprocessingsteps?": { value: [{ sdkmessageprocessingstepid: STEP_GLOBAL, _plugintypeid_value: TYPE_ROLLUP }] },
		});
		await expect(pluginRegistrationOperations(http).getRegistration()).resolves.toEqual({
			packages: [{ id: PACKAGE, name: "Unknown package", uniqueName: "", version: null, isManaged: false, modifiedOn: null, modifiedBy: null }],
			assemblies: [{ id: CLASSIC_ASSEMBLY, packageId: null, name: "Unknown assembly", version: null, isManaged: false, modifiedOn: null }],
			pluginTypes: [{ id: TYPE_ROLLUP, assemblyId: CLASSIC_ASSEMBLY, typeName: "Unknown type", isWorkflowActivity: false, isManaged: false }],
			steps: [
				{
					id: STEP_GLOBAL,
					name: "",
					pluginTypeId: TYPE_ROLLUP,
					pluginTypeName: "Unknown type",
					message: "",
					table: null,
					stage: 0,
					mode: 0,
					executionOrder: 0,
					enabled: false,
					isManaged: false,
					filteringColumns: [],
					description: null,
					runAsUser: null,
					asyncAutoDelete: false,
					unsecureConfiguration: null,
					hasSecureConfiguration: false,
					images: [{ id: IMAGE_PRE, type: "PreImage", name: "", entityAlias: "", columns: [], messagePropertyName: "" }],
				},
			],
		});
	});
});

describe("pluginRegistrationOperations.getStep", () => {
	const stepRoutes = (step: Record<string, unknown>, overrides: Record<string, FakeHttpResponse> = {}): Record<string, FakeHttpResponse> => ({
		[`sdkmessageprocessingsteps(${String(step.sdkmessageprocessingstepid)})`]: step,
		[`plugintypes(${TYPE_CREDIT})`]: pluginTypes[0],
		[`plugintypes(${TYPE_ROLLUP})`]: pluginTypes[1],
		"sdkmessageprocessingstepimages?": { value: [images[0], images[1]] },
		...overrides,
	});

	it("returns the step with its Images and no secure configuration", async () => {
		const { http, calls } = createFakeHttp(stepRoutes(stepRecord(STEP_UPDATE)));
		const step = await pluginRegistrationOperations(http).getStep({ id: `{${STEP_UPDATE.toUpperCase()}}` });
		expect(step).toEqual({ ...updateStep, secureConfiguration: { state: "none" } });
		expect(calls[0]?.path).toContain(`sdkmessageprocessingsteps(${STEP_UPDATE})?$select=`);
		expect(calls[0]?.headers).toEqual(FORMATTED_VALUES);
		expect(calls.find((call) => call.path.startsWith("sdkmessageprocessingstepimages"))?.path).toContain(
			`$filter=_sdkmessageprocessingstepid_value eq ${STEP_UPDATE}`
		);
		expect(calls.some((call) => call.path.includes("secureconfigs"))).toBe(false);
	});

	it("returns the secure configuration when it can be read", async () => {
		const { http, calls } = createFakeHttp(
			stepRoutes(globalStep, {
				[`sdkmessageprocessingstepsecureconfigs(${SECURE})`]: { secureconfig: "key=value" },
				"sdkmessageprocessingstepimages?": { value: [] },
			})
		);
		const step = await pluginRegistrationOperations(http).getStep({ id: STEP_GLOBAL });
		expect(step).toMatchObject({
			id: STEP_GLOBAL,
			table: null,
			hasSecureConfiguration: true,
			images: [],
			secureConfiguration: { state: "readable", id: SECURE, value: "key=value" },
		});
		expect(calls.find((call) => call.path.includes("secureconfigs"))?.path).toBe(`sdkmessageprocessingstepsecureconfigs(${SECURE})?$select=secureconfig`);
	});

	it.each([
		[
			"an HTTP refusal",
			new DataverseHttpError(403, "Forbidden", '{"error":{"message":"Principal user is missing prvReadSdkMessageProcessingStepSecureConfig"}}'),
		],
		["a refusal relayed by the page", Object.assign(new Error("Forbidden"), { code: "HttpError", details: { status: 403 } })],
		["an expired sign-in", new DataverseHttpError(401, "Unauthorized", "")],
	])("says the secure configuration is set and not readable after %s", async (_label, refusal) => {
		const { http } = createFakeHttp(
			stepRoutes(globalStep, {
				[`sdkmessageprocessingstepsecureconfigs(${SECURE})`]: () => {
					throw refusal;
				},
			})
		);
		const step = await pluginRegistrationOperations(http).getStep({ id: STEP_GLOBAL });
		expect(step?.secureConfiguration).toEqual({ state: "unreadable", id: SECURE });
		expect(step?.hasSecureConfiguration).toBe(true);
	});

	it("fails when the secure configuration read fails for another reason", async () => {
		const { http } = createFakeHttp(
			stepRoutes(globalStep, {
				[`sdkmessageprocessingstepsecureconfigs(${SECURE})`]: () => {
					throw new DataverseHttpError(500, "Server Error", "");
				},
			})
		);
		await expect(pluginRegistrationOperations(http).getStep({ id: STEP_GLOBAL })).rejects.toMatchObject({ status: 500 });
	});

	it("returns null for a step that does not exist or is not a Plug-in Step, and rejects a bad id", async () => {
		const notFound = () => {
			throw new DataverseHttpError(404, "Not Found", "");
		};
		const { http } = createFakeHttp(
			stepRoutes(endpointStep, { [`sdkmessageprocessingsteps(${MISSING})`]: notFound, [`plugintypes(${SERVICE_ENDPOINT})`]: notFound })
		);
		const operations = pluginRegistrationOperations(http);
		await expect(operations.getStep({ id: MISSING })).resolves.toBeNull();
		await expect(operations.getStep({ id: STEP_ENDPOINT })).resolves.toBeNull();
		await expect(operations.getStep({ id: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
	});
});

describe("pluginRegistrationOperations.setStepState", () => {
	it("disables each step with one PATCH of statecode and statuscode", async () => {
		const { http, calls } = createFakeHttp();
		const result = await pluginRegistrationOperations(http).setStepState({ ids: [`{${STEP_UPDATE.toUpperCase()}}`, STEP_GLOBAL], enabled: false });
		expect(result).toEqual({ updated: 2, failed: [] });
		expect(calls).toEqual([
			{ method: "PATCH", path: `sdkmessageprocessingsteps(${STEP_UPDATE})`, body: { statecode: 1, statuscode: 2 }, headers: undefined },
			{ method: "PATCH", path: `sdkmessageprocessingsteps(${STEP_GLOBAL})`, body: { statecode: 1, statuscode: 2 }, headers: undefined },
		]);
	});

	it("enables a step with the enabled statecode and statuscode", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).setStepState({ ids: [STEP_UPDATE], enabled: true });
		expect(calls.map((call) => call.body)).toEqual([{ statecode: 0, statuscode: 1 }]);
	});

	it("reports the platform's message for each step it refuses and still changes the others", async () => {
		const refusal = JSON.stringify({ error: { code: "0x80040203", message: "This step is required by the system and cannot be disabled." } });
		const { http, calls } = createFakeHttp({
			[`PATCH sdkmessageprocessingsteps(${STEP_GLOBAL})`]: () => {
				throw new DataverseHttpError(400, "Bad Request", refusal);
			},
			[`PATCH sdkmessageprocessingsteps(${STEP_ENDPOINT})`]: () => {
				throw new DataverseHttpError(403, "Forbidden", "");
			},
		});
		const result = await pluginRegistrationOperations(http).setStepState({ ids: [STEP_UPDATE, STEP_GLOBAL, STEP_ENDPOINT], enabled: false });
		expect(result).toEqual({
			updated: 1,
			failed: [
				{ id: STEP_GLOBAL, message: "This step is required by the system and cannot be disabled." },
				{ id: STEP_ENDPOINT, message: "403 Forbidden" },
			],
		});
		expect(calls).toHaveLength(3);
	});

	it("sends a few changes at a time", async () => {
		let active = 0;
		let most = 0;
		const ids = Array.from({ length: 10 }, (_, index) => `00000000-0000-4000-8000-00000000${String(1000 + index)}`);
		const { http, calls } = createFakeHttp({
			"PATCH sdkmessageprocessingsteps": async () => {
				active += 1;
				most = Math.max(most, active);
				await new Promise((resolve) => setTimeout(resolve, 0));
				active -= 1;
			},
		});
		const result = await pluginRegistrationOperations(http).setStepState({ ids, enabled: true });
		expect(result).toEqual({ updated: 10, failed: [] });
		expect(calls.map((call) => call.path)).toEqual(ids.map((id) => `sdkmessageprocessingsteps(${id})`));
		expect(most).toBe(4);
	});

	it("writes nothing for an empty list and rejects a bad id before any write", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		await expect(operations.setStepState({ ids: [], enabled: true })).resolves.toEqual({ updated: 0, failed: [] });
		await expect(operations.setStepState({ ids: [STEP_UPDATE, "nope"], enabled: true })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toEqual([]);
	});
});

describe("pluginRegistrationOperations.getLayers", () => {
	it.each(Object.values(REGISTRATION_COMPONENT_NAMES))("reads the Solution Layers of a %s", async (componentName) => {
		const { http, calls } = createFakeHttp({
			msdyn_componentlayers: { value: [{ msdyn_name: "Contoso.Plugins", msdyn_solutionname: "Active", msdyn_ismanaged: false, msdyn_order: 1 }] },
		});
		const layers = await pluginRegistrationOperations(http).getLayers({ id: PACKAGE.toUpperCase(), componentName });
		expect(layers).toMatchObject({ componentId: PACKAGE, solutionComponentName: componentName, hasUnmanagedLayer: true, unavailable: null });
		expect(calls[0]?.path).toContain(`msdyn_solutioncomponentname eq '${componentName}' and msdyn_componentid eq '${PACKAGE}'`);
	});
});
