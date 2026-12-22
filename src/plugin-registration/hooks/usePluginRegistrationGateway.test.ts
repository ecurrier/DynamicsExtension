import { describe, expect, it, vi } from "vitest";

import { createGateway } from "@/shared/connections";
import { type Environment } from "@/shared/storage";
import { REGISTRATION_COMPONENT_NAMES } from "@/shared/types";
import { createFakeHttp } from "@/test/fakeHttp";

import { pluginRegistrationGateway } from "./usePluginRegistrationGateway";

const fake = vi.hoisted(() => ({ http: null as unknown }));

const mocks = vi.hoisted(() => ({
	invoke: vi.fn(async () => null),
	getEnvironmentHttp: vi.fn(async () => fake.http),
}));

vi.mock("@/messaging/client", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	invoke: mocks.invoke,
}));

vi.mock("@/shared/connections/environmentHttp", () => ({ getEnvironmentHttp: mocks.getEnvironmentHttp }));

const environment: Environment = {
	id: "env-1",
	name: "Dev",
	environmentType: "Commercial",
	modelDrivenAppUrl: "https://org.crm.dynamics.com/",
	powerPagesUrl: "",
	environmentId: "",
	notes: "",
	servicePrincipalId: null,
	alert: null,
};

const STEP = "11111111-1111-4111-8111-111111111111";
const SECURE = "22222222-2222-4222-8222-222222222222";
const IMAGE = "33333333-3333-4333-8333-333333333333";
const LAYERS = { id: STEP, componentName: REGISTRATION_COMPONENT_NAMES.step };

describe("pluginRegistrationGateway", () => {
	it("sends every operation to the page as a command of the pluginRegistration namespace", async () => {
		const gateway = createGateway(pluginRegistrationGateway, { kind: "page", tabId: 4, ready: true });
		await gateway.ops.getRegistration();
		await gateway.ops.getStep({ id: STEP });
		await gateway.ops.getLayers(LAYERS);
		expect(mocks.invoke).toHaveBeenNthCalledWith(1, 4, "pluginRegistration.getRegistration", undefined, { timeoutMs: 90_000 });
		expect(mocks.invoke).toHaveBeenNthCalledWith(2, 4, "pluginRegistration.getStep", { id: STEP }, { timeoutMs: undefined });
		expect(mocks.invoke).toHaveBeenNthCalledWith(3, 4, "pluginRegistration.getLayers", LAYERS, { timeoutMs: undefined });
		await gateway.ops.setStepState({ ids: [STEP], enabled: false });
		expect(mocks.invoke).toHaveBeenNthCalledWith(4, 4, "pluginRegistration.setStepState", { ids: [STEP], enabled: false }, { timeoutMs: 120_000 });
		expect(gateway.key("getRegistration")).toEqual(["page", 4, "pluginRegistration.getRegistration", null]);
	});

	it("sends the reads behind the step pickers to the page", async () => {
		mocks.invoke.mockClear();
		const gateway = createGateway(pluginRegistrationGateway, { kind: "page", tabId: 4, ready: true });
		await gateway.ops.listMessages();
		await gateway.ops.listMessagesForTable({ table: "account" });
		await gateway.ops.listTablesForMessage({ messageId: STEP });
		expect(mocks.invoke.mock.calls).toEqual([
			[4, "pluginRegistration.listMessages", undefined, { timeoutMs: 90_000 }],
			[4, "pluginRegistration.listMessagesForTable", { table: "account" }, { timeoutMs: undefined }],
			[4, "pluginRegistration.listTablesForMessage", { messageId: STEP }, { timeoutMs: undefined }],
		]);
	});

	it("reads the Registration over the Environment's own http", async () => {
		const { http, calls } = createFakeHttp({ "?": { value: [] } });
		fake.http = http;
		const gateway = createGateway(pluginRegistrationGateway, { kind: "environment", environment });
		await expect(gateway.ops.getRegistration()).resolves.toEqual({ packages: [], assemblies: [], pluginTypes: [], steps: [] });
		expect(mocks.getEnvironmentHttp).toHaveBeenCalledWith(environment, { timeoutMs: 90_000 });
		expect(calls).toHaveLength(5);
		await expect(gateway.ops.setStepState({ ids: [STEP], enabled: true })).resolves.toEqual({ updated: 1, failed: [] });
		expect(mocks.getEnvironmentHttp).toHaveBeenLastCalledWith(environment, { timeoutMs: 120_000 });
		expect(calls[5]).toMatchObject({ method: "PATCH", path: `sdkmessageprocessingsteps(${STEP})`, body: { statecode: 0, statuscode: 1 } });
		expect(gateway.key("getStep", { id: STEP })).toEqual(["connection", "env-1", "pluginRegistration.getStep", { id: STEP }]);
	});

	it("reads the messages and their Tables over the Environment's own http", async () => {
		const { http, calls } = createFakeHttp({ "?": { value: [] } });
		fake.http = http;
		const gateway = createGateway(pluginRegistrationGateway, { kind: "environment", environment });
		await expect(gateway.ops.listMessages()).resolves.toEqual([]);
		expect(mocks.getEnvironmentHttp).toHaveBeenLastCalledWith(environment, { timeoutMs: 90_000 });
		await expect(gateway.ops.listMessagesForTable({ table: "account" })).resolves.toEqual([]);
		await expect(gateway.ops.listTablesForMessage({ messageId: STEP })).resolves.toEqual({ tables: [], allowsNoTable: true, noTableFilterId: null });
		expect(calls.map((call) => call.path.split("?")[0])).toEqual(["sdkmessages", "customapis", "sdkmessagefilters", "sdkmessagefilters"]);
	});

	it("sends the writes of a step and its secure configuration to the page", async () => {
		mocks.invoke.mockClear();
		const gateway = createGateway(pluginRegistrationGateway, { kind: "page", tabId: 4, ready: true });
		const update = { id: STEP, changes: { stage: 40 } };
		await gateway.ops.updateStep(update);
		await gateway.ops.deleteStep({ id: STEP });
		await gateway.ops.createSecureConfiguration({ stepId: STEP, value: "secret" });
		await gateway.ops.updateSecureConfiguration({ id: SECURE, value: "secret" });
		await gateway.ops.deleteSecureConfiguration({ stepId: STEP, id: SECURE });
		expect(mocks.invoke.mock.calls).toEqual([
			[4, "pluginRegistration.updateStep", update, { timeoutMs: undefined }],
			[4, "pluginRegistration.deleteStep", { id: STEP }, { timeoutMs: undefined }],
			[4, "pluginRegistration.createSecureConfiguration", { stepId: STEP, value: "secret" }, { timeoutMs: undefined }],
			[4, "pluginRegistration.updateSecureConfiguration", { id: SECURE, value: "secret" }, { timeoutMs: undefined }],
			[4, "pluginRegistration.deleteSecureConfiguration", { stepId: STEP, id: SECURE }, { timeoutMs: undefined }],
		]);
	});

	it("gives the uploads and the deletes of a Package and an Assembly more time, on both Connections", async () => {
		mocks.invoke.mockClear();
		const page = createGateway(pluginRegistrationGateway, { kind: "page", tabId: 4, ready: true });
		const update = { id: STEP, content: "UEsDBA==" };
		await page.ops.updatePackage(update);
		await page.ops.updateAssembly(update);
		await page.ops.deletePackage({ id: STEP });
		await page.ops.deleteAssembly({ id: STEP });
		await page.ops.deletePluginType({ id: STEP });
		expect(mocks.invoke.mock.calls).toEqual([
			[4, "pluginRegistration.updatePackage", update, { timeoutMs: 180_000 }],
			[4, "pluginRegistration.updateAssembly", update, { timeoutMs: 180_000 }],
			[4, "pluginRegistration.deletePackage", { id: STEP }, { timeoutMs: 120_000 }],
			[4, "pluginRegistration.deleteAssembly", { id: STEP }, { timeoutMs: 120_000 }],
			[4, "pluginRegistration.deletePluginType", { id: STEP }, { timeoutMs: undefined }],
		]);
		const { http, calls } = createFakeHttp();
		fake.http = http;
		const gateway = createGateway(pluginRegistrationGateway, { kind: "environment", environment });
		await gateway.ops.updateAssembly(update);
		expect(mocks.getEnvironmentHttp).toHaveBeenLastCalledWith(environment, { timeoutMs: 180_000 });
		expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([`PATCH pluginassemblies(${STEP})`]);
	});

	it("gives the registration of a Package the most time, on both Connections", async () => {
		mocks.invoke.mockClear();
		const request = { name: "contoso_Contoso.Billing", version: "1.0.0", content: "UEsDBA==", solution: "ContosoCore" };
		await createGateway(pluginRegistrationGateway, { kind: "page", tabId: 4, ready: true }).ops.registerPackage(request);
		expect(mocks.invoke.mock.calls).toEqual([[4, "pluginRegistration.registerPackage", request, { timeoutMs: 300_000 }]]);
		const { http } = createFakeHttp({ "POST pluginpackages": { pluginpackageid: STEP } });
		fake.http = http;
		await expect(createGateway(pluginRegistrationGateway, { kind: "environment", environment }).ops.registerPackage(request)).resolves.toEqual({
			id: STEP,
		});
		expect(mocks.getEnvironmentHttp).toHaveBeenLastCalledWith(environment, { timeoutMs: 300_000 });
	});

	it("sends the writes of an Image to the page, and over the Environment's own http", async () => {
		mocks.invoke.mockClear();
		const create = { stepId: STEP, type: "PreImage" as const, entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" };
		const update = { id: IMAGE, changes: { columns: [] } };
		const page = createGateway(pluginRegistrationGateway, { kind: "page", tabId: 4, ready: true });
		await page.ops.createImage(create);
		await page.ops.updateImage(update);
		await page.ops.deleteImage({ id: IMAGE });
		expect(mocks.invoke.mock.calls).toEqual([
			[4, "pluginRegistration.createImage", create, { timeoutMs: undefined }],
			[4, "pluginRegistration.updateImage", update, { timeoutMs: undefined }],
			[4, "pluginRegistration.deleteImage", { id: IMAGE }, { timeoutMs: undefined }],
		]);
		const { http, calls } = createFakeHttp({ "POST sdkmessageprocessingstepimages": { sdkmessageprocessingstepimageid: IMAGE } });
		fake.http = http;
		const gateway = createGateway(pluginRegistrationGateway, { kind: "environment", environment });
		await expect(gateway.ops.createImage(create)).resolves.toEqual({ id: IMAGE });
		await gateway.ops.updateImage(update);
		await gateway.ops.deleteImage({ id: IMAGE });
		expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
			"POST sdkmessageprocessingstepimages",
			`PATCH sdkmessageprocessingstepimages(${IMAGE})`,
			`DELETE sdkmessageprocessingstepimages(${IMAGE})`,
		]);
	});

	it("writes a step and its secure configuration over the Environment's own http", async () => {
		const { http, calls } = createFakeHttp({ "POST sdkmessageprocessingstepsecureconfigs": { sdkmessageprocessingstepsecureconfigid: SECURE } });
		fake.http = http;
		const gateway = createGateway(pluginRegistrationGateway, { kind: "environment", environment });
		await gateway.ops.updateStep({ id: STEP, changes: { stage: 40 } });
		await expect(gateway.ops.createSecureConfiguration({ stepId: STEP, value: "secret" })).resolves.toEqual({ id: SECURE });
		await gateway.ops.updateSecureConfiguration({ id: SECURE, value: "new" });
		await gateway.ops.deleteSecureConfiguration({ stepId: STEP, id: SECURE });
		await gateway.ops.deleteStep({ id: STEP });
		expect(calls.map((call) => `${call.method} ${call.path.split("?")[0]}`)).toEqual([
			`PATCH sdkmessageprocessingsteps(${STEP})`,
			"POST sdkmessageprocessingstepsecureconfigs",
			`PATCH sdkmessageprocessingsteps(${STEP})`,
			`PATCH sdkmessageprocessingstepsecureconfigs(${SECURE})`,
			`PATCH sdkmessageprocessingsteps(${STEP})`,
			`DELETE sdkmessageprocessingstepsecureconfigs(${SECURE})`,
			`GET sdkmessageprocessingsteps(${STEP})`,
			`DELETE sdkmessageprocessingsteps(${STEP})`,
		]);
	});
});
