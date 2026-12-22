import { describe, expect, it } from "vitest";

import { STEP_MODE, STEP_STAGE } from "@/shared/types";
import { registrationStep } from "@/test/registration";

import { compareRunOrder } from "./runOrder";

const ordered = (steps: ReturnType<typeof registrationStep>[]): string[] => [...steps].sort(compareRunOrder).map((step) => step.id);

describe("compareRunOrder", () => {
	it("runs the four lanes in order: PreValidation, PreOperation, PostOperation synchronous, PostOperation asynchronous", () => {
		const steps = [
			registrationStep("post-async", { stage: STEP_STAGE.PostOperation, mode: STEP_MODE.Asynchronous }),
			registrationStep("post-sync", { stage: STEP_STAGE.PostOperation }),
			registrationStep("pre-operation", { stage: STEP_STAGE.PreOperation }),
			registrationStep("pre-validation", { stage: STEP_STAGE.PreValidation }),
		];
		expect(ordered(steps)).toEqual(["pre-validation", "pre-operation", "post-sync", "post-async"]);
	});

	it("puts a synchronous step before an asynchronous one whatever their execution order", () => {
		const steps = [
			registrationStep("async-1", { stage: STEP_STAGE.PostOperation, mode: STEP_MODE.Asynchronous, executionOrder: 1 }),
			registrationStep("sync-9", { stage: STEP_STAGE.PostOperation, executionOrder: 9 }),
		];
		expect(ordered(steps)).toEqual(["sync-9", "async-1"]);
	});

	it("puts an earlier stage first whatever the execution order", () => {
		const steps = [
			registrationStep("pre-operation-1", { stage: STEP_STAGE.PreOperation, executionOrder: 1 }),
			registrationStep("pre-validation-9", { stage: STEP_STAGE.PreValidation, executionOrder: 9 }),
		];
		expect(ordered(steps)).toEqual(["pre-validation-9", "pre-operation-1"]);
	});

	it("orders one lane by execution order", () => {
		const steps = [
			registrationStep("third", { executionOrder: 10 }),
			registrationStep("first", { executionOrder: 1 }),
			registrationStep("second", { executionOrder: 2 }),
		];
		expect(ordered(steps)).toEqual(["first", "second", "third"]);
	});

	it("falls back to the name when the execution order is the same, ignoring case", () => {
		const steps = [registrationStep("c", { name: "charlie" }), registrationStep("a", { name: "alpha" }), registrationStep("b", { name: "Bravo" })];
		expect(ordered(steps)).toEqual(["a", "b", "c"]);
	});

	it("reports steps that tie on everything as equal", () => {
		expect(compareRunOrder(registrationStep("one", { name: "Same" }), registrationStep("two", { name: "Same" }))).toBe(0);
	});
});
