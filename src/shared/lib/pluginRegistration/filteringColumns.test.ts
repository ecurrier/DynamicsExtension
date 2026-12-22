import { describe, expect, it } from "vitest";

import { takesFilteringColumns } from "./filteringColumns";

describe("takesFilteringColumns", () => {
	it.each(["Update", "UpdateMultiple"])("is true for %s", (message) => {
		expect(takesFilteringColumns(message)).toBe(true);
	});

	it.each(["Create", "CreateMultiple", "Delete", "Upsert", "SetState", "update", ""])("is false for %j", (message) => {
		expect(takesFilteringColumns(message)).toBe(false);
	});
});
