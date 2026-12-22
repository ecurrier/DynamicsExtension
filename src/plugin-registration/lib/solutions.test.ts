import { describe, expect, it } from "vitest";

import { type RegistrationSolution, type StepSolution } from "@/shared/types";

import {
	addToSolutionLabel,
	chosenSolution,
	DEFAULT_REGISTRATION_SOLUTION,
	forgottenSolutionNotice,
	solutionOptions,
	solutionToAddTo,
	stepSolutionsText,
	storedSolution,
	withSolutionChoice,
} from "./solutions";

const DEV = "https://contoso-dev.crm.dynamics.com";
const UAT = "https://contoso-uat.crm9.dynamics.com";

const DEFAULT: RegistrationSolution = { uniqueName: "Default", friendlyName: "Default Solution", publisherPrefix: "new", isDefault: true };
const CORE: RegistrationSolution = { uniqueName: "ContosoCore", friendlyName: "Contoso Core", publisherPrefix: "contoso", isDefault: false };
const PLUGINS: RegistrationSolution = { uniqueName: "ContosoPlugins", friendlyName: "Contoso Plug-ins", publisherPrefix: "contoso", isDefault: false };
const SOLUTIONS = [DEFAULT, CORE, PLUGINS];

const held = (uniqueName: string, friendlyName: string, overrides: Partial<StepSolution> = {}): StepSolution => ({
	uniqueName,
	friendlyName,
	isManaged: false,
	isDefault: false,
	...overrides,
});

const IN_DEFAULT = held("Default", "Default Solution", { isDefault: true });
const IN_CORE = held("ContosoCore", "Contoso Core");
const IN_FABRIKAM = held("FabrikamIntegration", "Fabrikam Integration", { isManaged: true });

describe("the solution stored for an Environment", () => {
	it("is read by the origin of the Environment, and each Environment has its own", () => {
		const choices = { [DEV]: "ContosoCore", [UAT]: "ContosoPlugins" };
		expect(storedSolution(choices, DEV)).toBe("ContosoCore");
		expect(storedSolution(choices, UAT)).toBe("ContosoPlugins");
		expect(storedSolution(choices, "https://org12345.crm.dynamics.com")).toBeNull();
	});

	it("is nothing while the choices are not read, for an unknown origin, and for the Default Solution", () => {
		expect(storedSolution(undefined, DEV)).toBeNull();
		expect(storedSolution({ [DEV]: "ContosoCore" }, null)).toBeNull();
		expect(storedSolution({ [DEV]: "Default" }, DEV)).toBeNull();
		expect(storedSolution({ [DEV]: " " }, DEV)).toBeNull();
	});

	it("is stored for one origin and leaves the others alone", () => {
		expect(withSolutionChoice({ [UAT]: "ContosoPlugins" }, DEV, "ContosoCore")).toEqual({ [UAT]: "ContosoPlugins", [DEV]: "ContosoCore" });
		expect(withSolutionChoice({ [DEV]: "ContosoCore" }, DEV, "ContosoPlugins")).toEqual({ [DEV]: "ContosoPlugins" });
	});

	it("is removed when the Default Solution is chosen", () => {
		expect(withSolutionChoice({ [DEV]: "ContosoCore", [UAT]: "ContosoPlugins" }, DEV, "Default")).toEqual({ [UAT]: "ContosoPlugins" });
		expect(withSolutionChoice({}, DEV, "default")).toEqual({});
	});
});

describe("chosenSolution", () => {
	it("starts on the Default Solution with nothing stored, with the publisher prefix the Environment gives it", () => {
		expect(chosenSolution({ stored: null, solutions: SOLUTIONS })).toEqual({ solution: DEFAULT, forgotten: null });
		expect(chosenSolution({ stored: null, solutions: undefined })).toEqual({ solution: DEFAULT_REGISTRATION_SOLUTION, forgotten: null });
	});

	it("is the stored solution, found whatever its casing", () => {
		expect(chosenSolution({ stored: "ContosoCore", solutions: SOLUTIONS })).toEqual({ solution: CORE, forgotten: null });
		expect(chosenSolution({ stored: "contosoplugins", solutions: SOLUTIONS })).toEqual({ solution: PLUGINS, forgotten: null });
	});

	it("keeps the stored unique name while the solutions are not read", () => {
		expect(chosenSolution({ stored: "ContosoCore", solutions: undefined })).toEqual({
			solution: { uniqueName: "ContosoCore", friendlyName: "ContosoCore", publisherPrefix: null, isDefault: false },
			forgotten: null,
		});
	});

	it("falls back to the Default Solution for a stored solution that no longer exists, and names it", () => {
		expect(chosenSolution({ stored: "ContosoGone", solutions: SOLUTIONS })).toEqual({ solution: DEFAULT, forgotten: "ContosoGone" });
		expect(chosenSolution({ stored: "ContosoGone", solutions: [CORE] })).toEqual({ solution: DEFAULT_REGISTRATION_SOLUTION, forgotten: "ContosoGone" });
		expect(forgottenSolutionNotice("ContosoGone")).toEqual({
			title: "The solution ContosoGone is not in this Environment",
			text: "New registrations go to the Default Solution.",
		});
	});
});

describe("solutionOptions", () => {
	it("shows the friendly name, with the unique name and the publisher prefix beneath", () => {
		expect(solutionOptions([DEFAULT, CORE, { ...PLUGINS, publisherPrefix: null }])).toEqual([
			{ value: "Default", text: "Default Solution", secondary: "Default · new_" },
			{ value: "ContosoCore", text: "Contoso Core", secondary: "ContosoCore · contoso_" },
			{ value: "ContosoPlugins", text: "Contoso Plug-ins", secondary: "ContosoPlugins" },
		]);
	});
});

describe("the solutions line of a step", () => {
	it("names the solutions that hold the step and marks a managed one", () => {
		expect(stepSolutionsText([IN_DEFAULT, IN_CORE, IN_FABRIKAM])).toBe("In solutions: Contoso Core, Fabrikam Integration (managed)");
		expect(stepSolutionsText([IN_DEFAULT, IN_CORE])).toBe("In solution: Contoso Core");
		expect(stepSolutionsText([IN_FABRIKAM])).toBe("In solution: Fabrikam Integration (managed)");
	});

	it("says that only the Default Solution holds the step", () => {
		expect(stepSolutionsText([IN_DEFAULT])).toBe("In no solution of its own");
		expect(stepSolutionsText([])).toBe("In no solution of its own");
	});
});

describe("solutionToAddTo", () => {
	it("is the chosen solution when the step is not in it", () => {
		expect(solutionToAddTo({ chosen: PLUGINS, solutions: [IN_DEFAULT, IN_CORE] })).toBe(PLUGINS);
		expect(addToSolutionLabel(PLUGINS)).toBe("Add to Contoso Plug-ins");
	});

	it("is nothing when the step is already in the chosen solution, whatever the casing", () => {
		expect(solutionToAddTo({ chosen: CORE, solutions: [IN_DEFAULT, IN_CORE] })).toBeNull();
		expect(solutionToAddTo({ chosen: { ...CORE, uniqueName: "contosocore" }, solutions: [IN_CORE] })).toBeNull();
	});

	it("is nothing for the Default Solution, while nothing is chosen, and while the step's solutions are not read", () => {
		expect(solutionToAddTo({ chosen: DEFAULT, solutions: [] })).toBeNull();
		expect(solutionToAddTo({ chosen: null, solutions: [IN_CORE] })).toBeNull();
		expect(solutionToAddTo({ chosen: PLUGINS, solutions: undefined })).toBeNull();
	});
});
