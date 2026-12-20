import { describe, expect, it } from "vitest";

import { registrationOf, registrationStep } from "@/test/registration";

import { arrivalOf } from "./arrival";

const STEP = "00000000-0000-4000-8000-00000000400a";

const data = registrationOf({ steps: [registrationStep(STEP)] });

describe("arrivalOf", () => {
	it("waits until the Registration is read", () => {
		expect(arrivalOf(STEP, { data: undefined, isSuccess: false, isFetching: true })).toEqual({ state: "waiting" });
		expect(arrivalOf(STEP, { data, isSuccess: false, isFetching: false })).toEqual({ state: "waiting" });
	});

	it("does nothing for a launch with no step, or after the arrival", () => {
		expect(arrivalOf(null, { data, isSuccess: true, isFetching: false })).toEqual({ state: "waiting" });
	});

	it("finds the step, in any spelling of its id", () => {
		expect(arrivalOf(`{${STEP.toUpperCase()}}`, { data, isSuccess: true, isFetching: false })).toEqual({ state: "found", stepId: STEP });
	});

	it("says that a step is missing only after the list was read again", () => {
		const other = "00000000-0000-4000-8000-000000004999";
		expect(arrivalOf(other, { data, isSuccess: true, isFetching: true })).toEqual({ state: "waiting" });
		expect(arrivalOf(other, { data, isSuccess: true, isFetching: false })).toEqual({ state: "missing" });
	});
});
