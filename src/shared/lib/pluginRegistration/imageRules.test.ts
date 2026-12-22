import { describe, expect, it } from "vitest";

import { type ImageType, STEP_STAGE } from "@/shared/types";

import { imagePropertyName, imageTypesFor } from "./imageRules";

const { PreValidation, PreOperation, PostOperation } = STEP_STAGE;

const PRE: ImageType[] = ["PreImage"];
const POST: ImageType[] = ["PostImage"];
const PRE_AND_POST: ImageType[] = ["PreImage", "PostImage"];

describe("imageTypesFor", () => {
	it.each([
		["Create", PreValidation, []],
		["Create", PreOperation, []],
		["Create", PostOperation, POST],
		["Update", PreValidation, PRE],
		["Update", PreOperation, PRE],
		["Update", PostOperation, PRE_AND_POST],
		["Delete", PreValidation, PRE],
		["Delete", PreOperation, PRE],
		["Delete", PostOperation, PRE],
		["SetState", PreValidation, PRE],
		["SetState", PreOperation, PRE],
		["SetState", PostOperation, PRE_AND_POST],
	])("offers for %s at stage %i: %j", (message, stage, expected) => {
		expect(imageTypesFor(message, stage)).toEqual(expected);
	});

	it.each(["Assign", "Route", "Merge", "Send", "DeliverIncoming", "DeliverPromote"])("treats %s as it treats Update", (message) => {
		expect(imageTypesFor(message, PreOperation)).toEqual(PRE);
		expect(imageTypesFor(message, PostOperation)).toEqual(PRE_AND_POST);
	});

	it.each(["Retrieve", "RetrieveMultiple", "CreateMultiple", "UpdateMultiple", "Associate", "contoso_CloseQuarter", "create", "constructor", ""])(
		"offers no Image for %j, which the documented table does not list",
		(message) => {
			expect(imageTypesFor(message, PreValidation)).toEqual([]);
			expect(imageTypesFor(message, PreOperation)).toEqual([]);
			expect(imageTypesFor(message, PostOperation)).toEqual([]);
		}
	);

	it("never offers Both", () => {
		expect(imageTypesFor("Update", PostOperation)).not.toContain("Both");
	});
});

describe("imagePropertyName", () => {
	it.each([
		["Create", "Id"],
		["Update", "Target"],
		["Delete", "Target"],
		["Assign", "Target"],
		["Route", "Target"],
		["SetState", "EntityMoniker"],
		["Merge", "Target"],
		["Send", "EmailId"],
		["DeliverIncoming", "EmailId"],
		["DeliverPromote", "EmailId"],
	])("uses for %s the request property %s", (message, property) => {
		expect(imagePropertyName(message)).toBe(property);
	});

	it.each(["Retrieve", "UpdateMultiple", "contoso_CloseQuarter", "constructor", ""])("has no request property for %j", (message) => {
		expect(imagePropertyName(message)).toBeNull();
	});
});
