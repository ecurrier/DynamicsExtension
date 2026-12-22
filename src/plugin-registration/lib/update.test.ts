import { describe, expect, it } from "vitest";

import { groupRegistration } from "@/shared/lib/pluginRegistration";
import { registrationAssembly, registrationOf, registrationPackage, registrationPluginType } from "@/test/registration";

import {
	describeUpdate,
	fileNameNote,
	formatFileSize,
	formatTimestamp,
	managedTargetNotice,
	refreshedTarget,
	updateLabel,
	updateSubtitle,
	updateTargetOf,
} from "./update";

const registration = registrationOf({
	packages: [registrationPackage("p1", { name: "Contoso.Plugins", uniqueName: "contoso_Contoso.Plugins", version: "1.4.0", isManaged: true })],
	assemblies: [
		registrationAssembly("a1", { packageId: "p1" }),
		registrationAssembly("a2", { packageId: "p1" }),
		registrationAssembly("a3", { name: "Contoso.Workflows", version: null }),
	],
	pluginTypes: [registrationPluginType("t1", { assemblyId: "a3" })],
});

const [pkg, classic] = groupRegistration(registration, "assembly");

describe("the target of an update", () => {
	it("is a Package or an Assembly that is in no Package, managed or not", () => {
		expect(pkg && updateTargetOf(pkg)).toMatchObject({ kind: "package", id: "p1", isManaged: true });
		expect(classic && updateTargetOf(classic)).toMatchObject({ kind: "assembly", id: "a3", name: "Contoso.Workflows" });
		expect(pkg?.groups.map(updateTargetOf)).toEqual([null, null]);
		expect(classic?.groups.map(updateTargetOf)).toEqual([null]);
	});

	it("is found again in the Registration as it was read after the update", () => {
		expect(refreshedTarget(registration, { kind: "package", id: "p1" })).toMatchObject({ version: "1.4.0" });
		expect(refreshedTarget(registration, { kind: "assembly", id: "a3" })).toMatchObject({ name: "Contoso.Workflows" });
		expect(refreshedTarget(registration, { kind: "assembly", id: "gone" })).toBeNull();
	});

	it("is named in the modal with its kind and registered version", () => {
		expect(updateLabel({ name: "Contoso.Plugins" })).toBe("Update Contoso.Plugins");
		expect(updateSubtitle({ kind: "package", version: "1.4.0" })).toBe("Package · registered version 1.4.0");
		expect(updateSubtitle({ kind: "assembly", version: null })).toBe("Assembly · registered version unknown");
	});
});

describe("the notices of the Update modal", () => {
	it("warns that the target is managed, or that it has an Active layer already", () => {
		expect(managedTargetNotice("package", undefined).title).toBe("This Package is managed");
		expect(managedTargetNotice("assembly", { hasUnmanagedLayer: false }).title).toBe("This Assembly is managed");
		expect(managedTargetNotice("package", { hasUnmanagedLayer: true }).title).toBe("This Package already has an Active layer");
	});

	it("notes a file name that does not look like the target", () => {
		const target = { kind: "package" as const, name: "Contoso.Plugins", uniqueName: "contoso_Contoso.Plugins" };
		expect(fileNameNote("Contoso.Plugins.1.4.1.nupkg", target)).toBeNull();
		expect(fileNameNote("Fabrikam.1.0.0.nupkg", target)).toContain("Dataverse rejects");
		const assembly = { kind: "assembly" as const, name: "Contoso.Workflows", uniqueName: "Contoso.Workflows" };
		expect(fileNameNote("Contoso.Workflows.dll", assembly)).toBeNull();
		expect(fileNameNote("Other.dll", assembly)).toBe(
			"The file name does not look like this Assembly. Make sure that the file is a build of Contoso.Workflows."
		);
	});
});

describe("the texts about a file and an update", () => {
	it("formats sizes and timestamps", () => {
		expect(formatFileSize(512)).toBe("512 B");
		expect(formatFileSize(2048)).toBe("2.0 KB");
		expect(formatFileSize(3 * 1024 * 1024)).toBe("3.00 MB");
		expect(formatTimestamp(null)).toBe("");
		expect(formatTimestamp("not a date")).toBe("not a date");
	});

	it("describes the outcome of an update", () => {
		const previous = { version: "1.4.0" };
		expect(describeUpdate(previous, null)).toContain("Reload");
		expect(describeUpdate(previous, { version: "1.4.0", modifiedOn: "2026-09-10T08:00:00Z" })).toMatch(/^Modified .+$/);
		expect(describeUpdate(previous, { version: "1.4.0", modifiedOn: "2026-09-10T08:00:00Z" })).not.toContain("version");
		expect(describeUpdate(previous, { version: "1.4.1", modifiedOn: null })).toBe("Modified just now · version 1.4.0 to 1.4.1");
	});
});
