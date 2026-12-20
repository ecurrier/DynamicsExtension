import { describe, expect, it } from "vitest";

import { NO_STEP_FILTERS } from "@/shared/lib/pluginRegistration";
import { type BulkRunResult, type RegistrationGroup, STEP_MODE, STEP_STAGE } from "@/shared/types";
import { registrationAssembly, registrationOf, registrationPackage, registrationPluginType, registrationStep } from "@/test/registration";

import {
	appliedStepIds,
	canSetStepState,
	groupSteps,
	type StepStateArgs,
	stepStateConfirmation,
	stepStateCounts,
	stepStateFailureTitle,
	stepStateItemText,
	stepStateRun,
	stepStateToast,
	stepSwitchLabel,
	withStepState,
} from "./stepState";
import { registrationView, stepsById } from "./view";

const registration = registrationOf({
	packages: [registrationPackage("p1", { name: "Contoso.Plugins" })],
	assemblies: [registrationAssembly("a1", { packageId: "p1" }), registrationAssembly("a2", { name: "Fabrikam.Integration", isManaged: true })],
	pluginTypes: [
		registrationPluginType("t1", { assemblyId: "a1", typeName: "Contoso.Plugins.AuditWriter" }),
		registrationPluginType("t2", { assemblyId: "a1", typeName: "Contoso.Plugins.Unused" }),
		registrationPluginType("t3", { assemblyId: "a2", typeName: "Fabrikam.Integration.SyncOrders", isManaged: true }),
	],
	steps: [
		registrationStep("s1", {
			pluginTypeId: "t1",
			pluginTypeName: "Contoso.Plugins.AuditWriter",
			message: "Update",
			table: "account",
			stage: STEP_STAGE.PostOperation,
			mode: STEP_MODE.Asynchronous,
			filteringColumns: ["name"],
		}),
		registrationStep("s2", { pluginTypeId: "t1", pluginTypeName: "Contoso.Plugins.AuditWriter", message: "Create", table: "account", enabled: false }),
		registrationStep("s3", { pluginTypeId: "t1", pluginTypeName: "Contoso.Plugins.AuditWriter", message: "Delete", table: null }),
		registrationStep("s4", {
			pluginTypeId: "t3",
			pluginTypeName: "Fabrikam.Integration.SyncOrders",
			message: "Create",
			table: "salesorder",
			isManaged: true,
		}),
		registrationStep("s5", {
			pluginTypeId: "t3",
			pluginTypeName: "Fabrikam.Integration.SyncOrders",
			message: "Update",
			table: "salesorder",
			isManaged: true,
			filteringColumns: ["totalamount"],
		}),
	],
});

const steps = stepsById(registration);

const everyGroup = (groups: readonly RegistrationGroup[]): RegistrationGroup[] => groups.flatMap((group) => [group, ...everyGroup(group.groups)]);

const groupOf = (grouping: "assembly" | "table" | "message", key: string, filters = NO_STEP_FILTERS, search = ""): RegistrationGroup => {
	const group = everyGroup(registrationView({ registration, grouping, search, filters }).groups).find((candidate) => candidate.key === key);
	if (!group) {
		throw new Error(`No group ${key}`);
	}
	return group;
};

const countsOf = (group: RegistrationGroup) => stepStateCounts(groupSteps(group, steps));

describe("the counts for a group's menu", () => {
	it("counts every step beneath a group, at every level", () => {
		expect(countsOf(groupOf("assembly", "package:p1"))).toEqual({ total: 3, enabled: 2, disabled: 1 });
		expect(countsOf(groupOf("assembly", "pluginType:t1"))).toEqual({ total: 3, enabled: 2, disabled: 1 });
		expect(countsOf(groupOf("assembly", "assembly:a2"))).toEqual({ total: 2, enabled: 2, disabled: 0 });
		expect(countsOf(groupOf("table", "table:account"))).toEqual({ total: 2, enabled: 1, disabled: 1 });
		expect(countsOf(groupOf("table", "table:account/message:Create"))).toEqual({ total: 1, enabled: 0, disabled: 1 });
		expect(countsOf(groupOf("message", "message:Create"))).toEqual({ total: 2, enabled: 1, disabled: 1 });
	});

	it("counts no steps for a Plug-in Type that has none", () => {
		expect(countsOf(groupOf("assembly", "pluginType:t2"))).toEqual({ total: 0, enabled: 0, disabled: 0 });
	});

	it("counts only the steps that the search and the filters leave", () => {
		expect(countsOf(groupOf("assembly", "package:p1", NO_STEP_FILTERS, "update"))).toEqual({ total: 1, enabled: 1, disabled: 0 });
		expect(countsOf(groupOf("assembly", "package:p1", { ...NO_STEP_FILTERS, onlyDisabled: true }))).toEqual({ total: 1, enabled: 0, disabled: 1 });
		expect(countsOf(groupOf("message", "message:Create", { ...NO_STEP_FILTERS, hideManaged: true }))).toEqual({ total: 1, enabled: 0, disabled: 1 });
	});

	it("leaves out a step id that is not in the Registration", () => {
		const group = { ...groupOf("assembly", "pluginType:t1"), stepIds: ["s1", "gone"] };
		expect(groupSteps(group, steps).map((step) => step.id)).toEqual(["s1"]);
	});
});

describe("the menu items", () => {
	it("read Enable and Disable with the number of steps beneath", () => {
		expect(stepStateItemText(true, { total: 9, enabled: 8, disabled: 1 })).toBe("Enable 9 steps");
		expect(stepStateItemText(false, { total: 9, enabled: 8, disabled: 1 })).toBe("Disable 9 steps");
		expect(stepStateItemText(false, { total: 1, enabled: 1, disabled: 0 })).toBe("Disable 1 step");
		expect(stepStateItemText(true, { total: 0, enabled: 0, disabled: 0 })).toBe("Enable 0 steps");
	});

	it("are off when there is no step, or when every step is already in that state", () => {
		expect(canSetStepState(true, { total: 0, enabled: 0, disabled: 0 })).toBe(false);
		expect(canSetStepState(false, { total: 0, enabled: 0, disabled: 0 })).toBe(false);
		expect(canSetStepState(true, { total: 2, enabled: 2, disabled: 0 })).toBe(false);
		expect(canSetStepState(false, { total: 2, enabled: 2, disabled: 0 })).toBe(true);
		expect(canSetStepState(true, { total: 3, enabled: 2, disabled: 1 })).toBe(true);
		expect(canSetStepState(false, { total: 3, enabled: 0, disabled: 3 })).toBe(false);
	});
});

describe("stepStateRun", () => {
	it("plans one change for each step that is not yet in the state, and says how many are left out", () => {
		const { plan, warning } = stepStateRun({ steps: groupSteps(groupOf("assembly", "package:p1"), steps), enabled: false, targetName: "Contoso Dev" });
		expect(plan.title).toBe("Disable 2 steps");
		expect(plan.action).toBe("Disable");
		expect(plan.items).toEqual([
			{ id: "s3", label: "AuditWriter: Delete of any Table", detail: "Disable · PreOperation · Synchronous", args: { id: "s3", enabled: false } },
			{ id: "s1", label: "AuditWriter: Update of account", detail: "Disable · PostOperation · Asynchronous", args: { id: "s1", enabled: false } },
		]);
		expect(warning).toBe(
			"Disabled steps stop running for every user in Contoso Dev as soon as the change is saved. 1 step is already disabled and is left out."
		);
	});

	it("says how many of the steps are managed", () => {
		const { plan, warning } = stepStateRun({ steps: registration.steps, enabled: false, targetName: "this environment" });
		expect(plan.title).toBe("Disable 4 steps");
		expect(plan.items.map((item) => item.detail)).toEqual([
			"Disable · PostOperation · Asynchronous",
			"Disable · PreOperation · Synchronous",
			"Disable · PreOperation · Synchronous · Managed",
			"Disable · PreOperation · Synchronous · Managed",
		]);
		expect(warning).toBe(
			"Disabled steps stop running for every user in this environment as soon as the change is saved. 2 of them are managed and may be reset by the next solution import. 1 step is already disabled and is left out."
		);
	});

	it("plans the enabling of the disabled steps alone", () => {
		const { plan, warning } = stepStateRun({ steps: registration.steps, enabled: true, targetName: "this environment" });
		expect(plan.title).toBe("Enable 1 step");
		expect(plan.action).toBe("Enable");
		expect(plan.items.map((item) => item.args)).toEqual([{ id: "s2", enabled: true }]);
		expect(warning).toBe(
			"Enabled steps run for every user in this environment as soon as the change is saved. 4 steps are already enabled and are left out."
		);
	});

	it("says nothing about steps left out when there is none", () => {
		const { warning } = stepStateRun({ steps: registration.steps.filter((step) => step.isManaged).slice(0, 1), enabled: false, targetName: "Dev" });
		expect(warning).toBe(
			"Disabled steps stop running for every user in Dev as soon as the change is saved. 1 of them is managed and may be reset by the next solution import."
		);
	});
});

describe("stepStateConfirmation", () => {
	it("says what the change does to one step", () => {
		expect(stepStateConfirmation({ steps: [{ isManaged: false }], enabled: false, targetName: "this environment" })).toEqual({
			title: "Disable 1 step?",
			effect: "Disabled steps stop running for every user in this environment as soon as the change is saved.",
			managed: null,
			confirmLabel: "Disable",
		});
	});

	it("says how many of the steps are managed", () => {
		expect(stepStateConfirmation({ steps: [{ isManaged: true }], enabled: true, targetName: "Contoso Dev" })).toEqual({
			title: "Enable 1 step?",
			effect: "Enabled steps run for every user in Contoso Dev as soon as the change is saved.",
			managed: "1 of them is managed",
			confirmLabel: "Enable",
		});
		expect(stepStateConfirmation({ steps: registration.steps, enabled: true, targetName: "Dev" })).toMatchObject({
			title: "Enable 5 steps?",
			managed: "2 of them are managed",
		});
	});
});

describe("withStepState", () => {
	it("changes the named steps and keeps every other step as it is", () => {
		const next = withStepState(registration, ["s1", "s4"], false);
		expect(next.steps.map((step) => step.enabled)).toEqual([false, false, true, false, true]);
		expect(next.steps[2]).toBe(registration.steps[2]);
		expect(next.steps[0]).not.toBe(registration.steps[0]);
		expect(next.packages).toBe(registration.packages);
		expect(registration.steps.map((step) => step.enabled)).toEqual([true, false, true, true, true]);
	});

	it("returns the same Registration when nothing changes", () => {
		expect(withStepState(registration, ["s2"], false)).toBe(registration);
		expect(withStepState(registration, ["gone"], true)).toBe(registration);
		expect(withStepState(registration, [], true)).toBe(registration);
	});
});

describe("after a Bulk Run", () => {
	it("takes the steps that were applied", () => {
		const { plan } = stepStateRun({ steps: registration.steps, enabled: false, targetName: "Dev" });
		const result: BulkRunResult<StepStateArgs> = {
			plan,
			outcomes: [
				{ id: "s1", kind: "succeeded", message: null },
				{ id: "s3", kind: "failed", message: "The platform refused" },
				{ id: "s4", kind: "skipped", message: "Stopped before this ran" },
				{ id: "s5", kind: "succeeded", message: null },
			],
		};
		expect(appliedStepIds(result)).toEqual(["s1", "s5"]);
	});
});

describe("the text of a single change", () => {
	it("names the switch after the step, with the stage and the execution mode", () => {
		const step = { pluginTypeName: "Contoso.Plugins.AuditWriter", message: "Update", table: "account", stage: 40 };
		expect(stepSwitchLabel({ ...step, mode: 0 })).toBe("Enabled, AuditWriter: Update of account, PostOperation, Synchronous");
		expect(stepSwitchLabel({ ...step, mode: 1 })).toBe("Enabled, AuditWriter: Update of account, PostOperation, Asynchronous");
	});

	it("says what happened", () => {
		expect([stepStateToast(true), stepStateToast(false)]).toEqual(["Step enabled", "Step disabled"]);
		expect([stepStateFailureTitle(true), stepStateFailureTitle(false)]).toEqual(["The step could not be enabled", "The step could not be disabled"]);
	});
});
