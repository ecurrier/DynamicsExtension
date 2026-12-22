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
		[`pluginassemblies(${PACKAGED_ASSEMBLY})`]: assemblies[0],
		[`pluginassemblies(${CLASSIC_ASSEMBLY})`]: assemblies[1],
		"sdkmessageprocessingstepimages?": { value: [images[0], images[1]] },
		...overrides,
	});

	it("returns the step with its Images and no secure configuration", async () => {
		const { http, calls } = createFakeHttp(stepRoutes(stepRecord(STEP_UPDATE)));
		const step = await pluginRegistrationOperations(http).getStep({ id: `{${STEP_UPDATE.toUpperCase()}}` });
		expect(step).toEqual({ ...updateStep, assembly: { name: "Contoso.Plugins", version: "1.4.0.0" }, secureConfiguration: { state: "none" } });
		expect(calls[0]?.path).toContain(`sdkmessageprocessingsteps(${STEP_UPDATE})?$select=`);
		expect(calls[0]?.headers).toEqual(FORMATTED_VALUES);
		expect(calls.find((call) => call.path.startsWith("sdkmessageprocessingstepimages"))?.path).toContain(
			`$filter=_sdkmessageprocessingstepid_value eq ${STEP_UPDATE}`
		);
		expect(calls.some((call) => call.path.includes("secureconfigs"))).toBe(false);
	});

	it("returns the step without its Assembly when the Assembly cannot be read", async () => {
		const { http } = createFakeHttp(
			stepRoutes(stepRecord(STEP_UPDATE), {
				[`pluginassemblies(${PACKAGED_ASSEMBLY})`]: () => {
					throw new DataverseHttpError(403, "Forbidden", "");
				},
			})
		);
		const step = await pluginRegistrationOperations(http).getStep({ id: STEP_UPDATE });
		expect(step).toEqual({ ...updateStep, assembly: null, secureConfiguration: { state: "none" } });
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
			{ method: "PATCH", path: `sdkmessageprocessingsteps(${STEP_UPDATE})`, body: { statecode: 1, statuscode: 2 }, headers: { "If-Match": "*" } },
			{ method: "PATCH", path: `sdkmessageprocessingsteps(${STEP_GLOBAL})`, body: { statecode: 1, statuscode: 2 }, headers: { "If-Match": "*" } },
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

const MESSAGE_CREATE = "10000000-0000-4000-8000-000000000001";
const MESSAGE_UPDATE = "10000000-0000-4000-8000-000000000002";
const MESSAGE_ASSIGN = "10000000-0000-4000-8000-000000000003";
const MESSAGE_SCORE = "10000000-0000-4000-8000-000000000004";
const MESSAGE_UNBOUND = "10000000-0000-4000-8000-000000000005";
const MESSAGE_CLOSED = "10000000-0000-4000-8000-000000000006";
const MESSAGE_INTERNAL = "10000000-0000-4000-8000-000000000007";
const FILTER_A = "20000000-0000-4000-8000-000000000001";
const FILTER_B = "20000000-0000-4000-8000-000000000002";
const FILTER_C = "20000000-0000-4000-8000-000000000003";
const FILTER_D = "20000000-0000-4000-8000-000000000004";

const messageRecord = (id: string, name: string, filters: number) => ({
	sdkmessageid: id,
	name,
	sdkmessageid_sdkmessagefilter: Array.from({ length: filters }, () => ({ sdkmessagefilterid: FILTER_A })),
});

const customApis = [
	{ uniquename: "contoso_CalculateCreditScore", allowedcustomprocessingsteptype: 2 },
	{ uniquename: "contoso_NotifyWarehouse", allowedcustomprocessingsteptype: 1 },
	{ uniquename: "contoso_ClosedToSteps", allowedcustomprocessingsteptype: 0 },
];

const messageRecords = [
	messageRecord(MESSAGE_UPDATE.toUpperCase(), "Update", 1),
	messageRecord(MESSAGE_INTERNAL, "RetrieveInternalState", 0),
	messageRecord(MESSAGE_SCORE, "contoso_CalculateCreditScore", 1),
	messageRecord(MESSAGE_UNBOUND, "contoso_NotifyWarehouse", 0),
	messageRecord(MESSAGE_CLOSED, "contoso_ClosedToSteps", 0),
	messageRecord(MESSAGE_ASSIGN, "Assign", 1),
	messageRecord(MESSAGE_CREATE, "Create", 1),
];

describe("pluginRegistrationOperations.listMessages", () => {
	const routes = (overrides: Record<string, FakeHttpResponse> = {}): Record<string, FakeHttpResponse> => ({
		"sdkmessages?": { value: messageRecords },
		"customapis?": { value: customApis },
		...overrides,
	});

	it("asks for public messages other than the four that take no steps, each with at most one filter that allows custom steps", async () => {
		const { http, calls } = createFakeHttp(routes());
		await pluginRegistrationOperations(http).listMessages();
		expect(calls.map((call) => call.path).sort()).toEqual([
			"customapis?$select=uniquename,allowedcustomprocessingsteptype",
			"sdkmessages?$select=sdkmessageid,name" +
				"&$filter=isprivate eq false and (name ne 'SetStateDynamicEntity' and name ne 'RemoveRelated' and name ne 'SetRelated' and name ne 'Execute')" +
				"&$expand=sdkmessageid_sdkmessagefilter($select=sdkmessagefilterid;$filter=iscustomprocessingstepallowed eq true and isvisible eq true;$top=1)",
		]);
	});

	it("keeps the messages that have such a filter, sorted by name, and marks the ones that belong to a Custom API", async () => {
		const { http } = createFakeHttp(routes());
		await expect(pluginRegistrationOperations(http).listMessages()).resolves.toEqual([
			{ id: MESSAGE_ASSIGN, name: "Assign", isCustomApi: false },
			{ id: MESSAGE_SCORE, name: "contoso_CalculateCreditScore", isCustomApi: true },
			{ id: MESSAGE_UNBOUND, name: "contoso_NotifyWarehouse", isCustomApi: true },
			{ id: MESSAGE_CREATE, name: "Create", isCustomApi: false },
			{ id: MESSAGE_UPDATE, name: "Update", isCustomApi: false },
		]);
	});

	it("keeps a message with no filter only when it belongs to a Custom API that allows steps", async () => {
		const { http } = createFakeHttp(routes());
		const names = (await pluginRegistrationOperations(http).listMessages()).map((message) => message.name);
		expect(names).toContain("contoso_NotifyWarehouse");
		expect(names).not.toContain("contoso_ClosedToSteps");
		expect(names).not.toContain("RetrieveInternalState");
	});

	it("keeps a Custom API message that has a filter whatever the Custom API says, and marks it", async () => {
		const { http } = createFakeHttp(routes({ "sdkmessages?": { value: [messageRecord(MESSAGE_CLOSED, "contoso_ClosedToSteps", 1)] } }));
		await expect(pluginRegistrationOperations(http).listMessages()).resolves.toEqual([
			{ id: MESSAGE_CLOSED, name: "contoso_ClosedToSteps", isCustomApi: true },
		]);
	});

	it.each([
		[
			"cannot be read",
			() => {
				throw new DataverseHttpError(403, "Forbidden", "");
			},
		],
		[
			"does not exist",
			() => {
				throw new DataverseHttpError(404, "Not Found", "");
			},
		],
		["answers with nothing", undefined],
	])("marks no message, and keeps only messages with a filter, when the Custom API table %s", async (_label, customApiResponse) => {
		const { http } = createFakeHttp(routes({ "customapis?": customApiResponse }));
		await expect(pluginRegistrationOperations(http).listMessages()).resolves.toEqual([
			{ id: MESSAGE_ASSIGN, name: "Assign", isCustomApi: false },
			{ id: MESSAGE_SCORE, name: "contoso_CalculateCreditScore", isCustomApi: false },
			{ id: MESSAGE_CREATE, name: "Create", isCustomApi: false },
			{ id: MESSAGE_UPDATE, name: "Update", isCustomApi: false },
		]);
	});

	it("follows every page of the messages and of the Custom APIs", async () => {
		const messagePages = (_method: string, path: string): unknown =>
			decodeURIComponent(path).includes("$skiptoken")
				? { value: messageRecords.slice(4) }
				: { value: messageRecords.slice(0, 4), "@odata.nextLink": `${API_URL}sdkmessages?$skiptoken=2` };
		const customApiPages = (_method: string, path: string): unknown =>
			decodeURIComponent(path).includes("$skiptoken")
				? { value: customApis.slice(1) }
				: { value: customApis.slice(0, 1), "@odata.nextLink": `${API_URL}customapis?$skiptoken=2` };
		const { http, calls } = createFakeHttp(routes({ "sdkmessages?": messagePages, "customapis?": customApiPages }));
		const messages = await pluginRegistrationOperations(http).listMessages();
		expect(messages.map((message) => message.name)).toEqual(["Assign", "contoso_CalculateCreditScore", "contoso_NotifyWarehouse", "Create", "Update"]);
		expect(calls).toHaveLength(4);
	});

	it("fails when the messages cannot be read", async () => {
		const { http } = createFakeHttp(
			routes({
				"sdkmessages?": () => {
					throw new DataverseHttpError(500, "Server Error", "");
				},
			})
		);
		await expect(pluginRegistrationOperations(http).listMessages()).rejects.toMatchObject({ status: 500 });
	});
});

describe("pluginRegistrationOperations.listMessagesForTable", () => {
	const filterOfTable = (filterId: string, messageId: string, name: string, overrides: Record<string, unknown> = {}) => ({
		sdkmessagefilterid: filterId,
		secondaryobjecttypecode: "none",
		_sdkmessageid_value: messageId,
		sdkmessageid: { sdkmessageid: messageId, name, isprivate: false },
		...overrides,
	});

	it("reads only the filters of that Table that allow custom steps", async () => {
		const { http, calls } = createFakeHttp({ "sdkmessagefilters?": { value: [] } });
		await expect(pluginRegistrationOperations(http).listMessagesForTable({ table: " Account " })).resolves.toEqual([]);
		expect(calls.map((call) => call.path)).toEqual([
			"sdkmessagefilters?$select=sdkmessagefilterid,secondaryobjecttypecode,_sdkmessageid_value" +
				"&$filter=primaryobjecttypecode eq 'account' and iscustomprocessingstepallowed eq true and isvisible eq true" +
				"&$expand=sdkmessageid($select=name,isprivate)",
		]);
	});

	it("returns each message with its id, name and filter id, sorted by name", async () => {
		const { http } = createFakeHttp({
			"sdkmessagefilters?": {
				value: [
					filterOfTable(FILTER_B.toUpperCase(), MESSAGE_UPDATE.toUpperCase(), "Update"),
					filterOfTable(FILTER_C, MESSAGE_SCORE, "contoso_CalculateCreditScore"),
					filterOfTable(FILTER_A, MESSAGE_CREATE, "Create"),
				],
			},
		});
		await expect(pluginRegistrationOperations(http).listMessagesForTable({ table: "account" })).resolves.toEqual([
			{ id: MESSAGE_SCORE, name: "contoso_CalculateCreditScore", filterId: FILTER_C },
			{ id: MESSAGE_CREATE, name: "Create", filterId: FILTER_A },
			{ id: MESSAGE_UPDATE, name: "Update", filterId: FILTER_B },
		]);
	});

	it("leaves out private messages, the four that take no steps, and filters with no message", async () => {
		const { http } = createFakeHttp({
			"sdkmessagefilters?": {
				value: [
					filterOfTable(FILTER_A, MESSAGE_CREATE, "Create"),
					filterOfTable(FILTER_B, MESSAGE_INTERNAL, "RetrieveInternalState", { sdkmessageid: { name: "RetrieveInternalState", isprivate: true } }),
					filterOfTable(FILTER_C, MESSAGE_ASSIGN, "SetStateDynamicEntity"),
					filterOfTable(FILTER_D, MESSAGE_UPDATE, "Execute"),
					{ sdkmessagefilterid: FILTER_D, _sdkmessageid_value: null, sdkmessageid: null },
				],
			},
		});
		await expect(pluginRegistrationOperations(http).listMessagesForTable({ table: "account" })).resolves.toEqual([
			{ id: MESSAGE_CREATE, name: "Create", filterId: FILTER_A },
		]);
	});

	it("gives a message once, with the filter that has no secondary Table when there is one", async () => {
		const { http } = createFakeHttp({
			"sdkmessagefilters?": {
				value: [
					filterOfTable(FILTER_A, MESSAGE_ASSIGN, "Associate", { secondaryobjecttypecode: "contact" }),
					filterOfTable(FILTER_B, MESSAGE_ASSIGN, "Associate", { secondaryobjecttypecode: "none" }),
					filterOfTable(FILTER_C, MESSAGE_ASSIGN, "Associate", { secondaryobjecttypecode: "lead" }),
					filterOfTable(FILTER_D, MESSAGE_UPDATE, "Merge", { secondaryobjecttypecode: "lead" }),
				],
			},
		});
		await expect(pluginRegistrationOperations(http).listMessagesForTable({ table: "account" })).resolves.toEqual([
			{ id: MESSAGE_ASSIGN, name: "Associate", filterId: FILTER_B },
			{ id: MESSAGE_UPDATE, name: "Merge", filterId: FILTER_D },
		]);
	});

	it("follows every page and rejects a Table name that is not a logical name before any read", async () => {
		const pages = (_method: string, path: string): unknown =>
			decodeURIComponent(path).includes("$skiptoken")
				? { value: [filterOfTable(FILTER_B, MESSAGE_UPDATE, "Update")] }
				: { value: [filterOfTable(FILTER_A, MESSAGE_CREATE, "Create")], "@odata.nextLink": `${API_URL}sdkmessagefilters?$skiptoken=2` };
		const { http, calls } = createFakeHttp({ "sdkmessagefilters?": pages });
		const operations = pluginRegistrationOperations(http);
		await expect(operations.listMessagesForTable({ table: "account" })).resolves.toHaveLength(2);
		expect(calls).toHaveLength(2);
		await expect(operations.listMessagesForTable({ table: "account' or 1 eq 1" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toHaveLength(2);
	});
});

describe("pluginRegistrationOperations.listTablesForMessage", () => {
	const filterOfMessage = (filterId: string, table: string | null, secondary: string | null = "none") => ({
		sdkmessagefilterid: filterId,
		primaryobjecttypecode: table,
		secondaryobjecttypecode: secondary,
	});

	it("reads only the filters of that message that allow custom steps", async () => {
		const { http, calls } = createFakeHttp({ "sdkmessagefilters?": { value: [filterOfMessage(FILTER_A, "account")] } });
		await pluginRegistrationOperations(http).listTablesForMessage({ messageId: `{${MESSAGE_UPDATE.toUpperCase()}}` });
		expect(calls.map((call) => call.path)).toEqual([
			"sdkmessagefilters?$select=sdkmessagefilterid,primaryobjecttypecode,secondaryobjecttypecode" +
				`&$filter=_sdkmessageid_value eq ${MESSAGE_UPDATE} and iscustomprocessingstepallowed eq true and isvisible eq true`,
		]);
	});

	it("returns each Table with its filter id, sorted by logical name, for a message that needs a Table", async () => {
		const { http } = createFakeHttp({
			"sdkmessagefilters?": { value: [filterOfMessage(FILTER_B.toUpperCase(), "contact"), filterOfMessage(FILTER_A, "account")] },
		});
		await expect(pluginRegistrationOperations(http).listTablesForMessage({ messageId: MESSAGE_UPDATE })).resolves.toEqual({
			tables: [
				{ table: "account", filterId: FILTER_A },
				{ table: "contact", filterId: FILTER_B },
			],
			allowsNoTable: false,
			noTableFilterId: null,
		});
	});

	it.each([
		["the platform's 'none'", "none"],
		["an empty Table", ""],
		["no Table at all", null],
	])("says a message can be registered with no Table when a filter has %s", async (_label, table) => {
		const { http } = createFakeHttp({ "sdkmessagefilters?": { value: [filterOfMessage(FILTER_A, table)] } });
		await expect(pluginRegistrationOperations(http).listTablesForMessage({ messageId: MESSAGE_SCORE })).resolves.toEqual({
			tables: [],
			allowsNoTable: true,
			noTableFilterId: FILTER_A,
		});
	});

	it("says a message can be registered with no Table when it has no filter", async () => {
		const { http } = createFakeHttp({ "sdkmessagefilters?": { value: [] } });
		await expect(pluginRegistrationOperations(http).listTablesForMessage({ messageId: MESSAGE_UNBOUND })).resolves.toEqual({
			tables: [],
			allowsNoTable: true,
			noTableFilterId: null,
		});
	});

	it("keeps the Tables of a message that can also be registered with no Table", async () => {
		const { http } = createFakeHttp({ "sdkmessagefilters?": { value: [filterOfMessage(FILTER_A, "account"), filterOfMessage(FILTER_B, "none")] } });
		await expect(pluginRegistrationOperations(http).listTablesForMessage({ messageId: MESSAGE_ASSIGN })).resolves.toEqual({
			tables: [{ table: "account", filterId: FILTER_A }],
			allowsNoTable: true,
			noTableFilterId: FILTER_B,
		});
	});

	it("gives a Table once, with the filter that has no secondary Table when there is one", async () => {
		const { http } = createFakeHttp({
			"sdkmessagefilters?": {
				value: [
					filterOfMessage(FILTER_A, "account", "contact"),
					filterOfMessage(FILTER_B, "account", null),
					filterOfMessage(FILTER_C, "contact", "lead"),
					filterOfMessage(FILTER_D, "contact", "account"),
				],
			},
		});
		await expect(pluginRegistrationOperations(http).listTablesForMessage({ messageId: MESSAGE_ASSIGN })).resolves.toMatchObject({
			tables: [
				{ table: "account", filterId: FILTER_B },
				{ table: "contact", filterId: FILTER_C },
			],
			allowsNoTable: false,
		});
	});

	it("follows every page and rejects a bad id before any read", async () => {
		const pages = (_method: string, path: string): unknown =>
			decodeURIComponent(path).includes("$skiptoken")
				? { value: [filterOfMessage(FILTER_B, "contact")] }
				: { value: [filterOfMessage(FILTER_A, "account")], "@odata.nextLink": `${API_URL}sdkmessagefilters?$skiptoken=2` };
		const { http, calls } = createFakeHttp({ "sdkmessagefilters?": pages });
		const operations = pluginRegistrationOperations(http);
		const result = await operations.listTablesForMessage({ messageId: MESSAGE_UPDATE });
		expect(result.tables.map((entry) => entry.table)).toEqual(["account", "contact"]);
		expect(calls).toHaveLength(2);
		await expect(operations.listTablesForMessage({ messageId: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toHaveLength(2);
	});
});

describe("pluginRegistrationOperations.updateStep", () => {
	const FILTER = "12121212-1212-4212-8212-121212121212";
	const MESSAGE = "13131313-1313-4313-8313-131313131313";

	it("sends one PATCH with only the columns that changed", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).updateStep({ id: `{${STEP_UPDATE.toUpperCase()}}`, changes: { stage: 40 } });
		expect(calls).toEqual([{ method: "PATCH", path: `sdkmessageprocessingsteps(${STEP_UPDATE})`, body: { stage: 40 }, headers: { "If-Match": "*" } }]);
	});

	it("maps every column to its name on the step", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).updateStep({
			id: STEP_UPDATE,
			changes: {
				name: "Check credit",
				stage: 20,
				mode: 1,
				executionOrder: 3,
				filteringColumns: ["creditlimit", " Name "],
				description: "Checks the credit limit.",
				asyncAutoDelete: true,
				unsecureConfiguration: '{"limit":10}',
			},
		});
		expect(calls[0]?.body).toEqual({
			name: "Check credit",
			stage: 20,
			mode: 1,
			rank: 3,
			filteringattributes: "creditlimit,name",
			description: "Checks the credit limit.",
			asyncautodelete: true,
			configuration: '{"limit":10}',
		});
	});

	it("binds the Plug-in Type twice, the message, the filter and the user", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).updateStep({
			id: STEP_UPDATE,
			changes: { pluginTypeId: TYPE_ROLLUP.toUpperCase(), messageId: MESSAGE, filterId: FILTER, runAsUserId: USER },
		});
		expect(calls[0]?.body).toEqual({
			"eventhandler_plugintype@odata.bind": `/plugintypes(${TYPE_ROLLUP})`,
			"plugintypeid@odata.bind": `/plugintypes(${TYPE_ROLLUP})`,
			"sdkmessageid@odata.bind": `/sdkmessages(${MESSAGE})`,
			"sdkmessagefilterid@odata.bind": `/sdkmessagefilters(${FILTER})`,
			"impersonatinguserid@odata.bind": `/systemusers(${USER})`,
		});
	});

	it("removes the filter, the user and the text that was cleared", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).updateStep({
			id: STEP_UPDATE,
			changes: { filterId: null, runAsUserId: null, filteringColumns: [], description: null, unsecureConfiguration: null },
		});
		expect(calls[0]?.body).toEqual({
			"sdkmessagefilterid@odata.bind": null,
			"impersonatinguserid@odata.bind": null,
			filteringattributes: null,
			description: null,
			configuration: null,
		});
	});

	it("writes nothing when nothing changed, and rejects a bad value before any write", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		await operations.updateStep({ id: STEP_UPDATE, changes: {} });
		await expect(operations.updateStep({ id: "nope", changes: { stage: 40 } })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.updateStep({ id: STEP_UPDATE, changes: { messageId: "nope" } })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.updateStep({ id: STEP_UPDATE, changes: { executionOrder: 1.5 } })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.updateStep({ id: STEP_UPDATE, changes: { filteringColumns: ["name, x"] } })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toEqual([]);
	});

	it("fails with the platform's message", async () => {
		const refusal = JSON.stringify({ error: { code: "0x80040203", message: "Asynchronous steps are only valid in PostOperation." } });
		const { http } = createFakeHttp({
			"PATCH sdkmessageprocessingsteps": () => {
				throw new DataverseHttpError(400, "Bad Request", refusal);
			},
		});
		await expect(pluginRegistrationOperations(http).updateStep({ id: STEP_UPDATE, changes: { mode: 1 } })).rejects.toThrow(
			"Asynchronous steps are only valid in PostOperation."
		);
	});
});

describe("pluginRegistrationOperations.deleteStep", () => {
	it("deletes the step, then its secure configuration", async () => {
		const { http, calls } = createFakeHttp({
			[`GET sdkmessageprocessingsteps(${STEP_UPDATE})`]: { _sdkmessageprocessingstepsecureconfigid_value: SECURE.toUpperCase() },
		});
		await pluginRegistrationOperations(http).deleteStep({ id: STEP_UPDATE });
		expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
			`GET sdkmessageprocessingsteps(${STEP_UPDATE})?$select=_sdkmessageprocessingstepsecureconfigid_value`,
			`DELETE sdkmessageprocessingsteps(${STEP_UPDATE})`,
			`DELETE sdkmessageprocessingstepsecureconfigs(${SECURE})`,
		]);
	});

	it("deletes only the step when it has no secure configuration", async () => {
		const { http, calls } = createFakeHttp({
			[`GET sdkmessageprocessingsteps(${STEP_UPDATE})`]: { _sdkmessageprocessingstepsecureconfigid_value: null },
		});
		await pluginRegistrationOperations(http).deleteStep({ id: STEP_UPDATE });
		expect(calls.map((call) => call.method)).toEqual(["GET", "DELETE"]);
	});

	it("still succeeds when the secure configuration is gone already", async () => {
		const { http } = createFakeHttp({
			[`GET sdkmessageprocessingsteps(${STEP_UPDATE})`]: { _sdkmessageprocessingstepsecureconfigid_value: SECURE },
			"DELETE sdkmessageprocessingstepsecureconfigs": () => {
				throw new DataverseHttpError(404, "Not Found", "");
			},
		});
		await expect(pluginRegistrationOperations(http).deleteStep({ id: STEP_UPDATE })).resolves.toEqual({ secureConfigurationFailure: null });
	});

	it("still succeeds when the secure configuration cannot be deleted, and says so", async () => {
		const { http } = createFakeHttp({
			[`GET sdkmessageprocessingsteps(${STEP_UPDATE})`]: { _sdkmessageprocessingstepsecureconfigid_value: SECURE },
			"DELETE sdkmessageprocessingstepsecureconfigs": () => {
				throw new DataverseHttpError(403, "Forbidden", JSON.stringify({ error: { message: "No delete privilege." } }));
			},
		});
		const deletion = await pluginRegistrationOperations(http).deleteStep({ id: STEP_UPDATE });
		expect(deletion.secureConfigurationFailure).toContain("No delete privilege.");
	});

	it("fails with the platform's message and leaves the secure configuration alone when the step is not deleted", async () => {
		const refusal = JSON.stringify({ error: { code: "0x8004f026", message: "A managed step cannot be deleted." } });
		const { http, calls } = createFakeHttp({
			[`GET sdkmessageprocessingsteps(${STEP_UPDATE})`]: { _sdkmessageprocessingstepsecureconfigid_value: SECURE },
			"DELETE sdkmessageprocessingsteps(": () => {
				throw new DataverseHttpError(400, "Bad Request", refusal);
			},
		});
		await expect(pluginRegistrationOperations(http).deleteStep({ id: STEP_UPDATE })).rejects.toThrow("A managed step cannot be deleted.");
		expect(calls.map((call) => call.method)).toEqual(["GET", "DELETE"]);
	});

	it("rejects a bad id before any request", async () => {
		const { http, calls } = createFakeHttp();
		await expect(pluginRegistrationOperations(http).deleteStep({ id: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toEqual([]);
	});
});

describe("pluginRegistrationOperations, the secure configuration of a step", () => {
	const BIND = "sdkmessageprocessingstepsecureconfigid@odata.bind";

	it("creates the row first, then links the step to it", async () => {
		const { http, calls } = createFakeHttp({
			"POST sdkmessageprocessingstepsecureconfigs": { sdkmessageprocessingstepsecureconfigid: SECURE.toUpperCase(), secureconfig: "secret" },
		});
		const created = await pluginRegistrationOperations(http).createSecureConfiguration({ stepId: STEP_UPDATE, value: "secret" });
		expect(created).toEqual({ id: SECURE });
		expect(calls).toEqual([
			{
				method: "POST",
				path: "sdkmessageprocessingstepsecureconfigs",
				body: { secureconfig: "secret" },
				headers: { Prefer: "return=representation" },
			},
			{
				method: "PATCH",
				path: `sdkmessageprocessingsteps(${STEP_UPDATE})`,
				body: { [BIND]: `/sdkmessageprocessingstepsecureconfigs(${SECURE})` },
				headers: { "If-Match": "*" },
			},
		]);
	});

	it("deletes the new row again when the step cannot be linked, and fails with the platform's message", async () => {
		const { http, calls } = createFakeHttp({
			"POST sdkmessageprocessingstepsecureconfigs": { sdkmessageprocessingstepsecureconfigid: SECURE },
			"PATCH sdkmessageprocessingsteps": () => {
				throw new DataverseHttpError(400, "Bad Request", JSON.stringify({ error: { message: "The step cannot be changed." } }));
			},
		});
		await expect(pluginRegistrationOperations(http).createSecureConfiguration({ stepId: STEP_UPDATE, value: "secret" })).rejects.toThrow(
			"The step cannot be changed."
		);
		expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
			"POST sdkmessageprocessingstepsecureconfigs",
			`PATCH sdkmessageprocessingsteps(${STEP_UPDATE})`,
			`DELETE sdkmessageprocessingstepsecureconfigs(${SECURE})`,
		]);
	});

	it("fails when the platform does not return the new row, and rejects a bad step id before any write", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		await expect(operations.createSecureConfiguration({ stepId: STEP_UPDATE, value: "secret" })).rejects.toThrow("did not return");
		expect(calls).toHaveLength(1);
		await expect(operations.createSecureConfiguration({ stepId: "nope", value: "secret" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toHaveLength(1);
	});

	it("updates the text of the existing row", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).updateSecureConfiguration({ id: SECURE.toUpperCase(), value: "new secret" });
		expect(calls).toEqual([
			{ method: "PATCH", path: `sdkmessageprocessingstepsecureconfigs(${SECURE})`, body: { secureconfig: "new secret" }, headers: { "If-Match": "*" } },
		]);
	});

	it("removes the link from the step, then deletes the row", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).deleteSecureConfiguration({ stepId: STEP_UPDATE, id: SECURE });
		expect(calls).toEqual([
			{ method: "PATCH", path: `sdkmessageprocessingsteps(${STEP_UPDATE})`, body: { [BIND]: null }, headers: { "If-Match": "*" } },
			{ method: "DELETE", path: `sdkmessageprocessingstepsecureconfigs(${SECURE})`, body: undefined, headers: undefined },
		]);
	});

	it("does not delete the row when the link cannot be removed, and rejects bad ids before any write", async () => {
		const { http, calls } = createFakeHttp({
			"PATCH sdkmessageprocessingsteps": () => {
				throw new DataverseHttpError(403, "Forbidden", "");
			},
		});
		const operations = pluginRegistrationOperations(http);
		await expect(operations.deleteSecureConfiguration({ stepId: STEP_UPDATE, id: SECURE })).rejects.toThrow("403 Forbidden");
		expect(calls).toHaveLength(1);
		await expect(operations.deleteSecureConfiguration({ stepId: STEP_UPDATE, id: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.updateSecureConfiguration({ id: "nope", value: "x" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toHaveLength(1);
	});
});

describe("pluginRegistrationOperations, the Images of a step", () => {
	const IMAGES = "sdkmessageprocessingstepimages";
	const STEP_BIND = "sdkmessageprocessingstepid@odata.bind";
	const create = {
		stepId: STEP_UPDATE.toUpperCase(),
		type: "PreImage" as const,
		entityAlias: "Before",
		columns: ["name", "creditlimit"],
		messagePropertyName: "Target",
	};

	it("creates an Image with one POST that binds the step and sends the name equal to the entity alias", async () => {
		const { http, calls } = createFakeHttp({ [`POST ${IMAGES}`]: { sdkmessageprocessingstepimageid: IMAGE_PRE.toUpperCase() } });
		await expect(pluginRegistrationOperations(http).createImage(create)).resolves.toEqual({ id: IMAGE_PRE });
		expect(calls).toEqual([
			{
				method: "POST",
				path: IMAGES,
				body: {
					[STEP_BIND]: `/sdkmessageprocessingsteps(${STEP_UPDATE})`,
					imagetype: 0,
					name: "Before",
					entityalias: "Before",
					messagepropertyname: "Target",
					attributes: "name,creditlimit",
				},
				headers: { Prefer: "return=representation" },
			},
		]);
	});

	it("leaves the Columns out of the POST for an Image with every Column, and sends the code of each type", async () => {
		const { http, calls } = createFakeHttp({ [`POST ${IMAGES}`]: { sdkmessageprocessingstepimageid: IMAGE_POST } });
		const operations = pluginRegistrationOperations(http);
		await operations.createImage({ ...create, type: "PostImage", columns: [], messagePropertyName: "Id" });
		await operations.createImage({ ...create, type: "Both", columns: [] });
		expect(calls.map((call) => call.body)).toEqual([
			{ [STEP_BIND]: `/sdkmessageprocessingsteps(${STEP_UPDATE})`, imagetype: 1, name: "Before", entityalias: "Before", messagepropertyname: "Id" },
			{ [STEP_BIND]: `/sdkmessageprocessingsteps(${STEP_UPDATE})`, imagetype: 2, name: "Before", entityalias: "Before", messagepropertyname: "Target" },
		]);
	});

	it("fails when the platform does not return the new Image, and with the platform's message when it refuses", async () => {
		const silent = createFakeHttp();
		await expect(pluginRegistrationOperations(silent.http).createImage(create)).rejects.toThrow("did not return the new Image");
		const refusing = createFakeHttp({
			[`POST ${IMAGES}`]: () => {
				throw new DataverseHttpError(400, "Bad Request", JSON.stringify({ error: { message: "PreImage is not supported for Create." } }));
			},
		});
		await expect(pluginRegistrationOperations(refusing.http).createImage(create)).rejects.toThrow("PreImage is not supported for Create.");
	});

	it("rejects a bad step, Column, type, alias or request property before any write", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		const bad = [
			{ ...create, stepId: "nope" },
			{ ...create, columns: ["name", "credit limit"] },
			{ ...create, type: "Sideways" as never },
			{ ...create, entityAlias: " " },
			{ ...create, messagePropertyName: "" },
		];
		for (const request of bad) {
			await expect(operations.createImage(request)).rejects.toMatchObject({ code: "InvalidArgument" });
		}
		await expect(operations.updateImage({ id: "nope", changes: { columns: [] } })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.updateImage({ id: IMAGE_PRE, changes: { entityAlias: "" } })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.deleteImage({ id: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toEqual([]);
	});

	it("updates an Image with one PATCH of only the columns that changed", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		await operations.updateImage({ id: IMAGE_PRE.toUpperCase(), changes: { columns: ["name"] } });
		await operations.updateImage({ id: IMAGE_PRE, changes: { columns: [] } });
		await operations.updateImage({ id: IMAGE_PRE, changes: { type: "PostImage", entityAlias: "After", messagePropertyName: "EntityMoniker" } });
		await operations.updateImage({ id: IMAGE_PRE, changes: {} });
		expect(calls).toEqual([
			{ method: "PATCH", path: `${IMAGES}(${IMAGE_PRE})`, body: { attributes: "name" }, headers: { "If-Match": "*" } },
			{ method: "PATCH", path: `${IMAGES}(${IMAGE_PRE})`, body: { attributes: null }, headers: { "If-Match": "*" } },
			{
				method: "PATCH",
				path: `${IMAGES}(${IMAGE_PRE})`,
				body: { imagetype: 1, name: "After", entityalias: "After", messagepropertyname: "EntityMoniker" },
				headers: { "If-Match": "*" },
			},
		]);
	});

	it("deletes an Image with one DELETE, and fails with the platform's message", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).deleteImage({ id: IMAGE_POST.toUpperCase() });
		expect(calls).toEqual([{ method: "DELETE", path: `${IMAGES}(${IMAGE_POST})`, body: undefined, headers: undefined }]);
		const refusing = createFakeHttp({
			[`DELETE ${IMAGES}`]: () => {
				throw new DataverseHttpError(403, "Forbidden", "");
			},
		});
		await expect(pluginRegistrationOperations(refusing.http).deleteImage({ id: IMAGE_POST })).rejects.toThrow("403 Forbidden");
	});
});

describe("pluginRegistrationOperations, the solution for new registrations", () => {
	const SOLUTION_HEADER = "MSCRM.SolutionUniqueName";
	const SOLUTIONS_PATH =
		"solutions?$select=uniquename,friendlyname,ismanaged,isvisible&$filter=(ismanaged eq false and isvisible eq true) or uniquename eq 'Default'&$expand=publisherid($select=customizationprefix)";
	const solution = (uniquename: string, friendlyname: string | null, prefix: string | null, overrides: Record<string, unknown> = {}) => ({
		uniquename,
		friendlyname,
		ismanaged: false,
		isvisible: true,
		publisherid: prefix === null ? null : { customizationprefix: prefix },
		...overrides,
	});
	const image = {
		stepId: STEP_UPDATE,
		type: "PreImage" as const,
		entityAlias: "Before",
		columns: ["name"],
		messagePropertyName: "Target",
	};

	it("lists the unmanaged, visible solutions with one request, the Default Solution first and the others by friendly name", async () => {
		const { http, calls } = createFakeHttp({
			"solutions?": {
				value: [
					solution("ContosoPlugins", "Contoso Plug-ins", "contoso"),
					solution("Default", "Default Solution", "new"),
					solution("ContosoCore", "Contoso Core", "contoso"),
					solution("contoso_untitled", null, " cfs "),
				],
			},
		});
		await expect(pluginRegistrationOperations(http).listSolutions()).resolves.toEqual([
			{ uniqueName: "Default", friendlyName: "Default Solution", publisherPrefix: "new", isDefault: true },
			{ uniqueName: "ContosoCore", friendlyName: "Contoso Core", publisherPrefix: "contoso", isDefault: false },
			{ uniqueName: "ContosoPlugins", friendlyName: "Contoso Plug-ins", publisherPrefix: "contoso", isDefault: false },
			{ uniqueName: "contoso_untitled", friendlyName: "contoso_untitled", publisherPrefix: "cfs", isDefault: false },
		]);
		expect(calls).toEqual([{ method: "GET", path: SOLUTIONS_PATH, body: undefined, headers: undefined }]);
	});

	it("leaves out a managed or hidden solution the platform returns anyway, and a row with no unique name", async () => {
		const { http } = createFakeHttp({
			"solutions?": {
				value: [
					solution("FabrikamIntegration", "Fabrikam Integration", "fabrikam", { ismanaged: true }),
					solution("Active", "Active Solution", "new", { isvisible: false }),
					solution("", "Nameless", "new"),
					solution("default", "Default Solution", null, { isvisible: false }),
				],
			},
		});
		await expect(pluginRegistrationOperations(http).listSolutions()).resolves.toEqual([
			{ uniqueName: "default", friendlyName: "Default Solution", publisherPrefix: null, isDefault: true },
		]);
	});

	it("offers the Default Solution when the platform returns none, and reads every page", async () => {
		const { http, calls } = createFakeHttp({
			"solutions?": (_method: string, path: string) =>
				path.includes("skiptoken")
					? { value: [solution("ContosoCore", "Contoso Core", "contoso")] }
					: { value: [solution("ContosoPlugins", "Contoso Plug-ins", "contoso")], "@odata.nextLink": `${API_URL}solutions?$skiptoken=2` },
		});
		const solutions = await pluginRegistrationOperations(http).listSolutions();
		expect(solutions.map((entry) => [entry.uniqueName, entry.publisherPrefix, entry.isDefault])).toEqual([
			["Default", null, true],
			["ContosoCore", "contoso", false],
			["ContosoPlugins", "contoso", false],
		]);
		expect(calls).toHaveLength(2);
	});

	it("reads the solutions that hold a step from its solution components of type 92", async () => {
		const { http, calls } = createFakeHttp({
			"solutioncomponents?": {
				value: [
					{ solutionid: solution("FabrikamIntegration", "Fabrikam Integration", null, { ismanaged: true }) },
					{ solutionid: solution("Active", "Active Solution", null, { isvisible: false }) },
					{ solutionid: solution("ContosoCore", "Contoso Core", null) },
					{ solutionid: solution("Default", "Default Solution", null) },
					{ solutionid: solution("ContosoCore", "Contoso Core", null) },
					{ solutionid: null },
				],
			},
		});
		await expect(pluginRegistrationOperations(http).getStepSolutions({ id: STEP_UPDATE.toUpperCase() })).resolves.toEqual([
			{ uniqueName: "Default", friendlyName: "Default Solution", isManaged: false, isDefault: true },
			{ uniqueName: "ContosoCore", friendlyName: "Contoso Core", isManaged: false, isDefault: false },
			{ uniqueName: "FabrikamIntegration", friendlyName: "Fabrikam Integration", isManaged: true, isDefault: false },
		]);
		expect(calls.map((call) => call.path)).toEqual([
			`solutioncomponents?$select=solutioncomponentid&$filter=objectid eq ${STEP_UPDATE} and componenttype eq 92&$expand=solutionid($select=uniquename,friendlyname,ismanaged,isvisible)`,
		]);
	});

	it("answers with no solution for a step the platform lists no component for, and rejects a bad id before the request", async () => {
		const { http, calls } = createFakeHttp({ "solutioncomponents?": { value: [] } });
		const operations = pluginRegistrationOperations(http);
		await expect(operations.getStepSolutions({ id: STEP_UPDATE })).resolves.toEqual([]);
		await expect(operations.getStepSolutions({ id: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toHaveLength(1);
	});

	it("adds a step to a solution with AddSolutionComponent, component type 92, and no required components", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).addStepToSolution({ id: STEP_UPDATE.toUpperCase(), solution: " ContosoCore " });
		expect(calls).toEqual([
			{
				method: "POST",
				path: "AddSolutionComponent",
				body: { ComponentId: STEP_UPDATE, ComponentType: 92, SolutionUniqueName: "ContosoCore", AddRequiredComponents: false },
				headers: undefined,
			},
		]);
	});

	it("refuses the Default Solution, an empty solution and a bad step before any request, and fails with the platform's message", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		await expect(operations.addStepToSolution({ id: STEP_UPDATE, solution: "Default" })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.addStepToSolution({ id: STEP_UPDATE, solution: "  " })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.addStepToSolution({ id: "nope", solution: "ContosoCore" })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toEqual([]);
		const refusing = createFakeHttp({
			"POST AddSolutionComponent": () => {
				throw new DataverseHttpError(400, "Bad Request", JSON.stringify({ error: { message: "Solution ContosoGone does not exist." } }));
			},
		});
		await expect(pluginRegistrationOperations(refusing.http).addStepToSolution({ id: STEP_UPDATE, solution: "ContosoGone" })).rejects.toThrow(
			"Solution ContosoGone does not exist."
		);
	});

	it("creates an Image in the chosen solution with the solution header", async () => {
		const { http, calls } = createFakeHttp({ "POST sdkmessageprocessingstepimages": { sdkmessageprocessingstepimageid: IMAGE_PRE } });
		await pluginRegistrationOperations(http).createImage({ ...image, solution: " ContosoCore " });
		expect(calls.map((call) => call.headers)).toEqual([{ Prefer: "return=representation", [SOLUTION_HEADER]: "ContosoCore" }]);
		expect(calls[0]?.body).not.toHaveProperty("solution");
	});

	it.each([
		["the Default Solution", { solution: "Default" }],
		["the Default Solution in another casing", { solution: "default" }],
		["no solution", {}],
		["a null solution", { solution: null }],
		["an empty solution", { solution: " " }],
	])("sends no solution header on a create for %s", async (_label, target) => {
		const { http, calls } = createFakeHttp({ "POST sdkmessageprocessingstepimages": { sdkmessageprocessingstepimageid: IMAGE_PRE } });
		await pluginRegistrationOperations(http).createImage({ ...image, ...target });
		expect(calls.map((call) => call.headers)).toEqual([{ Prefer: "return=representation" }]);
	});

	it("sends no solution header for a secure configuration, which the platform keeps out of solutions", async () => {
		const { http, calls } = createFakeHttp({ "POST sdkmessageprocessingstepsecureconfigs": { sdkmessageprocessingstepsecureconfigid: SECURE } });
		await pluginRegistrationOperations(http).createSecureConfiguration({ stepId: STEP_UPDATE, value: "secret" });
		expect(calls.map((call) => call.headers)).toEqual([{ Prefer: "return=representation" }, { "If-Match": "*" }]);
	});
});

describe("pluginRegistrationOperations.createStep", () => {
	const STEPS = "sdkmessageprocessingsteps";
	const SOLUTION_HEADER = "MSCRM.SolutionUniqueName";
	const FILTER = "12121212-1212-4212-8212-121212121212";
	const MESSAGE = "13131313-1313-4313-8313-131313131313";
	const created = { [`POST ${STEPS}`]: { sdkmessageprocessingstepid: STEP_UPDATE.toUpperCase() } };
	const step = {
		name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
		pluginTypeId: TYPE_CREDIT.toUpperCase(),
		messageId: MESSAGE,
		filterId: FILTER,
		stage: 20,
		mode: 0,
		executionOrder: 1,
		filteringColumns: [],
		description: null,
		runAsUserId: null,
		asyncAutoDelete: false,
		unsecureConfiguration: null,
		secureConfigurationId: null,
	};

	it("creates the step with one POST that binds the Plug-in Type twice, the message and the filter, for the server only", async () => {
		const { http, calls } = createFakeHttp(created);
		expect(await pluginRegistrationOperations(http).createStep(step)).toEqual({ id: STEP_UPDATE });
		expect(calls).toEqual([
			{
				method: "POST",
				path: STEPS,
				body: {
					name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
					"eventhandler_plugintype@odata.bind": `/plugintypes(${TYPE_CREDIT})`,
					"plugintypeid@odata.bind": `/plugintypes(${TYPE_CREDIT})`,
					"sdkmessageid@odata.bind": `/sdkmessages(${MESSAGE})`,
					"sdkmessagefilterid@odata.bind": `/sdkmessagefilters(${FILTER})`,
					stage: 20,
					mode: 0,
					rank: 1,
					asyncautodelete: false,
					supporteddeployment: 0,
				},
				headers: { Prefer: "return=representation" },
			},
		]);
	});

	it("sends the filtering Columns, the description, the configuration, the user and the secure configuration only when there are any", async () => {
		const { http, calls } = createFakeHttp(created);
		await pluginRegistrationOperations(http).createStep({
			...step,
			filterId: null,
			stage: 40,
			mode: 1,
			executionOrder: 7,
			filteringColumns: ["name", "creditlimit"],
			description: "Why",
			runAsUserId: USER,
			asyncAutoDelete: true,
			unsecureConfiguration: "{}",
			secureConfigurationId: SECURE.toUpperCase(),
		});
		expect(calls[0]?.body).toEqual({
			name: "Contoso.Plugins.ValidateCreditLimit: Update of account",
			"eventhandler_plugintype@odata.bind": `/plugintypes(${TYPE_CREDIT})`,
			"plugintypeid@odata.bind": `/plugintypes(${TYPE_CREDIT})`,
			"sdkmessageid@odata.bind": `/sdkmessages(${MESSAGE})`,
			stage: 40,
			mode: 1,
			rank: 7,
			filteringattributes: "name,creditlimit",
			description: "Why",
			"impersonatinguserid@odata.bind": `/systemusers(${USER})`,
			asyncautodelete: true,
			configuration: "{}",
			supporteddeployment: 0,
			"sdkmessageprocessingstepsecureconfigid@odata.bind": `/sdkmessageprocessingstepsecureconfigs(${SECURE})`,
		});
	});

	it("creates the step in the chosen solution with the solution header, and sends none for the Default Solution", async () => {
		const { http, calls } = createFakeHttp(created);
		const operations = pluginRegistrationOperations(http);
		await operations.createStep({ ...step, solution: " ContosoCore " });
		await operations.createStep({ ...step, solution: "Default" });
		await operations.createStep({ ...step, solution: null });
		expect(calls.map((call) => call.headers)).toEqual([
			{ Prefer: "return=representation", [SOLUTION_HEADER]: "ContosoCore" },
			{ Prefer: "return=representation" },
			{ Prefer: "return=representation" },
		]);
		expect(calls[0]?.body).not.toHaveProperty("solution");
	});

	it("fails with the platform's message, and when the platform does not return the new step", async () => {
		const refusing = createFakeHttp({
			[`POST ${STEPS}`]: () => {
				throw new DataverseHttpError(400, "Bad Request", JSON.stringify({ error: { message: "The message does not allow custom steps." } }));
			},
		});
		await expect(pluginRegistrationOperations(refusing.http).createStep(step)).rejects.toThrow("The message does not allow custom steps.");
		await expect(pluginRegistrationOperations(createFakeHttp().http).createStep(step)).rejects.toThrow("did not return");
	});

	it("rejects a bad id, Column, number or an empty name before any write", async () => {
		const { http, calls } = createFakeHttp(created);
		const operations = pluginRegistrationOperations(http);
		await expect(operations.createStep({ ...step, pluginTypeId: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.createStep({ ...step, messageId: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.createStep({ ...step, filterId: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.createStep({ ...step, runAsUserId: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.createStep({ ...step, secureConfigurationId: "nope" })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.createStep({ ...step, filteringColumns: ["not a column"] })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.createStep({ ...step, executionOrder: 1.5 })).rejects.toMatchObject({ code: "InvalidArgument" });
		await expect(operations.createStep({ ...step, name: " " })).rejects.toMatchObject({ code: "InvalidArgument" });
		expect(calls).toEqual([]);
	});
});

describe("pluginRegistrationOperations, a secure configuration for a step that does not exist yet", () => {
	it("creates the row alone when there is no step to link", async () => {
		const { http, calls } = createFakeHttp({
			"POST sdkmessageprocessingstepsecureconfigs": { sdkmessageprocessingstepsecureconfigid: SECURE.toUpperCase() },
		});
		expect(await pluginRegistrationOperations(http).createSecureConfiguration({ stepId: null, value: "secret" })).toEqual({ id: SECURE });
		expect(calls).toEqual([
			{ method: "POST", path: "sdkmessageprocessingstepsecureconfigs", body: { secureconfig: "secret" }, headers: { Prefer: "return=representation" } },
		]);
	});

	it("deletes a row that no step uses with one DELETE, and fails with the platform's message", async () => {
		const { http, calls } = createFakeHttp();
		await pluginRegistrationOperations(http).deleteSecureConfiguration({ stepId: null, id: SECURE.toUpperCase() });
		expect(calls).toEqual([{ method: "DELETE", path: `sdkmessageprocessingstepsecureconfigs(${SECURE})`, body: undefined, headers: undefined }]);
		const refusing = createFakeHttp({
			"DELETE sdkmessageprocessingstepsecureconfigs": () => {
				throw new DataverseHttpError(403, "Forbidden", "");
			},
		});
		await expect(pluginRegistrationOperations(refusing.http).deleteSecureConfiguration({ stepId: null, id: SECURE })).rejects.toThrow("403 Forbidden");
	});
});

describe("pluginRegistrationOperations, updating and unregistering", () => {
	it("updates a Package and an Assembly with the content alone", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		await operations.updatePackage({ id: `{${PACKAGE.toUpperCase()}}`, content: "UEsDBA==" });
		await operations.updateAssembly({ id: CLASSIC_ASSEMBLY, content: "TVqQAA==" });
		expect(calls).toEqual([
			{ method: "PATCH", path: `pluginpackages(${PACKAGE})`, body: { content: "UEsDBA==" }, headers: { "If-Match": "*" } },
			{ method: "PATCH", path: `pluginassemblies(${CLASSIC_ASSEMBLY})`, body: { content: "TVqQAA==" }, headers: { "If-Match": "*" } },
		]);
	});

	it("deletes a Package, an Assembly and a Plug-in Type with one request each", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		await operations.deletePackage({ id: PACKAGE });
		await operations.deleteAssembly({ id: CLASSIC_ASSEMBLY });
		await operations.deletePluginType({ id: TYPE_ROLLUP });
		expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
			`DELETE pluginpackages(${PACKAGE})`,
			`DELETE pluginassemblies(${CLASSIC_ASSEMBLY})`,
			`DELETE plugintypes(${TYPE_ROLLUP})`,
		]);
	});

	it("rejects empty content and a bad id before any request", async () => {
		const { http, calls } = createFakeHttp();
		const operations = pluginRegistrationOperations(http);
		const invalid = { code: "InvalidArgument" };
		await expect(operations.updatePackage({ id: PACKAGE, content: "" })).rejects.toMatchObject(invalid);
		await expect(operations.updateAssembly({ id: CLASSIC_ASSEMBLY, content: "" })).rejects.toMatchObject(invalid);
		await expect(operations.updatePackage({ id: "nope", content: "UEsDBA==" })).rejects.toMatchObject(invalid);
		await expect(operations.updateAssembly({ id: "nope", content: "TVqQAA==" })).rejects.toMatchObject(invalid);
		await expect(operations.deletePackage({ id: "nope" })).rejects.toMatchObject(invalid);
		await expect(operations.deleteAssembly({ id: "nope" })).rejects.toMatchObject(invalid);
		await expect(operations.deletePluginType({ id: "nope" })).rejects.toMatchObject(invalid);
		expect(calls).toEqual([]);
	});

	it("passes on the platform's message when an update is rejected", async () => {
		const { http } = createFakeHttp({
			"PATCH pluginpackages": () => {
				throw new DataverseHttpError(400, "Bad Request", JSON.stringify({ error: { message: "A removed type is used by a step." } }));
			},
		});
		await expect(pluginRegistrationOperations(http).updatePackage({ id: PACKAGE, content: "UEsDBA==" })).rejects.toThrow(
			"A removed type is used by a step."
		);
	});
});

describe("pluginRegistrationOperations.registerPackage", () => {
	const SOLUTION_HEADER = "MSCRM.SolutionUniqueName";
	const created = { "POST pluginpackages": { pluginpackageid: PACKAGE.toUpperCase() } };
	const request = { name: "contoso_Contoso.Billing", version: "1.0.0", content: "UEsDBA==" };

	it("creates the Package with one POST in the chosen solution, and asks for the id alone", async () => {
		const { http, calls } = createFakeHttp(created);
		await expect(pluginRegistrationOperations(http).registerPackage({ ...request, solution: " ContosoCore " })).resolves.toEqual({ id: PACKAGE });
		expect(calls).toEqual([
			{
				method: "POST",
				path: "pluginpackages?$select=pluginpackageid",
				body: { name: "contoso_Contoso.Billing", uniquename: "contoso_Contoso.Billing", version: "1.0.0", content: "UEsDBA==" },
				headers: { Prefer: "return=representation", [SOLUTION_HEADER]: "ContosoCore" },
			},
		]);
	});

	it("sends no solution header for the Default Solution", async () => {
		const { http, calls } = createFakeHttp(created);
		await pluginRegistrationOperations(http).registerPackage({ ...request, solution: "Default" });
		await pluginRegistrationOperations(http).registerPackage(request);
		expect(calls.map((call) => call.headers)).toEqual([{ Prefer: "return=representation" }, { Prefer: "return=representation" }]);
	});

	it("rejects an empty name, version or content before any request", async () => {
		const { http, calls } = createFakeHttp(created);
		const operations = pluginRegistrationOperations(http);
		for (const empty of [{ name: " " }, { version: "" }, { content: "" }]) {
			await expect(operations.registerPackage({ ...request, ...empty })).rejects.toMatchObject({ code: "InvalidArgument" });
		}
		expect(calls).toEqual([]);
	});

	it("fails with the platform's message, and when the platform does not return the new Package", async () => {
		const refusing = createFakeHttp({
			"POST pluginpackages": () => {
				throw new DataverseHttpError(400, "Bad Request", JSON.stringify({ error: { message: "The package holds no plug-ins." } }));
			},
		});
		await expect(pluginRegistrationOperations(refusing.http).registerPackage(request)).rejects.toThrow("The package holds no plug-ins.");
		await expect(pluginRegistrationOperations(createFakeHttp().http).registerPackage(request)).rejects.toThrow("did not return the new Package");
	});
});
