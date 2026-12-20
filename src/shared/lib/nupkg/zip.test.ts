import { describe, expect, it } from "vitest";

import { zipFile } from "@/test/zipFile";

import { crc32 } from "./crc32";
import { PackageFileError, type PackageFileErrorCode } from "./errors";
import { readZipEntries, readZipEntry, type ZipEntry } from "./zip";

const LIMIT = 1024 * 1024;

const TEXT = "Contoso ".repeat(500);

const refusal = (code: PackageFileErrorCode) => expect.objectContaining({ name: "PackageFileError", code });

const codeOf = (bytes: Uint8Array): string => {
	try {
		readZipEntries(bytes);
		return "read";
	} catch (error) {
		return error instanceof PackageFileError ? error.code : `not a PackageFileError: ${String(error)}`;
	}
};

const only = (bytes: Uint8Array): ZipEntry => {
	const [entry] = readZipEntries(bytes);
	if (!entry) {
		throw new Error("The archive has no entry");
	}
	return entry;
};

const readOnly = (bytes: Uint8Array, maxSize = LIMIT): Promise<Uint8Array> => readZipEntry({ bytes, entry: only(bytes), maxSize });

const textOf = async (content: Promise<Uint8Array>): Promise<string> => new TextDecoder().decode(await content);

const patched = (bytes: Uint8Array, change: (view: DataView) => void): Uint8Array => {
	const copy = bytes.slice();
	change(new DataView(copy.buffer));
	return copy;
};

describe("crc32", () => {
	it("gives the published check value", () => {
		expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
		expect(crc32(new Uint8Array())).toBe(0);
	});
});

describe("readZipEntries", () => {
	it("lists the entries with their method, sizes and offsets", async () => {
		const { bytes } = await zipFile([
			{ name: "a.txt", content: "stored" },
			{ name: "lib/net462/Größe.dll", content: TEXT, method: 8 },
		]);
		const [stored, deflated, ...others] = readZipEntries(bytes);
		expect(others).toEqual([]);
		expect(stored).toEqual({ name: "a.txt", method: 0, compressedSize: 6, size: 6, crc: crc32(new TextEncoder().encode("stored")), headerOffset: 0 });
		expect(deflated).toMatchObject({ name: "lib/net462/Größe.dll", method: 8, size: 4000, headerOffset: 41 });
		expect(deflated?.compressedSize).toBeLessThan(200);
	});

	it("reads an archive that is a part of a larger buffer", async () => {
		const { bytes } = await zipFile([{ name: "a.txt", content: "stored" }]);
		const buffer = new Uint8Array(bytes.byteLength + 20);
		buffer.set(bytes, 7);
		await expect(textOf(readOnly(buffer.subarray(7, 7 + bytes.byteLength)))).resolves.toBe("stored");
	});

	it("finds the directory behind an archive comment, also one of the greatest length and one that holds the signature", async () => {
		for (const comment of ["Built by Contoso", "x".repeat(0xffff), "PK\u0005\u0006".padEnd(60, " ")]) {
			const { bytes } = await zipFile([{ name: "a.txt", content: "stored" }], comment);
			expect(only(bytes).name).toBe("a.txt");
		}
	});

	it("does not look for the directory further back than a comment can be long", async () => {
		const { bytes, end } = await zipFile([{ name: "a.txt", content: "stored" }], "x".repeat(0xffff));
		const longer = new Uint8Array(bytes.byteLength + 1);
		longer.set(bytes);
		new DataView(longer.buffer).setUint16(end + 20, 0xffff, true);
		expect(codeOf(longer)).toBe("notZip");
	});

	it("refuses an empty file, text, and every truncation", async () => {
		expect(codeOf(new Uint8Array())).toBe("notZip");
		expect(codeOf(new TextEncoder().encode("This is a text file, and it is long enough to hold a directory."))).toBe("notZip");
		const { bytes } = await zipFile([{ name: "a.txt", content: TEXT, method: 8 }]);
		const codes = new Set(Array.from({ length: bytes.byteLength }, (_, length) => codeOf(bytes.subarray(0, length))));
		expect([...codes]).toEqual(["notZip"]);
	});

	it("refuses a directory that does not hold what the end record says", async () => {
		const { bytes, directory, end } = await zipFile([{ name: "a.txt", content: "stored" }]);
		const refused = [
			patched(bytes, (view) => view.setUint32(end + 16, directory + 1, true)),
			patched(bytes, (view) => view.setUint32(end + 16, 0xfffffffe, true)),
			patched(bytes, (view) => view.setUint32(end + 12, 0xfffffffe, true)),
			patched(bytes, (view) => view.setUint32(directory, 0, true)),
			patched(bytes, (view) => view.setUint16(directory + 28, 0xffff, true)),
			patched(bytes, (view) => view.setUint16(directory + 30, 1, true)),
			patched(bytes, (view) => {
				view.setUint16(end + 8, 2, true);
				view.setUint16(end + 10, 2, true);
			}),
		];
		expect(refused.map(codeOf)).toEqual(refused.map(() => "damaged"));
	});

	it("refuses ZIP64, by its markers and by its locator", async () => {
		const { bytes, directory, end } = await zipFile([{ name: "a.txt", content: "stored" }]);
		const locator = new Uint8Array(20);
		new DataView(locator.buffer).setUint32(0, 0x07064b50, true);
		const withLocator = new Uint8Array([...bytes.subarray(0, end), ...locator, ...bytes.subarray(end)]);
		const refused = [
			patched(bytes, (view) => {
				view.setUint16(end + 8, 0xffff, true);
				view.setUint16(end + 10, 0xffff, true);
			}),
			patched(bytes, (view) => view.setUint32(end + 12, 0xffffffff, true)),
			patched(bytes, (view) => view.setUint32(end + 16, 0xffffffff, true)),
			patched(bytes, (view) => view.setUint32(directory + 20, 0xffffffff, true)),
			patched(bytes, (view) => view.setUint32(directory + 24, 0xffffffff, true)),
			patched(bytes, (view) => view.setUint32(directory + 42, 0xffffffff, true)),
			withLocator,
		];
		expect(refused.map(codeOf)).toEqual(refused.map(() => "zip64"));
	});

	it("refuses an encrypted archive and one part of a divided archive", async () => {
		const encrypted = await zipFile([
			{ name: "a.txt", content: "stored" },
			{ name: "b.txt", content: "secret", flags: 1 },
		]);
		expect(codeOf(encrypted.bytes)).toBe("encrypted");
		expect(codeOf(patched(encrypted.bytes, (view) => view.setUint16(encrypted.end + 4, 1, true)))).toBe("divided");
	});
});

describe("readZipEntry", () => {
	it("reads a stored and a deflated entry", async () => {
		const { bytes } = await zipFile([
			{ name: "a.txt", content: "stored" },
			{ name: "b.txt", content: TEXT, method: 8 },
			{ name: "empty.txt", content: "", method: 8 },
		]);
		const contents = await Promise.all(readZipEntries(bytes).map((entry) => textOf(readZipEntry({ bytes, entry, maxSize: LIMIT }))));
		expect(contents).toEqual(["stored", TEXT, ""]);
	});

	it("inflates an entry whose compressed bytes need more than one piece", async () => {
		let seed = 1;
		const content = Uint8Array.from({ length: 100_000 }, () => {
			seed = (seed * 48271) % 2147483647;
			return seed & 0xff;
		});
		const { bytes } = await zipFile([{ name: "a.dll", content, method: 8 }]);
		expect(only(bytes).compressedSize).toBeGreaterThan(64 * 1024);
		expect(Buffer.from(await readOnly(bytes)).equals(Buffer.from(content))).toBe(true);
	});

	it("takes the sizes from the directory when the local header has a data descriptor, and the offset from the local header", async () => {
		for (const method of [0, 8]) {
			const { bytes } = await zipFile([{ name: "a.txt", content: TEXT, method, descriptor: true, localExtra: 28 }]);
			await expect(textOf(readOnly(bytes))).resolves.toBe(TEXT);
		}
	});

	it("refuses a compression method it does not know, and only for that entry", async () => {
		const { bytes } = await zipFile([
			{ name: "a.txt", content: "stored" },
			{ name: "b.txt", content: "other", method: 9 },
		]);
		const [stored, other] = readZipEntries(bytes);
		await expect(textOf(readZipEntry({ bytes, entry: stored as ZipEntry, maxSize: LIMIT }))).resolves.toBe("stored");
		await expect(readZipEntry({ bytes, entry: other as ZipEntry, maxSize: LIMIT })).rejects.toEqual(refusal("unsupportedMethod"));
	});

	it("refuses an entry whose declared size is over the limit", async () => {
		const { bytes } = await zipFile([{ name: "a.txt", content: TEXT, method: 8 }]);
		await expect(readOnly(bytes, TEXT.length)).resolves.toHaveLength(TEXT.length);
		await expect(readOnly(bytes, TEXT.length - 1)).rejects.toEqual(refusal("tooLarge"));
	});

	it("stops when an entry inflates to more than it declares", async () => {
		const content = new Uint8Array(32 * 1024 * 1024);
		const { bytes } = await zipFile([{ name: "bomb.txt", content, method: 8, declared: { size: 1000 } }]);
		await expect(readOnly(bytes)).rejects.toEqual(refusal("damaged"));
	});

	it("refuses content that does not agree with the directory", async () => {
		const declared = [
			{ method: 8, declared: { size: TEXT.length + 1 } },
			{ method: 0, declared: { size: TEXT.length - 1 } },
			{ method: 0, declared: { crc: 1 } },
			{ method: 8, declared: { compressedSize: 10 } },
			{ method: 0, declared: { compressedSize: 100_000, size: 100_000 } },
			{ method: 0, declared: { headerOffset: 1 } },
			{ method: 0, declared: { headerOffset: 0xfffffff0 } },
		];
		for (const entry of declared) {
			const { bytes } = await zipFile([{ name: "a.txt", content: TEXT, ...entry }]);
			await expect(readOnly(bytes)).rejects.toEqual(refusal("damaged"));
		}
	});

	it("refuses a deflated entry with a damaged byte", async () => {
		const { bytes } = await zipFile([{ name: "a.txt", content: TEXT, method: 8 }]);
		for (const at of [36, 40, 50]) {
			await expect(readOnly(patched(bytes, (view) => view.setUint8(at, view.getUint8(at) ^ 0xff)))).rejects.toEqual(refusal("damaged"));
		}
	});
});
