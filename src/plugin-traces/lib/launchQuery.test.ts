import { describe, expect, it } from "vitest";

import { DEFAULT_TRACE_QUERY, type TraceLaunchFilter } from "@/shared/types";

import { launchedStepLabel, launchTraceQuery } from "./launchQuery";

const STEP: TraceLaunchFilter = { kind: "step", id: "00000000-0000-4000-8000-000000004002", label: "ValidateCreditLimit: Update of account" };

describe("launchTraceQuery", () => {
	it("starts with no filter for an ordinary launch and for a launch stored before filters existed", () => {
		expect(launchTraceQuery({})).toEqual(DEFAULT_TRACE_QUERY);
		expect(launchTraceQuery({ filter: null })).toEqual(DEFAULT_TRACE_QUERY);
	});

	it("starts on the traces of one step", () => {
		expect(launchTraceQuery({ filter: STEP })).toEqual({ ...DEFAULT_TRACE_QUERY, pluginStepId: "00000000-0000-4000-8000-000000004002" });
	});

	it("starts on the traces of one Plug-in Type, by its full name", () => {
		expect(launchTraceQuery({ filter: { kind: "pluginType", typeName: "Contoso.Plugins.AuditWriter" } })).toEqual({
			...DEFAULT_TRACE_QUERY,
			typeName: "Contoso.Plugins.AuditWriter",
		});
	});
});

describe("launchedStepLabel", () => {
	it("names the step only while its id is the one in the filter", () => {
		expect(launchedStepLabel({ filter: STEP }, STEP.id)).toBe("ValidateCreditLimit: Update of account");
		expect(launchedStepLabel({ filter: STEP }, null)).toBeUndefined();
		expect(launchedStepLabel({ filter: STEP }, "00000000-0000-4000-8000-000000004003")).toBeUndefined();
		expect(launchedStepLabel({}, STEP.id)).toBeUndefined();
	});
});
