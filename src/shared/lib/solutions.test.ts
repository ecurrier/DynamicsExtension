import { describe, expect, it } from "vitest";

import { defaultSolutionName, isDefaultSolution } from "./solutions";

describe("defaultSolutionName", () => {
	it("recognises the default solution whatever its casing or padding", () => {
		expect(defaultSolutionName("Default Solution")).toBe(true);
		expect(defaultSolutionName("default solution")).toBe(true);
		expect(defaultSolutionName("  Default Solution  ")).toBe(true);
	});

	it("does not mistake a solution that merely mentions default", () => {
		expect(defaultSolutionName("Contoso Default Solution")).toBe(false);
		expect(defaultSolutionName("Default")).toBe(false);
		expect(defaultSolutionName("")).toBe(false);
	});
});

describe("isDefaultSolution", () => {
	it("recognises the unique name of the Default Solution whatever its casing or padding", () => {
		expect(isDefaultSolution("Default")).toBe(true);
		expect(isDefaultSolution(" default ")).toBe(true);
	});

	it("does not take another unique name, or the friendly name, for it", () => {
		expect(isDefaultSolution("DefaultCore")).toBe(false);
		expect(isDefaultSolution("Default Solution")).toBe(false);
		expect(isDefaultSolution("")).toBe(false);
	});
});
