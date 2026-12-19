import { describe, expect, it } from "vitest";

import { stepWarnings } from "@/shared/lib/pluginRegistration";
import { REGISTRATION_COMPONENT_NAMES } from "@/shared/types";
import { loadHarnessShim } from "@/test/harnessShim";

import { createDataverseHttp } from "./http";
import { pluginRegistrationOperations } from "./pluginRegistration";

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
