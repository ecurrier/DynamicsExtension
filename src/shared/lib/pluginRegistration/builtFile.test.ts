import { describe, expect, it } from "vitest";

import { builtFileProblem, fileNameMatchesAssembly, fileNameMatchesPackage, isNewBuild } from "./builtFile";

describe("builtFileProblem", () => {
	it("takes a .nupkg for a Package and a .dll for an Assembly, in any casing", () => {
		expect(builtFileProblem("package", "Contoso.Plugins.1.4.1.nupkg")).toBeNull();
		expect(builtFileProblem("package", "Contoso.Plugins.NUPKG ")).toBeNull();
		expect(builtFileProblem("assembly", "Contoso.Workflows.dll")).toBeNull();
	});

	it("refuses the other file and says which one is needed", () => {
		expect(builtFileProblem("assembly", "Contoso.Plugins.1.4.1.nupkg")).toBe(
			"Contoso.Plugins.1.4.1.nupkg is not a .dll file. An Assembly that is not in a Package takes a .dll file."
		);
		expect(builtFileProblem("package", "Contoso.Plugins.dll")).toBe("Contoso.Plugins.dll is not a .nupkg file. A Package takes a .nupkg file.");
		expect(builtFileProblem("package", "nupkg")).not.toBeNull();
	});
});

describe("the name of a built file", () => {
	const pkg = { name: "Contoso.Plugins", uniqueName: "contoso_Contoso.Plugins" };

	it("recognises a .nupkg built for the Package", () => {
		expect(fileNameMatchesPackage("Contoso.Plugins.1.4.1.nupkg", pkg)).toBe(true);
		expect(fileNameMatchesPackage("contoso.plugins.nupkg", pkg)).toBe(true);
		expect(fileNameMatchesPackage("contoso_Contoso.Plugins.1.0.0.nupkg", pkg)).toBe(true);
		expect(fileNameMatchesPackage("Fabrikam.Integration.2.0.0.nupkg", pkg)).toBe(false);
		expect(fileNameMatchesPackage("Contoso.PluginsExtra.1.0.0.nupkg", pkg)).toBe(false);
	});

	it("recognises a .dll built for the Assembly", () => {
		expect(fileNameMatchesAssembly("contoso.workflows.DLL", { name: "Contoso.Workflows" })).toBe(true);
		expect(fileNameMatchesAssembly("Contoso.Workflows.Core.dll", { name: "Contoso.Workflows" })).toBe(false);
	});
});

describe("isNewBuild", () => {
	const modifiedOn = "2026-09-08T14:12:00Z";
	const registered = Date.parse(modifiedOn);

	it("is a new build only when the file is later than what is registered", () => {
		expect(isNewBuild({ builtAt: registered + 1, modifiedOn })).toBe(true);
		expect(isNewBuild({ builtAt: registered, modifiedOn })).toBe(false);
		expect(isNewBuild({ builtAt: registered - 1, modifiedOn })).toBe(false);
	});

	it("is not a new build when either time is not known", () => {
		expect(isNewBuild({ builtAt: null, modifiedOn })).toBe(false);
		expect(isNewBuild({ builtAt: registered, modifiedOn: null })).toBe(false);
		expect(isNewBuild({ builtAt: registered, modifiedOn: "not a date" })).toBe(false);
	});
});
