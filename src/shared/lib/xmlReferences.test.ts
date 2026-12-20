import { describe, expect, it } from "vitest";

import { decodeXmlReference } from "./xmlReferences";

describe("decodeXmlReference", () => {
	it("decodes the five predefined entities and character references", () => {
		expect(["amp", "lt", "gt", "quot", "apos", "#65", "#x1F600"].map(decodeXmlReference)).toEqual(["&", "<", ">", '"', "'", "A", "\u{1F600}"]);
	});

	it("is undefined for an unknown entity and for a code that is not an XML character", () => {
		expect(["nbsp", "toString", "#0", "#xD800", "#x110000", "#"].map(decodeXmlReference)).toEqual(Array(6).fill(undefined));
	});
});
