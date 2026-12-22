import { describe, expect, it } from "vitest";

import { GROUPING_LABELS, GROUPINGS, toGrouping } from "./grouping";

describe("groupings", () => {
	it("lists the three groupings in the order of the tabs", () => {
		expect(GROUPINGS.map((grouping) => GROUPING_LABELS[grouping])).toEqual(["By Assembly", "By Table", "By message"]);
	});

	it("reads a stored grouping and falls back to By Assembly for anything else", () => {
		expect(toGrouping("table")).toBe("table");
		expect(toGrouping("message")).toBe("message");
		expect(toGrouping("assembly")).toBe("assembly");
		expect(toGrouping("pipeline")).toBe("assembly");
		expect(toGrouping(undefined)).toBe("assembly");
		expect(toGrouping(null)).toBe("assembly");
	});
});
