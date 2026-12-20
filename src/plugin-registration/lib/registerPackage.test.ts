import { describe, expect, it } from "vitest";

import { type RegistrationSolution } from "@/shared/types";
import { registrationAssembly, registrationOf, registrationPackage, registrationPluginType } from "@/test/registration";

import { describeRegisteredPackage, packageSolutionOptions, packageSolutionText, registeredAlreadyText, reviewPackage } from "./registerPackage";

const CORE: RegistrationSolution = { uniqueName: "ContosoCore", friendlyName: "Contoso Core", publisherPrefix: "contoso", isDefault: false };

const DEFAULT: RegistrationSolution = { uniqueName: "Default", friendlyName: "Default Solution", publisherPrefix: "new", isDefault: true };

const registration = registrationOf({
	packages: [registrationPackage("p1", { name: "Contoso.Plugins", uniqueName: "contoso_Contoso.Plugins", version: "1.4.0", isManaged: true })],
	assemblies: [registrationAssembly("a1", { packageId: "p1" }), registrationAssembly("a2")],
	pluginTypes: [registrationPluginType("t1"), registrationPluginType("t2"), registrationPluginType("t3", { assemblyId: "a2" })],
});

const identity = { id: "Contoso.Billing", version: "1.0.0" };

describe("reviewPackage", () => {
	it("plans a registration with the name, the version and the solution", () => {
		expect(reviewPackage({ identity, solution: CORE, registration })).toEqual({
			name: "contoso_Contoso.Billing",
			registered: null,
			problem: null,
			plan: { name: "contoso_Contoso.Billing", version: "1.0.0", solution: "ContosoCore" },
		});
	});

	it("has no name and no plan in the Default Solution, or while the solution is not known", () => {
		const nothing = { name: null, registered: null, problem: null, plan: null };
		expect(reviewPackage({ identity, solution: DEFAULT, registration })).toEqual(nothing);
		expect(reviewPackage({ identity, solution: null, registration })).toEqual(nothing);
	});

	it("finds a Package that is registered already, and has no plan then", () => {
		const review = reviewPackage({ identity: { id: "contoso.PLUGINS", version: "2.0.0" }, solution: CORE, registration });
		expect(review).toMatchObject({
			name: "contoso_contoso.PLUGINS",
			registered: { kind: "package", id: "p1", isManaged: true },
			problem: null,
			plan: null,
		});
	});

	it("has no plan for a name that is too long", () => {
		const review = reviewPackage({ identity: { id: "x".repeat(93), version: "1.0.0" }, solution: CORE, registration });
		expect(review.problem).toContain("101 characters");
		expect(review.plan).toBeNull();
	});
});

describe("the sentences of Register Package", () => {
	it("shows the solution with its publisher prefix, and offers only solutions that have one", () => {
		expect(packageSolutionText(CORE)).toBe("Contoso Core · publisher prefix contoso");
		expect(packageSolutionText({ ...CORE, publisherPrefix: null })).toBe("Contoso Core");
		expect(packageSolutionOptions([DEFAULT, CORE, { ...CORE, uniqueName: "Bare", publisherPrefix: null }]).map((option) => option.value)).toEqual([
			"ContosoCore",
		]);
	});

	it("says what is registered, with its version when there is one", () => {
		expect(registeredAlreadyText("contoso_A", { version: "1.4.0" })).toBe("contoso_A is registered already, with version 1.4.0.");
		expect(registeredAlreadyText("contoso_A", { version: null })).toBe("contoso_A is registered already.");
	});

	it("counts what the platform registered with the Package", () => {
		expect(describeRegisteredPackage(registration, "p1")).toBe("1 Assembly · 2 Plug-in Types");
		expect(describeRegisteredPackage(registrationOf({ packages: [registrationPackage("p1")] }), "p1")).toBe("0 Assemblies · 0 Plug-in Types");
		expect(describeRegisteredPackage(registration, "gone")).toContain("Reload");
		expect(describeRegisteredPackage(undefined, "p1")).toContain("Reload");
	});
});
