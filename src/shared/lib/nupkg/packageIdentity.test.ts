import { describe, expect, it } from "vitest";

import { nuspecOf, zipFile, type ZipFileEntry } from "@/test/zipFile";

import { type PackageFileErrorCode } from "./errors";
import { parseNuspec } from "./nuspec";
import { readPackageIdentity } from "./packageIdentity";
import { readZipEntry } from "./zip";

const BILLING = { id: "Contoso.Billing", version: "1.0.0" };

const NUSPEC: ZipFileEntry = { name: "Contoso.Billing.nuspec", content: nuspecOf(BILLING), method: 8 };

const refusal = (code: PackageFileErrorCode) => expect.objectContaining({ name: "PackageFileError", code });

const read = async (entries: readonly ZipFileEntry[]) => readPackageIdentity((await zipFile(entries)).bytes);

describe("readPackageIdentity", () => {
	it("reads the id and version, and lists the Assemblies under lib", async () => {
		const { bytes } = await zipFile([
			{ name: "_rels/.rels", content: "<Relationships />" },
			NUSPEC,
			{ name: "lib/net462/Contoso.Billing.dll", content: "MZ first", method: 8 },
			{ name: "LIB/net462/Contoso.Shared.DLL", content: "MZ second" },
			{ name: "lib/net462/Contoso.Billing.xml", content: "<doc />" },
			{ name: "tools/Contoso.Tool.dll", content: "MZ" },
		]);
		const identity = await readPackageIdentity(bytes);
		expect(identity).toMatchObject(BILLING);
		expect(identity.assemblies.map((entry) => entry.name)).toEqual(["lib/net462/Contoso.Billing.dll", "LIB/net462/Contoso.Shared.DLL"]);
		const contents = await Promise.all(identity.assemblies.map((entry) => readZipEntry({ bytes, entry, maxSize: 1000 })));
		expect(contents.map((content) => new TextDecoder().decode(content))).toEqual(["MZ first", "MZ second"]);
	});

	it("takes a stored .nuspec in any case and with a byte order mark, and ignores one in a folder", async () => {
		const entries = [
			{ name: "content/Other.nuspec", content: nuspecOf({ id: "Other", version: "9.9.9" }) },
			{ name: "CONTOSO.NUSPEC", content: `\uFEFF${nuspecOf(BILLING)}`, descriptor: true },
		];
		await expect(read(entries)).resolves.toMatchObject(BILLING);
	});

	it("refuses an archive with no .nuspec in its root, and one with two", async () => {
		await expect(read([])).rejects.toEqual(refusal("noNuspec"));
		await expect(read([{ ...NUSPEC, name: "content/Contoso.Billing.nuspec" }])).rejects.toEqual(refusal("noNuspec"));
		await expect(read([NUSPEC, { ...NUSPEC, name: "Second.NuSpec" }])).rejects.toEqual(refusal("severalNuspecs"));
	});

	it("refuses a .nuspec over one megabyte, whatever size it declares", async () => {
		const content = nuspecOf(BILLING) + " ".repeat(1024 * 1024);
		await expect(read([{ ...NUSPEC, content }])).rejects.toEqual(refusal("tooLarge"));
		await expect(read([{ ...NUSPEC, content, declared: { size: 500 } }])).rejects.toEqual(refusal("damaged"));
	});

	it("refuses a .nuspec that is not UTF-8 text", async () => {
		await expect(read([{ ...NUSPEC, content: new Uint8Array([0xff, 0xfe, 0x3c, 0x00]) }])).rejects.toEqual(refusal("badNuspec"));
	});

	it("refuses a file that is not a ZIP", async () => {
		await expect(readPackageIdentity(new TextEncoder().encode("not a package"))).rejects.toEqual(refusal("notZip"));
	});
});

describe("parseNuspec", () => {
	const metadata = (inner: string, open = "package", close = open): string => `<${open}><metadata>${inner}</metadata></${close}>`;

	it("takes the id and version directly under metadata, not the ones beneath it or beside it", () => {
		const nested = `<dependencies><dependency><id>Nested</id><version>2</version></dependency></dependencies>`;
		expect(parseNuspec(metadata(`${nested}<id>Own</id><version>1</version>`))).toEqual({ id: "Own", version: "1" });
		expect(parseNuspec(`<package><id>Outside</id>${metadata("<id>Own</id><version>1</version>").slice("<package>".length)}`).id).toBe("Own");
		expect(() => parseNuspec(metadata(nested))).toThrow("has no id");
	});

	it("reads any namespace, declared as the default or with a prefix", () => {
		const prefixed = `<n:package xmlns:n="urn:contoso"><n:metadata><n:id>Own</n:id><n:version>1</n:version></n:metadata></n:package>`;
		expect(parseNuspec(prefixed)).toEqual({ id: "Own", version: "1" });
		expect(parseNuspec(metadata("<id>Own</id><version>1</version>", `package xmlns="urn:other"`, "package")).id).toBe("Own");
	});

	it("decodes entities, character references and CDATA, and trims the text", () => {
		const source = metadata("<id>\n  A&amp;B&#46;C<!-- no --><![CDATA[.D]]>\n</id><version> 1.0.0&#x2d;beta </version>");
		expect(parseNuspec(source)).toEqual({ id: "A&B.C.D", version: "1.0.0-beta" });
	});

	it("says what is missing or wrong", () => {
		expect(() => parseNuspec(metadata("<id>Own</id>"))).toThrow("has no version");
		expect(() => parseNuspec(metadata("<id> </id><version>1</version>"))).toThrow("has no id");
		expect(() => parseNuspec("<package />")).toThrow("has no id");
		expect(() => parseNuspec(metadata("<id>&nbsp;</id><version>1</version>"))).toThrow("unknown reference");
		for (const source of ["", "text", "<package><metadata><id>Own</id>", metadata("<id>Own</version>")]) {
			expect(() => parseNuspec(source)).toThrow("is not valid XML");
		}
	});
});
