import { describe, expect, it } from "vitest";

import { PAGE_CONNECTION } from "@/shared/connections";
import { type RegistrationGroup } from "@/shared/types";
import { registrationPluginType, registrationStep } from "@/test/registration";

import { traceFilterOfGroup, traceFilterOfStep, tracesBlocked, TRACES_NEED_PAGE, TRACES_NEED_SAVE } from "./traces";

const ENVIRONMENT = { kind: "environment" as const, environmentId: "env-dev" };

const TYPE_GROUP: RegistrationGroup = {
	kind: "pluginType",
	pluginType: registrationPluginType("t1", { typeName: "Contoso.Plugins.AuditWriter" }),
	key: "pluginType:t1",
	stepCount: 0,
	groups: [],
	stepIds: [],
};

describe("tracesBlocked", () => {
	it("allows the traces of a saved step on the page Connection", () => {
		expect(tracesBlocked({ connection: PAGE_CONNECTION })).toBeNull();
		expect(tracesBlocked({ connection: PAGE_CONNECTION, changed: false })).toBeNull();
	});

	it("asks for the page Connection first, and then for a save", () => {
		expect(tracesBlocked({ connection: ENVIRONMENT, changed: true })).toBe(TRACES_NEED_PAGE);
		expect(tracesBlocked({ connection: PAGE_CONNECTION, changed: true })).toBe(TRACES_NEED_SAVE);
	});
});

describe("the filter the Trace Viewer opens with", () => {
	it("is the step's id, with a label to read", () => {
		const step = registrationStep("s1", { pluginTypeName: "Contoso.Plugins.ValidateCredit", message: "Update", table: "account" });
		expect(traceFilterOfStep(step)).toEqual({ kind: "step", id: "s1", label: "ValidateCredit: Update of account" });
	});

	it("is the full type name for a Plug-in Type, and nothing for another group", () => {
		expect(traceFilterOfGroup(TYPE_GROUP)).toEqual({ kind: "pluginType", typeName: "Contoso.Plugins.AuditWriter" });
		expect(traceFilterOfGroup({ kind: "message", message: "Update", key: "message:Update", stepCount: 0, groups: [], stepIds: [] })).toBeNull();
	});
});
