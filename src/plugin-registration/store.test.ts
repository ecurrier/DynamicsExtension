import { describe, expect, it } from "vitest";

import { PAGE_CONNECTION } from "@/shared/connections";

import { createPluginRegistrationStore } from "./store";

const ENVIRONMENT = { kind: "environment" as const, environmentId: "env-dev" };

const create = () => createPluginRegistrationStore({ connection: PAGE_CONNECTION, grouping: "assembly" });

describe("the Plug-in Registration store", () => {
	it("opens on the launch's Connection and the remembered grouping with everything collapsed", () => {
		const state = createPluginRegistrationStore({ connection: ENVIRONMENT, grouping: "table" }).getState();
		expect(state).toMatchObject({ connection: ENVIRONMENT, grouping: "table", search: "" });
		expect([...state.expanded]).toEqual([]);
		expect([...state.closedWhileNarrowed]).toEqual([]);
	});

	it("expands and collapses one row at a time", () => {
		const store = create();
		store.getState().setOpen("package:p1", true);
		store.getState().setOpen("step:s1", true);
		expect([...store.getState().expanded]).toEqual(["package:p1", "step:s1"]);
		store.getState().setOpen("package:p1", false);
		expect([...store.getState().expanded]).toEqual(["step:s1"]);
	});

	it("keeps the same set when a row is already as asked", () => {
		const store = create();
		store.getState().setOpen("package:p1", true);
		const before = store.getState().expanded;
		store.getState().setOpen("package:p1", true);
		expect(store.getState().expanded).toBe(before);
	});

	it("keeps what is expanded across a change of grouping", () => {
		const store = create();
		store.getState().setOpen("package:p1", true);
		store.getState().setGrouping("table");
		store.getState().setOpen("table:account", true);
		store.getState().setGrouping("assembly");
		expect(store.getState().grouping).toBe("assembly");
		expect([...store.getState().expanded]).toEqual(["package:p1", "table:account"]);
	});

	it("records a group closed during a search apart from what the user expanded", () => {
		const store = create();
		store.getState().setOpen("package:p1", true);
		store.getState().setSearch("credit");
		store.getState().setOpen("pluginType:t1", false);
		expect([...store.getState().closedWhileNarrowed]).toEqual(["pluginType:t1"]);
		expect([...store.getState().expanded]).toEqual(["package:p1"]);
		store.getState().setOpen("pluginType:t1", true);
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
		expect([...store.getState().expanded]).toEqual(["package:p1"]);
	});

	it("opens a step's Images during a search as it does without one", () => {
		const store = create();
		store.getState().setSearch("credit");
		store.getState().setOpen("step:s1", true);
		expect([...store.getState().expanded]).toEqual(["step:s1"]);
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
	});

	it("forgets what was closed during a search when the search text changes", () => {
		const store = create();
		store.getState().setSearch("credit");
		store.getState().setOpen("pluginType:t1", false);
		store.getState().setSearch("credi");
		expect(store.getState().search).toBe("credi");
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
	});

	it("expands all the keys it is given on top of what is open", () => {
		const store = create();
		store.getState().setOpen("table:account", true);
		store.getState().setSearch("credit");
		store.getState().setOpen("package:p1", false);
		store.getState().expandAll(["package:p1", "pluginType:t1", "step:s1"]);
		expect([...store.getState().expanded]).toEqual(["table:account", "package:p1", "pluginType:t1", "step:s1"]);
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
	});

	it("collapses everything, in every grouping", () => {
		const store = create();
		store.getState().expandAll(["package:p1", "table:account", "step:s1"]);
		store.getState().collapseAll(["package:p1"]);
		expect([...store.getState().expanded]).toEqual([]);
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
	});

	it("closes the groups a search opened when everything is collapsed during the search", () => {
		const store = create();
		store.getState().setSearch("credit");
		store.getState().setOpen("step:s1", true);
		store.getState().collapseAll(["package:p1", "pluginType:t1"]);
		expect([...store.getState().expanded]).toEqual([]);
		expect([...store.getState().closedWhileNarrowed]).toEqual(["package:p1", "pluginType:t1"]);
	});

	it("starts with every filter off and keeps the filters it is given", () => {
		const store = create();
		expect(store.getState().filters).toEqual({ hideManaged: false, onlyDisabled: false, onlyWithWarning: false });
		store.getState().setFilters({ hideManaged: true, onlyDisabled: false, onlyWithWarning: true });
		expect(store.getState().filters).toEqual({ hideManaged: true, onlyDisabled: false, onlyWithWarning: true });
	});

	it("treats a filter as it treats a search when a group is closed", () => {
		const store = create();
		store.getState().setOpen("package:p1", true);
		store.getState().setFilters({ hideManaged: false, onlyDisabled: true, onlyWithWarning: false });
		store.getState().setOpen("pluginType:t1", false);
		store.getState().setOpen("step:s1", true);
		expect([...store.getState().closedWhileNarrowed]).toEqual(["pluginType:t1"]);
		expect([...store.getState().expanded]).toEqual(["package:p1", "step:s1"]);
		store.getState().collapseAll(["package:p1", "pluginType:t1"]);
		expect([...store.getState().closedWhileNarrowed]).toEqual(["package:p1", "pluginType:t1"]);
	});

	it("forgets what was closed under the filters when the filters change", () => {
		const store = create();
		store.getState().setFilters({ hideManaged: true, onlyDisabled: false, onlyWithWarning: false });
		store.getState().setOpen("package:p1", false);
		store.getState().setFilters({ hideManaged: true, onlyDisabled: true, onlyWithWarning: false });
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
	});

	it("records which steps have a write in flight", () => {
		const store = create();
		store.getState().setStepWriting("s1", true);
		store.getState().setStepWriting("s2", true);
		store.getState().setStepWriting("s1", false);
		expect([...store.getState().writingSteps]).toEqual(["s2"]);
		const before = store.getState().writingSteps;
		store.getState().setStepWriting("s1", false);
		expect(store.getState().writingSteps).toBe(before);
	});

	it("opens and closes a Bulk Run of step states", () => {
		const store = create();
		const run = { plan: { title: "Disable 1 step", action: "Disable", items: [] }, warning: "" };
		expect(store.getState().stepStateRun).toBeNull();
		store.getState().openStepStateRun(run);
		expect(store.getState().stepStateRun).toBe(run);
		store.getState().closeStepStateRun();
		expect(store.getState().stepStateRun).toBeNull();
	});

	it("closes an open Bulk Run and keeps the filters on another Connection", () => {
		const store = create();
		const filters = { hideManaged: true, onlyDisabled: false, onlyWithWarning: false };
		store.getState().setFilters(filters);
		store.getState().setStepWriting("s1", true);
		store.getState().openStepStateRun({ plan: { title: "Disable 1 step", action: "Disable", items: [] }, warning: "" });
		store.getState().setConnection(ENVIRONMENT);
		expect(store.getState().stepStateRun).toBeNull();
		expect([...store.getState().writingSteps]).toEqual([]);
		expect(store.getState().filters).toEqual(filters);
	});

	it("starts collapsed again on another Connection and keeps the search and the grouping", () => {
		const store = create();
		store.getState().setGrouping("message");
		store.getState().setSearch("credit");
		store.getState().setOpen("step:s1", true);
		store.getState().setOpen("message:Update", false);
		store.getState().setConnection(ENVIRONMENT);
		expect(store.getState()).toMatchObject({ connection: ENVIRONMENT, grouping: "message", search: "credit" });
		expect([...store.getState().expanded]).toEqual([]);
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
	});
});
