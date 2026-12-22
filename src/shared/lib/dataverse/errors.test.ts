import { describe, expect, it } from "vitest";

import { PageCommandError } from "@/messaging/tab/PageCommandError";

import { isTimeoutError } from "./errors";
import { DataverseHttpError, DataverseTimeoutError } from "./http";

describe("isTimeoutError", () => {
	it("knows a request that got no answer in time, on both Connections", () => {
		expect(isTimeoutError(new DataverseTimeoutError(300_000))).toBe(true);
		expect(isTimeoutError(new PageCommandError("pluginRegistration.registerPackage", "Timeout", "The page did not respond"))).toBe(true);
	});

	it("does not take a refusal for one", () => {
		const others = [
			new DataverseHttpError(400, "Bad Request", ""),
			new PageCommandError("x", "DataverseHttpError", "Refused"),
			new Error("Timeout"),
			null,
			"Timeout",
		];
		expect(others.map(isTimeoutError)).toEqual(others.map(() => false));
	});
});
