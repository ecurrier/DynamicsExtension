import { describe, expect, it } from "vitest";

import { STEP_STAGE } from "@/shared/types";
import { registrationImage } from "@/test/registration";

import { addImageLabel, imageColumnsPlaceholder, imagesStatusText, imageTypeFromPicker, imageTypeOptions, imageTypeText, removeImageLabel } from "./stepImages";

describe("the Image type picker", () => {
	it("offers the types the message and stage allow, in the platform's words", () => {
		expect(imageTypeOptions({ message: "Update", stage: STEP_STAGE.PostOperation }, "PreImage")).toEqual([
			{ value: "PreImage", text: "PreImage" },
			{ value: "PostImage", text: "PostImage" },
		]);
		expect(imageTypeOptions({ message: "Create", stage: STEP_STAGE.PostOperation }, "PostImage")).toEqual([{ value: "PostImage", text: "PostImage" }]);
		expect(imageTypeOptions({ message: "Delete", stage: STEP_STAGE.PostOperation }, "PreImage")).toEqual([{ value: "PreImage", text: "PreImage" }]);
	});

	it("keeps the type an Image has, also when it is not allowed or is both types", () => {
		expect(imageTypeOptions({ message: "Update", stage: STEP_STAGE.PreOperation }, "PostImage").map((option) => option.value)).toEqual([
			"PreImage",
			"PostImage",
		]);
		expect(imageTypeOptions({ message: "Update", stage: STEP_STAGE.PostOperation }, "Both")[2]).toEqual({ value: "Both", text: "PreImage and PostImage" });
		expect(imageTypeText("Both")).toBe("PreImage and PostImage");
	});

	it("reads a picked value as a type", () => {
		expect(["PreImage", "PostImage", "Both", "Sideways"].map(imageTypeFromPicker)).toEqual(["PreImage", "PostImage", "Both", null]);
	});
});

describe("what the Images part says", () => {
	it("says where Images are not available", () => {
		expect(imagesStatusText({ message: "Create", stage: STEP_STAGE.PreOperation, images: [] })).toBe("Not available for Create at PreOperation");
		expect(imagesStatusText({ message: "Delete", stage: STEP_STAGE.PreValidation, images: [] })).toBe("None");
		expect(imagesStatusText({ message: "Win", stage: STEP_STAGE.PostOperation, images: [registrationImage("i1")] })).toBe(
			"Not available for the message Win"
		);
		expect(imagesStatusText({ message: "", stage: STEP_STAGE.PreOperation, images: [] })).toBe("Select a message first");
	});

	it("says None for a step with no Images and nothing for a step with some", () => {
		expect(imagesStatusText({ message: "Update", stage: STEP_STAGE.PreOperation, images: [] })).toBe("None");
		expect(imagesStatusText({ message: "Update", stage: STEP_STAGE.PreOperation, images: [registrationImage("i1")] })).toBeNull();
	});

	it("shows All columns for an Image with no Columns", () => {
		expect(imageColumnsPlaceholder({ columns: [] })).toBe("All columns");
		expect(imageColumnsPlaceholder({ columns: ["name"] })).toBe("Type to find a Column");
	});

	it("names the buttons", () => {
		expect(addImageLabel("PostImage")).toBe("Add PostImage");
		expect(removeImageLabel({ entityAlias: "Before" })).toBe("Remove Image Before");
		expect(removeImageLabel({ entityAlias: " " })).toBe("Remove Image");
	});
});
