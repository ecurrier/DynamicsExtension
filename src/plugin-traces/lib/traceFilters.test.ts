import { describe, expect, it } from "vitest";

import { DEFAULT_TRACE_QUERY, type TraceQuery } from "@/shared/types";

import { activeTraceFilterCount, clearedTraceQuery, correlationTraceQuery } from "./traceFilters";

const query = (changes: Partial<TraceQuery>): TraceQuery => ({ ...DEFAULT_TRACE_QUERY, ...changes });

describe("activeTraceFilterCount", () => {
	it("counts nothing for the default query", () => {
		expect(activeTraceFilterCount(DEFAULT_TRACE_QUERY)).toBe(0);
	});

	it("does not count Top, which is a size and not a filter", () => {
		expect(activeTraceFilterCount(query({ top: 5000 }))).toBe(0);
	});

	it("counts each text filter that holds something", () => {
		expect(activeTraceFilterCount(query({ typeName: "Contoso" }))).toBe(1);
		expect(activeTraceFilterCount(query({ typeName: "Contoso", primaryEntity: "account" }))).toBe(2);
	});

	it("ignores a text filter that holds only spaces", () => {
		expect(activeTraceFilterCount(query({ messageName: "   " }))).toBe(0);
	});

	it("counts the dates, the correlation id, the step id and the exceptions switch", () => {
		expect(activeTraceFilterCount(query({ from: "2026-11-14T09:00" }))).toBe(1);
		expect(activeTraceFilterCount(query({ to: "2026-11-14T10:00" }))).toBe(1);
		expect(activeTraceFilterCount(query({ correlationId: "0000" }))).toBe(1);
		expect(activeTraceFilterCount(query({ pluginStepId: "0000" }))).toBe(1);
		expect(activeTraceFilterCount(query({ exceptionsOnly: true }))).toBe(1);
	});

	it("counts them all together", () => {
		expect(
			activeTraceFilterCount(
				query({
					from: "a",
					to: "b",
					typeName: "c",
					messageName: "d",
					primaryEntity: "e",
					correlationId: "f",
					pluginStepId: "g",
					exceptionsOnly: true,
					top: 1000,
				})
			)
		).toBe(8);
	});
});

describe("clearedTraceQuery", () => {
	it("removes every filter, the step included, and keeps Top", () => {
		expect(clearedTraceQuery(query({ pluginStepId: "0000", typeName: "Contoso", top: 500 }))).toEqual({ ...DEFAULT_TRACE_QUERY, top: 500 });
	});
});

describe("correlationTraceQuery", () => {
	it("drops the step, which would hide the other traces of the correlation, and keeps the rest", () => {
		expect(correlationTraceQuery(query({ top: 500, pluginStepId: "s1", messageName: "Update" }), "c1")).toEqual(
			query({ top: 500, messageName: "Update", correlationId: "c1" })
		);
	});
});
