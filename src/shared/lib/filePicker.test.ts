import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fileHandleKey } from "./fileHandles";
import { readFileWithoutAsking } from "./filePicker";

const file = { name: "Contoso.Plugins.1.4.1.nupkg", lastModified: 42 } as File;

const fakeHandle = (overrides: Partial<Record<"queryPermission" | "requestPermission" | "getFile", unknown>> = {}) => {
	const handle = {
		queryPermission: vi.fn(async () => "granted"),
		requestPermission: vi.fn(async () => "granted"),
		getFile: vi.fn(async () => file),
		...overrides,
	};
	return { handle, asHandle: handle as unknown as FileSystemFileHandle };
};

describe("readFileWithoutAsking", () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	it("reads the file when the browser still holds permission, and never asks for it", async () => {
		const { handle, asHandle } = fakeHandle();
		await expect(readFileWithoutAsking(asHandle)).resolves.toBe(file);
		expect(handle.queryPermission).toHaveBeenCalledWith({ mode: "read" });
		expect(handle.requestPermission).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it.each(["prompt", "denied"])("does not touch the file when the answer is %s", async (state) => {
		const { handle, asHandle } = fakeHandle({ queryPermission: vi.fn(async () => state) });
		await expect(readFileWithoutAsking(asHandle)).resolves.toBeNull();
		expect(handle.getFile).not.toHaveBeenCalled();
		expect(handle.requestPermission).not.toHaveBeenCalled();
	});

	it("gives up when the permission query never settles", async () => {
		const { handle, asHandle } = fakeHandle({ queryPermission: () => new Promise(() => undefined) });
		const reading = readFileWithoutAsking(asHandle, 500);
		await vi.advanceTimersByTimeAsync(500);
		await expect(reading).resolves.toBeNull();
		expect(handle.getFile).not.toHaveBeenCalled();
	});

	it("treats a file that is gone, a refused query and a browser without the query as no file", async () => {
		const gone = fakeHandle({ getFile: () => Promise.reject(new DOMException("gone", "NotFoundError")) });
		const refused = fakeHandle({ queryPermission: () => Promise.reject(new Error("no")) });
		const missing = fakeHandle({ queryPermission: undefined });
		await expect(readFileWithoutAsking(gone.asHandle)).resolves.toBeNull();
		await expect(readFileWithoutAsking(refused.asHandle)).resolves.toBeNull();
		await expect(readFileWithoutAsking(missing.asHandle)).resolves.toBeNull();
	});
});

describe("fileHandleKey", () => {
	it("keeps the key of a Package and has its own for an Assembly", () => {
		expect(fileHandleKey("https://org.crm.dynamics.com", "p1")).toBe("https://org.crm.dynamics.com:p1");
		expect(fileHandleKey("https://org.crm.dynamics.com", "p1", "package")).toBe("https://org.crm.dynamics.com:p1");
		expect(fileHandleKey("https://org.crm.dynamics.com", "a1", "assembly")).toBe("https://org.crm.dynamics.com:assembly:a1");
	});
});
