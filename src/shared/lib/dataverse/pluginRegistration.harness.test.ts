import { describe, expect, it } from "vitest";

import { stepWarnings } from "@/shared/lib/pluginRegistration";
import { REGISTRATION_COMPONENT_NAMES } from "@/shared/types";
import { loadHarnessShim } from "@/test/harnessShim";

import { createDataverseHttp } from "./http";
import { pluginRegistrationOperations } from "./pluginRegistration";
import { queryOperations } from "./query";

const shim = loadHarnessShim();
const operations = pluginRegistrationOperations(createDataverseHttp({ origin: "https://contoso-dev.crm.dynamics.com", fetchImpl: shim.fetch }));

const CONTOSO_PACKAGE = "00000000-0000-4000-8000-000000004300";
const FABRIKAM_PACKAGE = "00000000-0000-4000-8000-000000004301";
const CLASSIC_ASSEMBLY = "00000000-0000-4000-8000-000000004101";
const UNMANAGED_STEP = "00000000-0000-4000-8000-000000004002";
const MANAGED_STEP = "00000000-0000-4000-8000-000000004011";
const MANAGED_STEP_WITH_ACTIVE_LAYER = "00000000-0000-4000-8000-000000004012";

describe("the harness seed for Plug-in Registration", () => {
	it("answers the page commands and the Web API routes with the same Registration", async () => {
		const [stubbed, fetched] = await Promise.all([shim.invoke("pluginRegistration.getRegistration", undefined), operations.getRegistration()]);
		expect(fetched).toEqual(stubbed);
	});

	it("holds what the Workspace issues rely on", async () => {
		const registration = await operations.getRegistration();
		const { packages, assemblies, pluginTypes, steps } = registration;
		expect(packages.map((pkg) => [pkg.id, pkg.isManaged])).toEqual([
			[CONTOSO_PACKAGE, false],
			[FABRIKAM_PACKAGE, true],
		]);
		expect(assemblies.filter((assembly) => assembly.packageId === null).map((assembly) => assembly.id)).toEqual([CLASSIC_ASSEMBLY]);
		expect(pluginTypes.filter((type) => type.assemblyId === CLASSIC_ASSEMBLY).map((type) => type.isWorkflowActivity)).toEqual([false, true]);
		expect(steps).toHaveLength(14);
		expect([...new Set(steps.map((step) => step.table))].sort()).toEqual(["account", "contact", "opportunity", "salesorder"]);
		const images = steps.flatMap((step) => step.images);
		expect(images).toHaveLength(3);
		expect(images.filter((image) => image.columns.length === 0)).toHaveLength(1);
		expect(steps.filter((step) => !step.enabled)).toHaveLength(2);
		const warned = steps.filter((step) => stepWarnings(step, registration).length > 0);
		expect(warned.map((step) => [step.id.slice(-4), stepWarnings(step, registration)])).toEqual([
			["4005", ["imageWithAllColumns"]],
			["4006", ["updateWithoutFilteringColumns", "duplicateStep"]],
			["4007", ["duplicateStep"]],
		]);
		const contosoAssemblies = new Set(assemblies.filter((assembly) => assembly.packageId === CONTOSO_PACKAGE).map((assembly) => assembly.id));
		const contosoTypes = new Set(pluginTypes.filter((type) => contosoAssemblies.has(type.assemblyId)).map((type) => type.id));
		expect(steps.filter((step) => contosoTypes.has(step.pluginTypeId))).toHaveLength(9);
		expect(steps.filter((step) => step.isManaged)).toHaveLength(3);
	});

	it("answers getStep the same way for every step, with each secure configuration state", async () => {
		const { steps } = await operations.getRegistration();
		const pairs = await Promise.all(
			steps.map(async (step) => ({
				step,
				stubbed: await shim.invoke("pluginRegistration.getStep", { id: step.id }),
				fetched: await operations.getStep({ id: step.id }),
			}))
		);
		for (const { step, stubbed, fetched } of pairs) {
			expect(fetched).toEqual(stubbed);
			expect(fetched).toMatchObject(step);
		}
		const states = pairs.map(({ fetched }) => fetched?.secureConfiguration.state);
		expect(states.filter((state) => state === "readable")).toHaveLength(1);
		expect(states.filter((state) => state === "unreadable")).toHaveLength(1);
		expect(states.filter((state) => state === "none")).toHaveLength(12);
	});

	it("answers getStep with null for a step that is not there", async () => {
		const id = "00000000-0000-4000-8000-000000004999";
		await expect(shim.invoke("pluginRegistration.getStep", { id })).resolves.toBeNull();
		await expect(operations.getStep({ id })).resolves.toBeNull();
	});

	it("leaves the hidden step out of the Web API answer only when the request asks for that", async () => {
		const response = await shim.fetch("https://contoso-dev.crm.dynamics.com/api/data/v9.2/sdkmessageprocessingsteps?$select=name");
		const body = (await response.json()) as { value: unknown[] };
		expect(body.value).toHaveLength(15);
	});

	it.each([
		["the unmanaged Package", CONTOSO_PACKAGE, REGISTRATION_COMPONENT_NAMES.package, ["Active"]],
		["the managed Package", FABRIKAM_PACKAGE, REGISTRATION_COMPONENT_NAMES.package, ["Active", "FabrikamIntegration"]],
		["the classic Assembly", CLASSIC_ASSEMBLY, REGISTRATION_COMPONENT_NAMES.assembly, ["Active"]],
		["an unmanaged step", UNMANAGED_STEP, REGISTRATION_COMPONENT_NAMES.step, ["Active"]],
		["a managed step", MANAGED_STEP, REGISTRATION_COMPONENT_NAMES.step, ["FabrikamIntegration"]],
		["a managed step with an Active layer", MANAGED_STEP_WITH_ACTIVE_LAYER, REGISTRATION_COMPONENT_NAMES.step, ["Active", "FabrikamIntegration"]],
		["a component asked for under the wrong name", CONTOSO_PACKAGE, REGISTRATION_COMPONENT_NAMES.step, []],
	] as const)("answers getLayers the same way for %s", async (_label, id, componentName, solutions) => {
		const [stubbed, fetched] = await Promise.all([
			shim.invoke("pluginRegistration.getLayers", { id, componentName }),
			operations.getLayers({ id, componentName }),
		]);
		expect(fetched).toEqual(stubbed);
		expect(fetched.layers.map((layer) => layer.solutionName)).toEqual(solutions);
	});
});

describe("the harness stub and route for a step's state", () => {
	const REFUSED_STEP = "00000000-0000-4000-8000-000000004003";
	const MISSING_STEP = "00000000-0000-4000-8000-000000004999";
	const refusing = loadHarnessShim({ search: "?registrationFailStep=4003" });
	const overRoutes = pluginRegistrationOperations(createDataverseHttp({ origin: "https://contoso-dev.crm.dynamics.com", fetchImpl: refusing.fetch }));

	const enabledSteps = async () => {
		const [stubbed, fetched] = await Promise.all([refusing.invoke("pluginRegistration.getRegistration", undefined), overRoutes.getRegistration()]);
		expect(fetched).toEqual(stubbed);
		return Object.fromEntries(fetched.steps.map((step) => [step.id, step.enabled]));
	};

	it("starts with the seeded states", async () => {
		expect(await enabledSteps()).toMatchObject({ [UNMANAGED_STEP]: true, [MANAGED_STEP]: true, [REFUSED_STEP]: true });
	});

	it("changes the steps through the page command and refuses the stubbed one alone", async () => {
		const result = await refusing.invoke("pluginRegistration.setStepState", { ids: [UNMANAGED_STEP, REFUSED_STEP, MANAGED_STEP], enabled: false });
		expect(result.updated).toBe(2);
		expect(result.failed).toEqual([{ id: REFUSED_STEP, message: expect.stringContaining("cannot be enabled or disabled") as string }]);
		expect(await enabledSteps()).toMatchObject({ [UNMANAGED_STEP]: false, [MANAGED_STEP]: false, [REFUSED_STEP]: true });
	});

	it("answers the Web API route the same way as the page command", async () => {
		const ids = [UNMANAGED_STEP, REFUSED_STEP, MANAGED_STEP, MISSING_STEP];
		const fetched = await overRoutes.setStepState({ ids, enabled: true });
		expect(await enabledSteps()).toMatchObject({ [UNMANAGED_STEP]: true, [MANAGED_STEP]: true, [REFUSED_STEP]: true });
		const stubbed = await refusing.invoke("pluginRegistration.setStepState", { ids, enabled: true });
		expect(fetched).toEqual(stubbed);
		expect(fetched.updated).toBe(2);
		expect(fetched.failed.map((failure) => failure.id)).toEqual([REFUSED_STEP, MISSING_STEP]);
	});

	it("refuses nothing without the parameter", async () => {
		await expect(operations.setStepState({ ids: [REFUSED_STEP], enabled: false })).resolves.toEqual({ updated: 1, failed: [] });
		await expect(shim.invoke("pluginRegistration.setStepState", { ids: [REFUSED_STEP], enabled: true })).resolves.toEqual({ updated: 1, failed: [] });
	});
});

describe("the harness messages, filters and Tables behind the step pickers", () => {
	const SEEDED_TABLES = ["account", "contact", "opportunity", "salesorder"];
	const CUSTOM_API_MESSAGES = [
		"contoso_CalculateCreditScore",
		"contoso_CloseOpportunityAsWon",
		"contoso_GetExchangeRate",
		"contoso_ImportPriceList",
		"contoso_MergeDuplicateContacts",
		"contoso_NotifyWarehouse",
		"contoso_RecalculateOrderTotals",
		"contoso_SendOrderConfirmation",
		"contoso_SyncToErp",
		"contoso_ValidateAddress",
		"fabrikam_GetShippingQuote",
		"fabrikam_SyncOrders",
	];
	const requests: string[] = [];
	const counted = loadHarnessShim();
	const countingFetch: typeof fetch = (input, init) => {
		requests.push(decodeURIComponent(String(input)).split("/api/data/v9.2/")[1] ?? "");
		return counted.fetch(input, init);
	};
	const http = createDataverseHttp({ origin: "https://contoso-dev.crm.dynamics.com", fetchImpl: countingFetch });
	const overRoutes = pluginRegistrationOperations(http);
	const tablesOverRoutes = queryOperations(http);
	const messageNamed = async (name: string) => {
		const message = (await overRoutes.listMessages()).find((candidate) => candidate.name === name);
		if (!message) {
			throw new Error(`The harness has no message named ${name}`);
		}
		return message;
	};

	it("answers listMessages the same way over both Connections, from two pages of messages", async () => {
		requests.length = 0;
		const [stubbed, fetched] = await Promise.all([counted.invoke("pluginRegistration.listMessages", undefined), overRoutes.listMessages()]);
		expect(fetched).toEqual(stubbed);
		expect(requests.filter((path) => path.startsWith("sdkmessages?"))).toHaveLength(2);
		expect(requests.filter((path) => path.startsWith("customapis?"))).toHaveLength(1);
	});

	it("holds 170 messages of the platform and a dozen Custom API messages, and none that takes no steps", async () => {
		const messages = await overRoutes.listMessages();
		const names = messages.map((message) => message.name);
		expect(messages.filter((message) => !message.isCustomApi)).toHaveLength(170);
		expect(messages.filter((message) => message.isCustomApi).map((message) => message.name)).toEqual(CUSTOM_API_MESSAGES);
		expect(new Set(messages.map((message) => message.id)).size).toBe(182);
		expect(names).toEqual(expect.arrayContaining(["Create", "Update", "UpdateMultiple", "Delete", "Win", "PublishAll"]));
		for (const absent of [
			"Execute",
			"SetStateDynamicEntity",
			"RemoveRelated",
			"SetRelated",
			"RetrieveTimelineWallRecords",
			"RetrieveEntity",
			"RetrieveAttribute",
			"UpsertMultiple",
			"contoso_InternalRecalculate",
		]) {
			expect(names).not.toContain(absent);
		}
	});

	it("answers listMessagesForTable the same way for the four seeded Tables, each filter with its own id", async () => {
		const pairs = await Promise.all(
			SEEDED_TABLES.map(async (table) => ({
				table,
				stubbed: await counted.invoke("pluginRegistration.listMessagesForTable", { table }),
				fetched: await overRoutes.listMessagesForTable({ table }),
			}))
		);
		for (const { fetched, stubbed } of pairs) {
			expect(fetched).toEqual(stubbed);
			expect(fetched.map((message) => message.name)).toEqual(expect.arrayContaining(["Create", "Update", "Delete"]));
			expect(fetched.map((message) => message.name)).not.toContain("SetStateDynamicEntity");
			expect(fetched.map((message) => message.name)).not.toContain("RetrieveTimelineWallRecords");
		}
		const filterIds = pairs.flatMap(({ fetched }) => fetched.map((message) => message.filterId));
		expect(new Set(filterIds).size).toBe(filterIds.length);
		const namesOf = (table: string) => pairs.find((pair) => pair.table === table)?.fetched.map((message) => message.name) ?? [];
		expect(namesOf("opportunity")).toEqual(expect.arrayContaining(["Win", "Lose", "contoso_CloseOpportunityAsWon"]));
		expect(namesOf("salesorder")).toEqual(expect.arrayContaining(["FulfillSalesOrder", "contoso_RecalculateOrderTotals"]));
		expect(namesOf("account")).toEqual(expect.arrayContaining(["Merge", "contoso_CalculateCreditScore"]));
		expect(namesOf("salesorder")).not.toContain("Win");
		expect(pairs.map(({ fetched }) => fetched.length)).toEqual([22, 22, 28, 28]);
		await expect(overRoutes.listMessagesForTable({ table: "lead" })).resolves.toEqual([]);
		await expect(counted.invoke("pluginRegistration.listMessagesForTable", { table: "lead" })).resolves.toEqual([]);
	});

	it("answers listTablesForMessage the same way for every message", async () => {
		const messages = await overRoutes.listMessages();
		const pairs = await Promise.all(
			messages.map(async (message) => ({
				message,
				stubbed: await counted.invoke("pluginRegistration.listTablesForMessage", { messageId: message.id }),
				fetched: await overRoutes.listTablesForMessage({ messageId: message.id }),
			}))
		);
		for (const { fetched, stubbed } of pairs) {
			expect(fetched).toEqual(stubbed);
		}
		const withTables = pairs.filter(({ fetched }) => fetched.tables.length > 0);
		expect(withTables.every(({ fetched }) => !fetched.allowsNoTable)).toBe(true);
		expect(pairs.filter(({ fetched }) => fetched.allowsNoTable && fetched.noTableFilterId !== null)).toHaveLength(140);
		expect(pairs.filter(({ fetched }) => fetched.allowsNoTable && fetched.noTableFilterId === null).map(({ message }) => message.name)).toEqual([
			"contoso_ImportPriceList",
			"contoso_NotifyWarehouse",
			"fabrikam_GetShippingQuote",
		]);
	});

	it("tells a message that needs a Table from one that has none", async () => {
		const [create, win, publishAll, unbound] = await Promise.all(["Create", "Win", "PublishAll", "contoso_NotifyWarehouse"].map(messageNamed));
		const tablesOf = async (messageId: string | undefined) => overRoutes.listTablesForMessage({ messageId: messageId ?? "" });
		const forCreate = await tablesOf(create?.id);
		expect(forCreate.tables.map((entry) => entry.table)).toEqual(SEEDED_TABLES);
		expect(forCreate).toMatchObject({ allowsNoTable: false, noTableFilterId: null });
		expect((await tablesOf(win?.id)).tables.map((entry) => entry.table)).toEqual(["opportunity"]);
		const forPublishAll = await tablesOf(publishAll?.id);
		expect(forPublishAll).toMatchObject({ tables: [], allowsNoTable: true });
		expect(forPublishAll.noTableFilterId).toMatch(/^00000000-0000-4000-8000-0000000\d{5}$/);
		expect(await tablesOf(unbound?.id)).toEqual({ tables: [], allowsNoTable: true, noTableFilterId: null });
		const createOfAccount = (await overRoutes.listMessagesForTable({ table: "account" })).find((message) => message.name === "Create");
		expect(createOfAccount?.id).toBe(create?.id);
		expect(forCreate.tables.find((entry) => entry.table === "account")?.filterId).toBe(createOfAccount?.filterId);
	});

	it("refuses a read of every message filter", async () => {
		const response = await counted.fetch("https://contoso-dev.crm.dynamics.com/api/data/v9.2/sdkmessagefilters?$select=sdkmessagefilterid");
		expect(response.status).toBe(400);
	});

	it("gives every seeded Table a display name and the Columns its steps name, over both Connections", async () => {
		const [stubbedTables, fetchedTables] = await Promise.all([counted.invoke("query.listTables", undefined), tablesOverRoutes.listTables()]);
		expect(fetchedTables).toEqual(stubbedTables);
		const displayNames = Object.fromEntries(fetchedTables.map((table) => [table.logicalName, table.displayName]));
		expect(displayNames).toMatchObject({ account: "Account", contact: "Contact", opportunity: "Opportunity", salesorder: "Order" });
		const { steps } = await overRoutes.getRegistration();
		for (const logicalName of SEEDED_TABLES) {
			const [stubbed, fetched] = await Promise.all([counted.invoke("query.getTable", { logicalName }), tablesOverRoutes.getTable({ logicalName })]);
			expect(fetched).toEqual(stubbed);
			const columns = new Set(fetched.columns.map((column) => column.logicalName));
			const named = steps
				.filter((step) => step.table === logicalName)
				.flatMap((step) => [...step.filteringColumns, ...step.images.flatMap((image) => image.columns)]);
			expect(named.length).toBeGreaterThan(0);
			expect(named.filter((column) => !columns.has(column))).toEqual([]);
		}
	});
});

describe("the harness stubs and routes for saving and deleting a step", () => {
	const ORIGIN = "https://contoso-dev.crm.dynamics.com";
	const STEP = "00000000-0000-4000-8000-000000004002";
	const OTHER_STEP = "00000000-0000-4000-8000-000000004003";
	const READABLE_STEP = "00000000-0000-4000-8000-000000004005";
	const UNREADABLE_STEP = "00000000-0000-4000-8000-000000004004";
	const READABLE_SECURE = "00000000-0000-4000-8000-000000004600";
	const UNREADABLE_SECURE = "00000000-0000-4000-8000-000000004601";
	const AUDIT_WRITER = "00000000-0000-4000-8000-000000004206";
	const USER = "00000000-0000-4000-8000-000000000301";
	const MISSING_STEP = "00000000-0000-4000-8000-000000004999";

	const pair = (search = "") => {
		const stubs = loadHarnessShim({ search });
		const routes = loadHarnessShim({ search });
		const bodies: string[] = [];
		const recordingFetch: typeof fetch = (input, init) => {
			if (init?.method === "PATCH" && String(input).includes("/sdkmessageprocessingsteps(")) {
				bodies.push(typeof init.body === "string" ? init.body : "");
			}
			return routes.fetch(input, init);
		};
		const overRoutes = pluginRegistrationOperations(createDataverseHttp({ origin: ORIGIN, fetchImpl: recordingFetch }));
		const stubbedBodies = () =>
			stubs.logs.filter((line) => line.startsWith("[harness] PATCH sdkmessageprocessingsteps(")).map((line) => line.slice(line.indexOf("{")));
		const sameStep = async (id: string) => {
			const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getStep", { id }), overRoutes.getStep({ id })]);
			expect(fetched).toEqual(stubbed);
			return fetched;
		};
		const sameRegistration = async () => {
			const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getRegistration", undefined), overRoutes.getRegistration()]);
			expect(fetched).toEqual(stubbed);
			return fetched;
		};
		return { stubs, overRoutes, bodies, stubbedBodies, sameStep, sameRegistration };
	};

	const idsOf = async (overRoutes: ReturnType<typeof pluginRegistrationOperations>) => {
		const messages = await overRoutes.listMessages();
		const create = messages.find((message) => message.name === "Create")?.id ?? "";
		const publishAll = messages.find((message) => message.name === "PublishAll")?.id ?? "";
		const createTables = await overRoutes.listTablesForMessage({ messageId: create });
		const publishAllTables = await overRoutes.listTablesForMessage({ messageId: publishAll });
		return {
			create,
			publishAll,
			createOfContact: createTables.tables.find((entry) => entry.table === "contact")?.filterId ?? "",
			publishAllFilter: publishAllTables.noTableFilterId,
		};
	};

	it("changes the columns of a step the same way, with the same PATCH body", async () => {
		const { stubs, overRoutes, bodies, stubbedBodies, sameStep } = pair();
		const changes = {
			name: "Check the credit limit",
			stage: 40,
			mode: 1,
			executionOrder: 4,
			filteringColumns: ["name"],
			description: null,
			asyncAutoDelete: true,
			unsecureConfiguration: '{"limit":10}',
			runAsUserId: USER,
			pluginTypeId: AUDIT_WRITER,
		};
		await stubs.invoke("pluginRegistration.updateStep", { id: STEP, changes });
		await overRoutes.updateStep({ id: STEP, changes });
		expect(bodies).toEqual(stubbedBodies());
		expect(await sameStep(STEP)).toMatchObject({
			name: "Check the credit limit",
			stage: 40,
			mode: 1,
			executionOrder: 4,
			filteringColumns: ["name"],
			description: null,
			asyncAutoDelete: true,
			unsecureConfiguration: '{"limit":10}',
			runAsUser: { id: USER, name: "Remote Jane" },
			pluginTypeId: AUDIT_WRITER,
			pluginTypeName: "Contoso.Plugins.AuditWriter",
		});
	});

	it("moves a step to another message and Table, to no Table, and back to Calling User", async () => {
		const { stubs, overRoutes, bodies, stubbedBodies, sameStep } = pair();
		const ids = await idsOf(overRoutes);
		const first = { messageId: ids.create, filterId: ids.createOfContact, filteringColumns: [], runAsUserId: USER };
		const second = { messageId: ids.publishAll, filterId: ids.publishAllFilter, runAsUserId: null };
		for (const changes of [first, second]) {
			await stubs.invoke("pluginRegistration.updateStep", { id: STEP, changes });
			await overRoutes.updateStep({ id: STEP, changes });
			const expected = changes === first ? { message: "Create", table: "contact" } : { message: "PublishAll", table: null, runAsUser: null };
			expect(await sameStep(STEP)).toMatchObject(expected);
		}
		expect(bodies).toEqual(stubbedBodies());
		expect(await sameStep(OTHER_STEP)).toMatchObject({ message: "Create", table: "account" });
	});

	it("refuses to save the step named by the parameter, and no other", async () => {
		const { stubs, overRoutes, sameStep } = pair("?registrationFailSave=4002");
		const update = { id: STEP, changes: { stage: 40 } };
		await expect(stubs.invoke("pluginRegistration.updateStep", update)).rejects.toThrow("cannot be changed by this user");
		await expect(overRoutes.updateStep(update)).rejects.toThrow("cannot be changed by this user");
		expect(await sameStep(STEP)).toMatchObject({ stage: 20 });
		await stubs.invoke("pluginRegistration.updateStep", { ...update, id: OTHER_STEP });
		await overRoutes.updateStep({ ...update, id: OTHER_STEP });
		expect(await sameStep(OTHER_STEP)).toMatchObject({ stage: 40 });
		await expect(stubs.invoke("pluginRegistration.updateStep", { ...update, id: MISSING_STEP })).rejects.toThrow("Does Not Exist");
		await expect(overRoutes.updateStep({ ...update, id: MISSING_STEP })).rejects.toThrow("Does Not Exist");
	});

	it("still enables and disables a step that cannot be saved", async () => {
		const { stubs, overRoutes, sameStep } = pair("?registrationFailSave=4002");
		await stubs.invoke("pluginRegistration.setStepState", { ids: [STEP], enabled: false });
		await overRoutes.setStepState({ ids: [STEP], enabled: false });
		expect(await sameStep(STEP)).toMatchObject({ enabled: false });
	});

	it("marks a managed step as having an Active layer once it is changed", async () => {
		const { stubs, overRoutes } = pair();
		const managed = "00000000-0000-4000-8000-000000004011";
		const layers = { id: managed, componentName: REGISTRATION_COMPONENT_NAMES.step };
		await stubs.invoke("pluginRegistration.updateStep", { id: managed, changes: { executionOrder: 2 } });
		await overRoutes.updateStep({ id: managed, changes: { executionOrder: 2 } });
		const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getLayers", layers), overRoutes.getLayers(layers)]);
		expect(fetched).toEqual(stubbed);
		expect(fetched.hasUnmanagedLayer).toBe(true);
	});

	it("creates, replaces and removes a secure configuration the same way", async () => {
		const { stubs, overRoutes, sameStep } = pair();
		const [stubbedNew, fetchedNew] = await Promise.all([
			stubs.invoke("pluginRegistration.createSecureConfiguration", { stepId: STEP, value: "first" }),
			overRoutes.createSecureConfiguration({ stepId: STEP, value: "first" }),
		]);
		expect(fetchedNew).toEqual(stubbedNew);
		expect((await sameStep(STEP))?.secureConfiguration).toEqual({ state: "readable", id: fetchedNew.id, value: "first" });

		await stubs.invoke("pluginRegistration.updateSecureConfiguration", { id: READABLE_SECURE, value: "second" });
		await overRoutes.updateSecureConfiguration({ id: READABLE_SECURE, value: "second" });
		expect((await sameStep(READABLE_STEP))?.secureConfiguration).toEqual({ state: "readable", id: READABLE_SECURE, value: "second" });

		await stubs.invoke("pluginRegistration.updateSecureConfiguration", { id: UNREADABLE_SECURE, value: "replaced" });
		await overRoutes.updateSecureConfiguration({ id: UNREADABLE_SECURE, value: "replaced" });
		expect((await sameStep(UNREADABLE_STEP))?.secureConfiguration).toEqual({ state: "unreadable", id: UNREADABLE_SECURE });

		await stubs.invoke("pluginRegistration.deleteSecureConfiguration", { stepId: UNREADABLE_STEP, id: UNREADABLE_SECURE });
		await overRoutes.deleteSecureConfiguration({ stepId: UNREADABLE_STEP, id: UNREADABLE_SECURE });
		expect(await sameStep(UNREADABLE_STEP)).toMatchObject({ hasSecureConfiguration: false, secureConfiguration: { state: "none" } });
		await expect(overRoutes.deleteSecureConfiguration({ stepId: UNREADABLE_STEP, id: UNREADABLE_SECURE })).rejects.toThrow("Does Not Exist");
	});

	it("refuses every write of the secure configuration of the step named by the parameter", async () => {
		const { stubs, overRoutes, sameStep } = pair("?registrationFailSecureConfiguration=4002,4005");
		const create = { stepId: STEP, value: "first" };
		const update = { id: READABLE_SECURE, value: "second" };
		const remove = { stepId: READABLE_STEP, id: READABLE_SECURE };
		await expect(stubs.invoke("pluginRegistration.createSecureConfiguration", create)).rejects.toThrow("prvWriteSdkMessageProcessingStepSecureConfig");
		await expect(overRoutes.createSecureConfiguration(create)).rejects.toThrow("prvWriteSdkMessageProcessingStepSecureConfig");
		await expect(stubs.invoke("pluginRegistration.updateSecureConfiguration", update)).rejects.toThrow("prvWriteSdkMessageProcessingStepSecureConfig");
		await expect(overRoutes.updateSecureConfiguration(update)).rejects.toThrow("prvWriteSdkMessageProcessingStepSecureConfig");
		await expect(stubs.invoke("pluginRegistration.deleteSecureConfiguration", remove)).rejects.toThrow("prvWriteSdkMessageProcessingStepSecureConfig");
		await expect(overRoutes.deleteSecureConfiguration(remove)).rejects.toThrow("prvWriteSdkMessageProcessingStepSecureConfig");
		expect(await sameStep(STEP)).toMatchObject({ hasSecureConfiguration: false });
		expect((await sameStep(READABLE_STEP))?.secureConfiguration).toEqual({ state: "readable", id: READABLE_SECURE, value: '{"erpKey":"harness-only"}' });
		await stubs.invoke("pluginRegistration.updateStep", { id: STEP, changes: { stage: 40 } });
		await overRoutes.updateStep({ id: STEP, changes: { stage: 40 } });
		expect(await sameStep(STEP)).toMatchObject({ stage: 40 });
	});

	it("deletes a step and its secure configuration the same way, and refuses the step named by the parameter", async () => {
		const { stubs, overRoutes, sameRegistration } = pair("?registrationFailDelete=4003");
		await stubs.invoke("pluginRegistration.deleteStep", { id: READABLE_STEP });
		await overRoutes.deleteStep({ id: READABLE_STEP });
		await expect(stubs.invoke("pluginRegistration.deleteStep", { id: OTHER_STEP })).rejects.toThrow("cannot be deleted");
		await expect(overRoutes.deleteStep({ id: OTHER_STEP })).rejects.toThrow("cannot be deleted");
		const { steps } = await sameRegistration();
		expect(steps).toHaveLength(13);
		expect(steps.map((step) => step.id)).not.toContain(READABLE_STEP);
		expect(steps.map((step) => step.id)).toContain(OTHER_STEP);
		await expect(overRoutes.updateSecureConfiguration({ id: READABLE_SECURE, value: "gone" })).rejects.toThrow("Does Not Exist");
		await expect(stubs.invoke("pluginRegistration.updateSecureConfiguration", { id: READABLE_SECURE, value: "gone" })).rejects.toThrow("Does Not Exist");
		await expect(overRoutes.deleteStep({ id: MISSING_STEP })).rejects.toThrow();
		await expect(stubs.invoke("pluginRegistration.deleteStep", { id: MISSING_STEP })).rejects.toThrow("Does Not Exist");
	});
});

describe("the harness stubs and routes for the Images of a step", () => {
	const ORIGIN = "https://contoso-dev.crm.dynamics.com";
	const STEP = "00000000-0000-4000-8000-000000004002";
	const STEP_WITH_TWO = "00000000-0000-4000-8000-000000004005";
	const CREATE_STEP = "00000000-0000-4000-8000-000000004003";
	const MISSING_STEP = "00000000-0000-4000-8000-000000004999";
	const PRE_IMAGE = "00000000-0000-4000-8000-000000004400";
	const POST_IMAGE = "00000000-0000-4000-8000-000000004402";
	const MISSING_IMAGE = "00000000-0000-4000-8000-000000004499";
	const IMAGE_LINE = /^\[harness\] (POST|PATCH|DELETE) sdkmessageprocessingstepimages/;

	const pair = (search = "") => {
		const stubs = loadHarnessShim({ search });
		const routes = loadHarnessShim({ search });
		const overRoutes = pluginRegistrationOperations(createDataverseHttp({ origin: ORIGIN, fetchImpl: routes.fetch }));
		const sameStep = async (id: string) => {
			const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getStep", { id }), overRoutes.getStep({ id })]);
			expect(fetched).toEqual(stubbed);
			return fetched;
		};
		const sameRequests = () => {
			const requests = (shim: typeof stubs) => shim.logs.filter((line) => IMAGE_LINE.test(line));
			expect(requests(routes)).toEqual(requests(stubs));
			return requests(routes);
		};
		return { stubs, overRoutes, sameStep, sameRequests };
	};

	it("creates an Image the same way, with the same POST body", async () => {
		const { stubs, overRoutes, sameStep, sameRequests } = pair();
		const create = { stepId: STEP, type: "PreImage" as const, entityAlias: "Before", columns: ["name", "creditlimit"], messagePropertyName: "Target" };
		const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.createImage", create), overRoutes.createImage(create)]);
		expect(fetched).toEqual(stubbed);
		expect((await sameStep(STEP))?.images).toEqual([
			{
				id: PRE_IMAGE,
				type: "PreImage",
				name: "PreImage",
				entityAlias: "PreImage",
				columns: ["creditlimit", "creditonhold", "name"],
				messagePropertyName: "Target",
			},
			{ id: fetched.id, type: "PreImage", name: "Before", entityAlias: "Before", columns: ["name", "creditlimit"], messagePropertyName: "Target" },
		]);
		const body = {
			"sdkmessageprocessingstepid@odata.bind": `/sdkmessageprocessingsteps(${STEP})`,
			imagetype: 0,
			name: "Before",
			entityalias: "Before",
			messagepropertyname: "Target",
			attributes: "name,creditlimit",
		};
		expect(sameRequests()).toEqual([`[harness] POST sdkmessageprocessingstepimages ${JSON.stringify(body)}`]);
	});

	it("creates an Image with every Column on a Create step, and the list shows the warning", async () => {
		const { stubs, overRoutes, sameStep } = pair();
		const create = { stepId: CREATE_STEP, type: "PostImage" as const, entityAlias: "After", columns: [], messagePropertyName: "Id" };
		await stubs.invoke("pluginRegistration.createImage", create);
		await overRoutes.createImage(create);
		expect((await sameStep(CREATE_STEP))?.images).toMatchObject([{ type: "PostImage", entityAlias: "After", columns: [], messagePropertyName: "Id" }]);
		const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getRegistration", undefined), overRoutes.getRegistration()]);
		expect(fetched).toEqual(stubbed);
		const step = fetched.steps.find((candidate) => candidate.id === CREATE_STEP);
		expect(step ? stepWarnings(step, fetched) : []).toEqual(["imageWithAllColumns"]);
	});

	it("changes and removes an Image the same way, with the same requests", async () => {
		const { stubs, overRoutes, sameStep, sameRequests } = pair();
		const updates = [
			{ id: PRE_IMAGE, changes: { columns: ["name"] } },
			{
				id: POST_IMAGE,
				changes: { type: "Both" as const, entityAlias: "After", columns: ["name", "creditlimit"], messagePropertyName: "EntityMoniker" },
			},
			{ id: POST_IMAGE, changes: { columns: [] } },
		];
		for (const update of updates) {
			await stubs.invoke("pluginRegistration.updateImage", update);
			await overRoutes.updateImage(update);
		}
		expect((await sameStep(STEP))?.images).toMatchObject([{ id: PRE_IMAGE, columns: ["name"] }]);
		expect((await sameStep(STEP_WITH_TWO))?.images[1]).toEqual({
			id: POST_IMAGE,
			type: "Both",
			name: "After",
			entityAlias: "After",
			columns: [],
			messagePropertyName: "EntityMoniker",
		});
		await stubs.invoke("pluginRegistration.deleteImage", { id: POST_IMAGE });
		await overRoutes.deleteImage({ id: POST_IMAGE });
		expect((await sameStep(STEP_WITH_TWO))?.images.map((image) => image.entityAlias)).toEqual(["PreImage"]);
		expect(sameRequests()).toEqual([
			`[harness] PATCH sdkmessageprocessingstepimages(${PRE_IMAGE}) {"attributes":"name"}`,
			`[harness] PATCH sdkmessageprocessingstepimages(${POST_IMAGE}) {"imagetype":2,"name":"After","entityalias":"After","messagepropertyname":"EntityMoniker","attributes":"name,creditlimit"}`,
			`[harness] PATCH sdkmessageprocessingstepimages(${POST_IMAGE}) {"attributes":null}`,
			`[harness] DELETE sdkmessageprocessingstepimages(${POST_IMAGE})`,
		]);
	});

	it("answers that a step or an Image does not exist", async () => {
		const { stubs, overRoutes } = pair();
		const create = { stepId: MISSING_STEP, type: "PreImage" as const, entityAlias: "Before", columns: [], messagePropertyName: "Target" };
		await expect(stubs.invoke("pluginRegistration.createImage", create)).rejects.toThrow("Does Not Exist");
		await expect(overRoutes.createImage(create)).rejects.toThrow("Does Not Exist");
		await expect(stubs.invoke("pluginRegistration.updateImage", { id: MISSING_IMAGE, changes: { columns: [] } })).rejects.toThrow("Does Not Exist");
		await expect(overRoutes.updateImage({ id: MISSING_IMAGE, changes: { columns: [] } })).rejects.toThrow("Does Not Exist");
		await expect(stubs.invoke("pluginRegistration.deleteImage", { id: MISSING_IMAGE })).rejects.toThrow("Does Not Exist");
		await expect(overRoutes.deleteImage({ id: MISSING_IMAGE })).rejects.toThrow("Does Not Exist");
	});

	it("refuses every write of the Images of the step named by the parameter, and no other", async () => {
		const { stubs, overRoutes, sameStep } = pair("?registrationFailImage=4005");
		const refusal = "The Images of the step";
		const create = { stepId: STEP_WITH_TWO, type: "PreImage" as const, entityAlias: "Before", columns: [], messagePropertyName: "Target" };
		const update = { id: POST_IMAGE, changes: { columns: ["name"] } };
		await expect(stubs.invoke("pluginRegistration.createImage", create)).rejects.toThrow(refusal);
		await expect(overRoutes.createImage(create)).rejects.toThrow(refusal);
		await expect(stubs.invoke("pluginRegistration.updateImage", update)).rejects.toThrow(refusal);
		await expect(overRoutes.updateImage(update)).rejects.toThrow(refusal);
		await expect(stubs.invoke("pluginRegistration.deleteImage", { id: POST_IMAGE })).rejects.toThrow(refusal);
		await expect(overRoutes.deleteImage({ id: POST_IMAGE })).rejects.toThrow(refusal);
		await stubs.invoke("pluginRegistration.updateStep", { id: STEP_WITH_TWO, changes: { executionOrder: 3 } });
		await overRoutes.updateStep({ id: STEP_WITH_TWO, changes: { executionOrder: 3 } });
		const step = await sameStep(STEP_WITH_TWO);
		expect(step).toMatchObject({ executionOrder: 3 });
		expect(step?.images.map((image) => [image.entityAlias, image.columns.length])).toEqual([
			["PreImage", 2],
			["PostImage", 0],
		]);
		await stubs.invoke("pluginRegistration.updateImage", { id: PRE_IMAGE, changes: { columns: [] } });
		await overRoutes.updateImage({ id: PRE_IMAGE, changes: { columns: [] } });
		expect((await sameStep(STEP))?.images).toMatchObject([{ id: PRE_IMAGE, columns: [] }]);
	});
});

describe("the harness solutions behind the solution picker and the step modal", () => {
	const ORIGIN = "https://contoso-dev.crm.dynamics.com";
	const STEP_IN_ONE = "00000000-0000-4000-8000-000000004000";
	const STEP_IN_TWO = "00000000-0000-4000-8000-000000004002";
	const STEP_IN_NONE = "00000000-0000-4000-8000-000000004003";
	const MISSING_STEP = "00000000-0000-4000-8000-000000004999";
	const SOLUTION_LINE = /^\[harness\] (POST AddSolutionComponent|MSCRM\.SolutionUniqueName|POST sdkmessageprocessingstepimages)/;

	const pair = (search = "") => {
		const stubs = loadHarnessShim({ search });
		const routes = loadHarnessShim({ search });
		const overRoutes = pluginRegistrationOperations(createDataverseHttp({ origin: ORIGIN, fetchImpl: routes.fetch }));
		const sameSolutions = async (id: string) => {
			const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getStepSolutions", { id }), overRoutes.getStepSolutions({ id })]);
			expect(fetched).toEqual(stubbed);
			return fetched.map((solution) => solution.uniqueName);
		};
		const sameRequests = () => {
			const requests = (shim: typeof stubs) => shim.logs.filter((line) => SOLUTION_LINE.test(line));
			expect(requests(routes)).toEqual(requests(stubs));
			return requests(routes);
		};
		return { stubs, overRoutes, sameSolutions, sameRequests };
	};

	it("answers listSolutions the same way: the Default Solution, then four unmanaged solutions by friendly name, two with one publisher prefix", async () => {
		const { stubs, overRoutes } = pair();
		const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.listSolutions", undefined), overRoutes.listSolutions()]);
		expect(fetched).toEqual(stubbed);
		expect(fetched.map((solution) => [solution.uniqueName, solution.friendlyName, solution.publisherPrefix, solution.isDefault])).toEqual([
			["Default", "Default Solution", "new", true],
			["ContosoCore", "Contoso Core", "contoso", false],
			["ContosoFieldService", "Contoso Field Service", "cfs", false],
			["ContosoPlugins", "Contoso Plug-ins", "contoso", false],
			["IntegrationSandbox", "Integration Sandbox", "sbx", false],
		]);
	});

	it("serves the managed and the hidden solution over the route when the request does not leave them out", async () => {
		const { overRoutes } = pair();
		const routes = loadHarnessShim();
		const response = await routes.fetch(`${ORIGIN}/api/data/v9.2/solutions?$select=uniquename`);
		const body = (await response.json()) as { value: { uniquename: string }[] };
		expect(body.value.map((record) => record.uniquename).sort()).toEqual([
			"Active",
			"ContosoCore",
			"ContosoFieldService",
			"ContosoPlugins",
			"Default",
			"FabrikamIntegration",
			"IntegrationSandbox",
		]);
		expect((await overRoutes.listSolutions()).some((solution) => solution.uniqueName === "FabrikamIntegration")).toBe(false);
	});

	it("refuses to list the solutions when the parameter says so, over both Connections", async () => {
		const { stubs, overRoutes } = pair("?registrationFailSolutions=1");
		await expect(stubs.invoke("pluginRegistration.listSolutions", undefined)).rejects.toThrow("prvReadSolution");
		await expect(overRoutes.listSolutions()).rejects.toThrow("prvReadSolution");
	});

	it("answers getStepSolutions the same way for every step, and never with the hidden Active solution", async () => {
		const { overRoutes, sameSolutions } = pair();
		const { steps } = await overRoutes.getRegistration();
		const held = new Map<string, string[]>();
		for (const step of steps) {
			held.set(step.id.slice(-4), await sameSolutions(step.id));
		}
		expect(Object.fromEntries(held)).toEqual({
			"4000": ["Default", "ContosoCore"],
			"4001": ["Default", "ContosoCore"],
			"4002": ["Default", "ContosoCore", "ContosoPlugins"],
			"4003": ["Default"],
			"4004": ["Default", "ContosoPlugins"],
			"4005": ["Default", "ContosoPlugins"],
			"4006": ["Default"],
			"4007": ["Default"],
			"4008": ["Default", "ContosoPlugins"],
			"4009": ["Default"],
			"4010": ["Default"],
			"4011": ["Default", "FabrikamIntegration"],
			"4012": ["Default", "FabrikamIntegration"],
			"4013": ["Default", "FabrikamIntegration"],
		});
		const managed = await overRoutes.getStepSolutions({ id: MANAGED_STEP });
		expect(managed.map((solution) => [solution.uniqueName, solution.isManaged, solution.isDefault])).toEqual([
			["Default", false, true],
			["FabrikamIntegration", true, false],
		]);
		await expect(sameSolutions(MISSING_STEP)).resolves.toEqual([]);
	});

	it("adds a step to a solution the same way, with the same request, and the step's solutions follow", async () => {
		const { stubs, overRoutes, sameSolutions, sameRequests } = pair();
		const addition = { id: STEP_IN_NONE, solution: "IntegrationSandbox" };
		await stubs.invoke("pluginRegistration.addStepToSolution", addition);
		await overRoutes.addStepToSolution(addition);
		expect(await sameSolutions(STEP_IN_NONE)).toEqual(["Default", "IntegrationSandbox"]);
		await stubs.invoke("pluginRegistration.addStepToSolution", { id: STEP_IN_ONE, solution: "ContosoCore" });
		await overRoutes.addStepToSolution({ id: STEP_IN_ONE, solution: "ContosoCore" });
		expect(await sameSolutions(STEP_IN_ONE)).toEqual(["Default", "ContosoCore"]);
		expect(await sameSolutions(STEP_IN_TWO)).toEqual(["Default", "ContosoCore", "ContosoPlugins"]);
		const body = (id: string, solution: string) =>
			JSON.stringify({ ComponentId: id, ComponentType: 92, SolutionUniqueName: solution, AddRequiredComponents: false });
		expect(sameRequests()).toEqual([
			`[harness] POST AddSolutionComponent ${body(STEP_IN_NONE, "IntegrationSandbox")}`,
			`[harness] POST AddSolutionComponent ${body(STEP_IN_ONE, "ContosoCore")}`,
		]);
	});

	it("refuses a step that is not there, a solution that is not there, a managed solution, and the step named by the parameter", async () => {
		const { stubs, overRoutes, sameSolutions } = pair("?registrationFailAddToSolution=4003");
		const refused = [
			[{ id: MISSING_STEP, solution: "ContosoCore" }, "Does Not Exist"],
			[{ id: STEP_IN_ONE, solution: "ContosoGone" }, "The solution ContosoGone does not exist"],
			[{ id: STEP_IN_ONE, solution: "FabrikamIntegration" }, "is managed"],
			[{ id: STEP_IN_NONE, solution: "ContosoCore" }, "cannot be added to the solution Contoso Core"],
		] as const;
		for (const [addition, message] of refused) {
			await expect(stubs.invoke("pluginRegistration.addStepToSolution", addition)).rejects.toThrow(message);
			await expect(overRoutes.addStepToSolution(addition)).rejects.toThrow(message);
		}
		expect(await sameSolutions(STEP_IN_NONE)).toEqual(["Default"]);
		expect(await sameSolutions(STEP_IN_ONE)).toEqual(["Default", "ContosoCore"]);
		await stubs.invoke("pluginRegistration.addStepToSolution", { id: STEP_IN_ONE, solution: "ContosoPlugins" });
		await overRoutes.addStepToSolution({ id: STEP_IN_ONE, solution: "ContosoPlugins" });
		expect(await sameSolutions(STEP_IN_ONE)).toEqual(["Default", "ContosoCore", "ContosoPlugins"]);
	});

	it("carries the solution header on a create for a chosen solution, and none for the Default Solution or for no solution", async () => {
		const { stubs, overRoutes, sameRequests } = pair();
		const image = { stepId: STEP_IN_ONE, type: "PostImage" as const, entityAlias: "After", columns: ["name"], messagePropertyName: "Id" };
		for (const solution of ["ContosoPlugins", "Default", undefined, null]) {
			await stubs.invoke("pluginRegistration.createImage", { ...image, solution });
			await overRoutes.createImage({ ...image, solution });
		}
		const post = `[harness] POST sdkmessageprocessingstepimages ${JSON.stringify({
			"sdkmessageprocessingstepid@odata.bind": `/sdkmessageprocessingsteps(${STEP_IN_ONE})`,
			imagetype: 1,
			name: "After",
			entityalias: "After",
			messagepropertyname: "Id",
			attributes: "name",
		})}`;
		expect(sameRequests()).toEqual([post, "[harness] MSCRM.SolutionUniqueName ContosoPlugins", post, post, post]);
	});

	it("refuses a create that names a solution the Environment does not have", async () => {
		const { stubs, overRoutes } = pair();
		const image = {
			stepId: STEP_IN_ONE,
			type: "PostImage" as const,
			entityAlias: "After",
			columns: [],
			messagePropertyName: "Id",
			solution: "ContosoGone",
		};
		await expect(stubs.invoke("pluginRegistration.createImage", image)).rejects.toThrow("The solution ContosoGone does not exist");
		await expect(overRoutes.createImage(image)).rejects.toThrow("The solution ContosoGone does not exist");
		const [stubbed, fetched] = await Promise.all([
			stubs.invoke("pluginRegistration.getStep", { id: STEP_IN_ONE }),
			overRoutes.getStep({ id: STEP_IN_ONE }),
		]);
		expect(fetched).toEqual(stubbed);
		expect(fetched?.images).toEqual([]);
	});
});

describe("the harness stub and route for registering a step", () => {
	const ORIGIN = "https://contoso-dev.crm.dynamics.com";
	const PLUGIN_TYPE = "00000000-0000-4000-8000-000000004200";
	const FIRST_NEW_STEP = "00000000-0000-4000-8000-000000004021";
	const USER = "00000000-0000-4000-8000-000000000301";
	const REGISTER_LINE =
		/^\[harness\] (POST sdkmessageprocessingsteps |POST sdkmessageprocessingstepsecureconfigs|DELETE sdkmessageprocessingstepsecureconfigs|MSCRM\.SolutionUniqueName)/;

	const pair = (search = "") => {
		const stubs = loadHarnessShim({ search });
		const routes = loadHarnessShim({ search });
		const overRoutes = pluginRegistrationOperations(createDataverseHttp({ origin: ORIGIN, fetchImpl: routes.fetch }));
		const sameStep = async (id: string) => {
			const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getStep", { id }), overRoutes.getStep({ id })]);
			expect(fetched).toEqual(stubbed);
			return fetched;
		};
		const sameRegistration = async () => {
			const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getRegistration", undefined), overRoutes.getRegistration()]);
			expect(fetched).toEqual(stubbed);
			return fetched;
		};
		const sameRequests = () => {
			const requests = (shim: typeof stubs) => shim.logs.filter((line) => REGISTER_LINE.test(line));
			expect(requests(routes)).toEqual(requests(stubs));
			return requests(routes);
		};
		const newStep = async (message: string, table: string | null) => {
			const messageId = (await overRoutes.listMessages()).find((candidate) => candidate.name === message)?.id ?? "";
			const tables = await overRoutes.listTablesForMessage({ messageId });
			return {
				name: `Contoso.Plugins.AccountPreCreate: ${message} of ${table ?? "any Entity"}`,
				pluginTypeId: PLUGIN_TYPE,
				messageId,
				filterId: table === null ? tables.noTableFilterId : (tables.tables.find((entry) => entry.table === table)?.filterId ?? null),
				stage: 20,
				mode: 0,
				executionOrder: 1,
				filteringColumns: [] as string[],
				description: null,
				runAsUserId: null,
				asyncAutoDelete: false,
				unsecureConfiguration: null,
				secureConfigurationId: null,
			};
		};
		return { stubs, overRoutes, sameStep, sameRegistration, sameRequests, newStep };
	};

	it("registers a step the same way, with the same POST body, and the list holds it", async () => {
		const { stubs, overRoutes, sameStep, sameRegistration, sameRequests, newStep } = pair();
		const step = await newStep("Update", "account");
		const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.createStep", step), overRoutes.createStep(step)]);
		expect(fetched).toEqual(stubbed);
		expect(fetched).toEqual({ id: FIRST_NEW_STEP });
		expect(await sameStep(FIRST_NEW_STEP)).toEqual({
			id: FIRST_NEW_STEP,
			name: "Contoso.Plugins.AccountPreCreate: Update of account",
			pluginTypeId: PLUGIN_TYPE,
			pluginTypeName: "Contoso.Plugins.AccountPreCreate",
			message: "Update",
			table: "account",
			stage: 20,
			mode: 0,
			executionOrder: 1,
			enabled: true,
			isManaged: false,
			filteringColumns: [],
			description: null,
			runAsUser: null,
			asyncAutoDelete: false,
			unsecureConfiguration: null,
			hasSecureConfiguration: false,
			images: [],
			assembly: { name: "Contoso.Plugins", version: "1.0.0.0" },
			secureConfiguration: { state: "none" },
		});
		const registration = await sameRegistration();
		expect(registration.steps).toHaveLength(15);
		const registered = registration.steps.find((candidate) => candidate.id === FIRST_NEW_STEP);
		expect(registered && stepWarnings(registered, registration)).toEqual(["updateWithoutFilteringColumns"]);
		const body = {
			name: step.name,
			"eventhandler_plugintype@odata.bind": `/plugintypes(${PLUGIN_TYPE})`,
			"plugintypeid@odata.bind": `/plugintypes(${PLUGIN_TYPE})`,
			"sdkmessageid@odata.bind": `/sdkmessages(${step.messageId})`,
			"sdkmessagefilterid@odata.bind": `/sdkmessagefilters(${step.filterId})`,
			stage: 20,
			mode: 0,
			rank: 1,
			asyncautodelete: false,
			supporteddeployment: 0,
		};
		expect(sameRequests()).toEqual([`[harness] POST sdkmessageprocessingsteps ${JSON.stringify(body)}`]);
	});

	it("registers a step with everything filled in, on a message with no Table, after its secure configuration", async () => {
		const { stubs, overRoutes, sameStep, sameRequests, newStep } = pair();
		const [stubbedSecure, fetchedSecure] = await Promise.all([
			stubs.invoke("pluginRegistration.createSecureConfiguration", { stepId: null, value: "secret" }),
			overRoutes.createSecureConfiguration({ stepId: null, value: "secret" }),
		]);
		expect(fetchedSecure).toEqual(stubbedSecure);
		const step = {
			...(await newStep("PublishAll", null)),
			stage: 40,
			mode: 1,
			executionOrder: 3,
			description: "Why",
			runAsUserId: USER,
			asyncAutoDelete: true,
			unsecureConfiguration: "{}",
			secureConfigurationId: fetchedSecure.id,
		};
		await stubs.invoke("pluginRegistration.createStep", step);
		await overRoutes.createStep(step);
		expect(await sameStep(FIRST_NEW_STEP)).toMatchObject({
			message: "PublishAll",
			table: null,
			stage: 40,
			mode: 1,
			executionOrder: 3,
			description: "Why",
			runAsUser: { id: USER, name: "Remote Jane" },
			asyncAutoDelete: true,
			unsecureConfiguration: "{}",
			hasSecureConfiguration: true,
			secureConfiguration: { state: "readable", id: fetchedSecure.id, value: "secret" },
		});
		expect(sameRequests()).toHaveLength(2);
		const second = { ...(await newStep("Update", "contact")), filteringColumns: ["emailaddress1", "telephone1"] };
		const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.createStep", second), overRoutes.createStep(second)]);
		expect(fetched).toEqual(stubbed);
		expect(fetched.id).not.toBe(FIRST_NEW_STEP);
		expect(await sameStep(fetched.id)).toMatchObject({ table: "contact", filteringColumns: ["emailaddress1", "telephone1"] });
	});

	it("registers a step in the chosen solution with the solution header, and its Images after it", async () => {
		const { stubs, overRoutes, sameStep, sameRequests, newStep } = pair();
		const step = { ...(await newStep("Update", "account")), solution: "ContosoPlugins" };
		await stubs.invoke("pluginRegistration.createStep", step);
		await overRoutes.createStep(step);
		const image = { stepId: FIRST_NEW_STEP, type: "PreImage" as const, entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" };
		const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.createImage", image), overRoutes.createImage(image)]);
		expect(fetched).toEqual(stubbed);
		expect((await sameStep(FIRST_NEW_STEP))?.images).toEqual([
			{ id: fetched.id, type: "PreImage", name: "Before", entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" },
		]);
		expect(sameRequests().slice(1)).toEqual(["[harness] MSCRM.SolutionUniqueName ContosoPlugins"]);
		const [stubbedSolutions, fetchedSolutions] = await Promise.all([
			stubs.invoke("pluginRegistration.getStepSolutions", { id: FIRST_NEW_STEP }),
			overRoutes.getStepSolutions({ id: FIRST_NEW_STEP }),
		]);
		expect(fetchedSolutions).toEqual(stubbedSolutions);
		expect(fetchedSolutions.map((solution) => solution.uniqueName)).toEqual(["Default", "ContosoPlugins"]);
		await expect(overRoutes.createStep({ ...step, solution: "ContosoGone" })).rejects.toThrow("The solution ContosoGone does not exist");
		await expect(stubs.invoke("pluginRegistration.createStep", { ...step, solution: "ContosoGone" })).rejects.toThrow(
			"The solution ContosoGone does not exist"
		);
	});

	it("refuses to register a step when the parameter says so, and lets the secure configuration be deleted again", async () => {
		const { stubs, overRoutes, sameRegistration, sameRequests, newStep } = pair("?registrationFailCreate=1");
		const [stubbedSecure, fetchedSecure] = await Promise.all([
			stubs.invoke("pluginRegistration.createSecureConfiguration", { stepId: null, value: "secret" }),
			overRoutes.createSecureConfiguration({ stepId: null, value: "secret" }),
		]);
		const step = { ...(await newStep("Update", "account")), secureConfigurationId: fetchedSecure.id };
		await expect(stubs.invoke("pluginRegistration.createStep", step)).rejects.toThrow("cannot register a step");
		await expect(overRoutes.createStep(step)).rejects.toThrow("cannot register a step");
		expect((await sameRegistration()).steps).toHaveLength(14);
		await stubs.invoke("pluginRegistration.deleteSecureConfiguration", { stepId: null, id: stubbedSecure.id });
		await overRoutes.deleteSecureConfiguration({ stepId: null, id: fetchedSecure.id });
		await expect(overRoutes.deleteSecureConfiguration({ stepId: null, id: fetchedSecure.id })).rejects.toThrow("Does Not Exist");
		await expect(stubs.invoke("pluginRegistration.deleteSecureConfiguration", { stepId: null, id: stubbedSecure.id })).rejects.toThrow("Does Not Exist");
		expect(sameRequests().map((line) => line.split(" ").slice(1, 3).join(" "))).toEqual([
			"POST sdkmessageprocessingstepsecureconfigs",
			"POST sdkmessageprocessingsteps",
			`DELETE sdkmessageprocessingstepsecureconfigs(${fetchedSecure.id})`,
			`DELETE sdkmessageprocessingstepsecureconfigs(${fetchedSecure.id})`,
		]);
	});

	it("also refuses to delete the secure configuration again when the parameter asks for that", async () => {
		const { stubs, overRoutes, newStep } = pair("?registrationFailCreate=cleanup");
		const [stubbedSecure, fetchedSecure] = await Promise.all([
			stubs.invoke("pluginRegistration.createSecureConfiguration", { stepId: null, value: "secret" }),
			overRoutes.createSecureConfiguration({ stepId: null, value: "secret" }),
		]);
		const step = await newStep("Update", "account");
		await expect(stubs.invoke("pluginRegistration.createStep", step)).rejects.toThrow("cannot register a step");
		await expect(overRoutes.createStep(step)).rejects.toThrow("cannot register a step");
		const remove = { stepId: null, id: fetchedSecure.id };
		expect(stubbedSecure).toEqual(fetchedSecure);
		await expect(stubs.invoke("pluginRegistration.deleteSecureConfiguration", remove)).rejects.toThrow("prvDeleteSdkMessageProcessingStepSecureConfig");
		await expect(overRoutes.deleteSecureConfiguration(remove)).rejects.toThrow("prvDeleteSdkMessageProcessingStepSecureConfig");
	});

	it("refuses the Images of the first step registered when the Image parameter names it", async () => {
		const { stubs, overRoutes, sameStep, newStep } = pair("?registrationFailImage=4021");
		const step = await newStep("Update", "account");
		await stubs.invoke("pluginRegistration.createStep", step);
		await overRoutes.createStep(step);
		const image = { stepId: FIRST_NEW_STEP, type: "PreImage" as const, entityAlias: "Before", columns: ["name"], messagePropertyName: "Target" };
		await expect(stubs.invoke("pluginRegistration.createImage", image)).rejects.toThrow("cannot be changed by this user");
		await expect(overRoutes.createImage(image)).rejects.toThrow("cannot be changed by this user");
		expect((await sameStep(FIRST_NEW_STEP))?.images).toEqual([]);
	});

	it("refuses a step whose Plug-in Type or message is not there", async () => {
		const { stubs, overRoutes, newStep } = pair();
		const step = await newStep("Update", "account");
		const missing = "00000000-0000-4000-8000-000000004999";
		await expect(stubs.invoke("pluginRegistration.createStep", { ...step, pluginTypeId: missing })).rejects.toThrow("Does Not Exist");
		await expect(overRoutes.createStep({ ...step, pluginTypeId: missing })).rejects.toThrow("Does Not Exist");
		await expect(stubs.invoke("pluginRegistration.createStep", { ...step, messageId: missing })).rejects.toThrow("Does Not Exist");
		await expect(overRoutes.createStep({ ...step, messageId: missing })).rejects.toThrow("Does Not Exist");
	});
});

describe("the harness stubs and routes for updating and unregistering", () => {
	const CLASSIC_TYPE = "00000000-0000-4000-8000-000000004208";
	const PACKAGED_TYPE = "00000000-0000-4000-8000-000000004200";
	const PACKAGED_ASSEMBLY = "00000000-0000-4000-8000-000000004100";
	const CLASSIC_STEPS = ["00000000-0000-4000-8000-000000004009", "00000000-0000-4000-8000-000000004010"];
	const SECURED_STEP = "00000000-0000-4000-8000-000000004005";
	const REQUEST_LINE = /^\[harness\] (DELETE|package upload|assembly upload)/;

	const pair = (search = "") => {
		const stubs = loadHarnessShim({ search });
		const routes = loadHarnessShim({ search });
		const overRoutes = pluginRegistrationOperations(createDataverseHttp({ origin: "https://contoso-dev.crm.dynamics.com", fetchImpl: routes.fetch }));
		const registrations = () => Promise.all([stubs.invoke("pluginRegistration.getRegistration", undefined), overRoutes.getRegistration()]);
		const sameRegistration = async () => {
			const [stubbed, fetched] = await registrations();
			expect(fetched).toEqual(stubbed);
			return fetched;
		};
		const sameRequests = () => {
			const requests = (shim: typeof stubs) => shim.logs.filter((line) => REQUEST_LINE.test(line));
			expect(requests(routes)).toEqual(requests(stubs));
			return requests(routes);
		};
		return { stubs, overRoutes, registrations, sameRegistration, sameRequests };
	};

	it("updates a Package and a classic Assembly the same way, and moves the modified time", async () => {
		const { stubs, overRoutes, registrations, sameRequests } = pair();
		const before = await overRoutes.getRegistration();
		const pkg = { id: CONTOSO_PACKAGE, content: "UEsDBA==" };
		const assembly = { id: CLASSIC_ASSEMBLY, content: "TVqQ" };
		await stubs.invoke("pluginRegistration.updatePackage", pkg);
		await overRoutes.updatePackage(pkg);
		await stubs.invoke("pluginRegistration.updateAssembly", assembly);
		await overRoutes.updateAssembly(assembly);
		expect(sameRequests()).toEqual(["[harness] package upload Contoso.Plugins 8", "[harness] assembly upload Contoso.Workflows 4"]);
		for (const after of await registrations()) {
			const modified = (parts: { id: string; modifiedOn: string | null }[], id: string) =>
				Date.parse(parts.find((part) => part.id === id)?.modifiedOn ?? "");
			expect(modified(after.packages, CONTOSO_PACKAGE)).toBeGreaterThan(modified(before.packages, CONTOSO_PACKAGE));
			expect(modified(after.assemblies, CLASSIC_ASSEMBLY)).toBeGreaterThan(modified(before.assemblies, CLASSIC_ASSEMBLY));
		}
	});

	it("refuses the update of the Package or Assembly named by the parameter, and no other", async () => {
		const { stubs, overRoutes, sameRegistration } = pair("?registrationFailUpdate=4300,4101");
		const pkg = { id: CONTOSO_PACKAGE, content: "UEsDBA==" };
		const assembly = { id: CLASSIC_ASSEMBLY, content: "TVqQ" };
		await expect(stubs.invoke("pluginRegistration.updatePackage", pkg)).rejects.toThrow("drops a Plug-in Type");
		await expect(overRoutes.updatePackage(pkg)).rejects.toThrow("drops a Plug-in Type");
		await expect(stubs.invoke("pluginRegistration.updateAssembly", assembly)).rejects.toThrow("drops a Plug-in Type");
		await expect(overRoutes.updateAssembly(assembly)).rejects.toThrow("drops a Plug-in Type");
		await sameRegistration();
		await expect(overRoutes.updatePackage({ id: FABRIKAM_PACKAGE, content: "UEsDBA==" })).resolves.toBeUndefined();
	});

	it("deletes the steps of a Plug-in Type, then the Plug-in Type, then its Assembly", async () => {
		const { stubs, overRoutes, sameRegistration, sameRequests } = pair();
		for (const id of CLASSIC_STEPS) {
			await expect(stubs.invoke("pluginRegistration.deleteStep", { id })).resolves.toEqual({ secureConfigurationFailure: null });
			await expect(overRoutes.deleteStep({ id })).resolves.toEqual({ secureConfigurationFailure: null });
		}
		await stubs.invoke("pluginRegistration.deletePluginType", { id: CLASSIC_TYPE });
		await overRoutes.deletePluginType({ id: CLASSIC_TYPE });
		expect((await sameRegistration()).pluginTypes.map((type) => type.id)).not.toContain(CLASSIC_TYPE);
		await stubs.invoke("pluginRegistration.deleteAssembly", { id: CLASSIC_ASSEMBLY });
		await overRoutes.deleteAssembly({ id: CLASSIC_ASSEMBLY });
		const { assemblies, pluginTypes } = await sameRegistration();
		expect(assemblies).toHaveLength(2);
		expect(pluginTypes).toHaveLength(7);
		expect(sameRequests()).toEqual([
			...CLASSIC_STEPS.map((id) => `[harness] DELETE sdkmessageprocessingsteps(${id})`),
			`[harness] DELETE plugintypes(${CLASSIC_TYPE})`,
			`[harness] DELETE pluginassemblies(${CLASSIC_ASSEMBLY})`,
		]);
	});

	it("takes the Assemblies, Plug-in Types and steps with a Package", async () => {
		const { stubs, overRoutes, sameRegistration } = pair();
		await stubs.invoke("pluginRegistration.deletePackage", { id: CONTOSO_PACKAGE });
		await overRoutes.deletePackage({ id: CONTOSO_PACKAGE });
		const { packages, assemblies, pluginTypes, steps } = await sameRegistration();
		expect([packages.length, assemblies.length, pluginTypes.length, steps.length]).toEqual([1, 2, 3, 5]);
		await expect(overRoutes.deletePackage({ id: CONTOSO_PACKAGE })).rejects.toThrow();
		await expect(stubs.invoke("pluginRegistration.deletePackage", { id: CONTOSO_PACKAGE })).rejects.toThrow("Does Not Exist");
	});

	it("refuses to delete a part of a Package by itself, and the parent named by the parameter", async () => {
		const { stubs, overRoutes, sameRegistration } = pair("?registrationFailDelete=4300");
		await expect(stubs.invoke("pluginRegistration.deletePluginType", { id: PACKAGED_TYPE })).rejects.toThrow("part of a package");
		await expect(overRoutes.deletePluginType({ id: PACKAGED_TYPE })).rejects.toThrow("part of a package");
		await expect(stubs.invoke("pluginRegistration.deleteAssembly", { id: PACKAGED_ASSEMBLY })).rejects.toThrow("part of a package");
		await expect(overRoutes.deleteAssembly({ id: PACKAGED_ASSEMBLY })).rejects.toThrow("part of a package");
		await expect(stubs.invoke("pluginRegistration.deletePackage", { id: CONTOSO_PACKAGE })).rejects.toThrow("cannot be deleted");
		await expect(overRoutes.deletePackage({ id: CONTOSO_PACKAGE })).rejects.toThrow("cannot be deleted");
		expect((await sameRegistration()).packages).toHaveLength(2);
	});

	it("says that a secure configuration stays when the platform refuses to delete it", async () => {
		const { stubs, overRoutes, sameRegistration, sameRequests } = pair("?registrationFailCreate=cleanup");
		const stubbed = await stubs.invoke("pluginRegistration.deleteStep", { id: SECURED_STEP });
		const fetched = await overRoutes.deleteStep({ id: SECURED_STEP });
		expect(fetched).toEqual(stubbed);
		expect(fetched.secureConfigurationFailure).toContain("prvDeleteSdkMessageProcessingStepSecureConfig");
		expect((await sameRegistration()).steps).toHaveLength(13);
		expect(sameRequests()).toHaveLength(2);
	});
});

describe("the harness stub and route for registering a Package", () => {
	const FIRST_NEW_PACKAGE = "00000000-0000-4000-8000-000000004311";
	const REQUEST_LINE = /^\[harness\] (POST|MSCRM)/;
	const BILLING = { name: "contoso_Contoso.Billing", version: "1.0.0", content: "UEsDBA==", solution: "ContosoCore" };

	const pair = (search = "") => {
		const stubs = loadHarnessShim({ search });
		const routes = loadHarnessShim({ search });
		const overRoutes = pluginRegistrationOperations(createDataverseHttp({ origin: "https://contoso-dev.crm.dynamics.com", fetchImpl: routes.fetch }));
		const sameRegistration = async () => {
			const timeless = ({ packages, assemblies, ...rest }: Awaited<ReturnType<typeof overRoutes.getRegistration>>) => ({
				...rest,
				packages: packages.map((pkg) => ({ ...pkg, modifiedOn: null })),
				assemblies: assemblies.map((assembly) => ({ ...assembly, modifiedOn: null })),
			});
			const [stubbed, fetched] = await Promise.all([stubs.invoke("pluginRegistration.getRegistration", undefined), overRoutes.getRegistration()]);
			expect(timeless(fetched)).toEqual(timeless(stubbed));
			return fetched;
		};
		const sameRequests = () => {
			const requests = (shim: typeof stubs) => shim.logs.filter((line) => REQUEST_LINE.test(line));
			expect(requests(routes)).toEqual(requests(stubs));
			return requests(routes);
		};
		return { stubs, overRoutes, sameRegistration, sameRequests };
	};

	it("adds the Package with one Assembly and two Plug-in Types, in the solution of the header", async () => {
		const { stubs, overRoutes, sameRegistration, sameRequests } = pair();
		await expect(stubs.invoke("pluginRegistration.registerPackage", BILLING)).resolves.toEqual({ id: FIRST_NEW_PACKAGE });
		await expect(overRoutes.registerPackage(BILLING)).resolves.toEqual({ id: FIRST_NEW_PACKAGE });
		expect(sameRequests()).toEqual([
			'[harness] POST pluginpackages?$select=pluginpackageid {"name":"contoso_Contoso.Billing","uniquename":"contoso_Contoso.Billing","version":"1.0.0","content":"8 characters"}',
			"[harness] MSCRM.SolutionUniqueName ContosoCore",
		]);
		const { packages, assemblies, pluginTypes } = await sameRegistration();
		expect(packages.find((pkg) => pkg.id === FIRST_NEW_PACKAGE)).toMatchObject({ name: BILLING.name, uniqueName: BILLING.name, version: "1.0.0" });
		const own = assemblies.filter((assembly) => assembly.packageId === FIRST_NEW_PACKAGE);
		expect(own.map((assembly) => assembly.name)).toEqual(["Contoso.Billing"]);
		expect(pluginTypes.filter((type) => type.assemblyId === own[0]?.id)).toHaveLength(2);
	});

	it("gives a second Package ids of its own, also in an empty Registration", async () => {
		const { stubs, overRoutes, sameRegistration } = pair("?registration=empty");
		for (const name of ["contoso_A", "contoso_B"]) {
			await stubs.invoke("pluginRegistration.registerPackage", { ...BILLING, name });
			await overRoutes.registerPackage({ ...BILLING, name });
		}
		const { packages, assemblies, pluginTypes } = await sameRegistration();
		const ids = [...packages, ...assemblies, ...pluginTypes].map((part) => part.id);
		expect([packages.length, assemblies.length, pluginTypes.length, new Set(ids).size]).toEqual([2, 2, 4, 8]);
	});

	it("refuses a name that is registered, a solution that is not there, and every create with the parameter", async () => {
		const { stubs, overRoutes, sameRegistration } = pair();
		const known = { ...BILLING, name: "contoso_Contoso.Plugins" };
		await expect(stubs.invoke("pluginRegistration.registerPackage", known)).rejects.toThrow("exists already");
		await expect(overRoutes.registerPackage(known)).rejects.toThrow("exists already");
		const elsewhere = { ...BILLING, solution: "ContosoGone" };
		await expect(stubs.invoke("pluginRegistration.registerPackage", elsewhere)).rejects.toThrow("does not exist in this environment");
		await expect(overRoutes.registerPackage(elsewhere)).rejects.toThrow("does not exist in this environment");
		const refusing = pair("?registrationFailRegister=1");
		await expect(refusing.stubs.invoke("pluginRegistration.registerPackage", BILLING)).rejects.toThrow("does not accept");
		await expect(refusing.overRoutes.registerPackage(BILLING)).rejects.toThrow("does not accept");
		expect((await sameRegistration()).packages).toHaveLength(2);
		expect((await refusing.sameRegistration()).packages).toHaveLength(2);
	});
});
