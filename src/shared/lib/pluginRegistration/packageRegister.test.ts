import { describe, expect, it } from "vitest";

import { registrationPackage } from "@/test/registration";

import { ownPublisherPrefix, packageNameOf, packageNamingProblem, registeredPackageNamed } from "./packageRegister";

describe("the name of a new Package", () => {
	it("is the publisher prefix, an underscore and the id", () => {
		expect(packageNameOf({ prefix: "contoso", id: "Contoso.Billing" })).toBe("contoso_Contoso.Billing");
	});

	it("takes the prefix of a solution of the user's own, and never the one of the Default Solution", () => {
		expect(ownPublisherPrefix({ isDefault: false, publisherPrefix: " contoso " })).toBe("contoso");
		expect(ownPublisherPrefix({ isDefault: true, publisherPrefix: "new" })).toBeNull();
		expect(ownPublisherPrefix({ isDefault: false, publisherPrefix: null })).toBeNull();
		expect(ownPublisherPrefix({ isDefault: false, publisherPrefix: " " })).toBeNull();
	});

	it("may have 100 characters, and so may the version", () => {
		const longest = "x".repeat(100);
		expect(packageNamingProblem({ name: longest, version: longest })).toBeNull();
		expect(packageNamingProblem({ name: `${longest}x`, version: "1.0.0" })).toBe("The name has 101 characters. Dataverse accepts 100 characters or fewer.");
		expect(packageNamingProblem({ name: "x", version: `${longest}x` })).toContain("The version has 101 characters.");
	});
});

describe("registeredPackageNamed", () => {
	const packages = [
		registrationPackage("p1", { name: "contoso_Other", uniqueName: "contoso_Renamed" }),
		registrationPackage("p2", { name: "Contoso.Plugins", uniqueName: "contoso_Contoso.Plugins" }),
		registrationPackage("p3", { name: "Other", uniqueName: "contoso_Other" }),
	];

	it("compares the whole name with the unique name and the name, in any case", () => {
		expect(registeredPackageNamed(packages, "CONTOSO_contoso.plugins")?.id).toBe("p2");
		expect(registeredPackageNamed(packages.slice(0, 2), "contoso_other")?.id).toBe("p1");
	});

	it("puts the unique name first", () => {
		expect(registeredPackageNamed(packages, "contoso_Other")?.id).toBe("p3");
	});

	it("does not match the same id under another prefix", () => {
		expect(registeredPackageNamed(packages, "sbx_Contoso.Plugins")).toBeNull();
	});
});
