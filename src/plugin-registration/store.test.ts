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
		expect([...state.closedInSearch]).toEqual([]);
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
		expect([...store.getState().closedInSearch]).toEqual(["pluginType:t1"]);
		expect([...store.getState().expanded]).toEqual(["package:p1"]);
		store.getState().setOpen("pluginType:t1", true);
		expect([...store.getState().closedInSearch]).toEqual([]);
		expect([...store.getState().expanded]).toEqual(["package:p1"]);
	});

	it("opens a step's Images during a search as it does without one", () => {
		const store = create();
		store.getState().setSearch("credit");
		store.getState().setOpen("step:s1", true);
		expect([...store.getState().expanded]).toEqual(["step:s1"]);
		expect([...store.getState().closedInSearch]).toEqual([]);
	});

	it("forgets what was closed during a search when the search text changes", () => {
		const store = create();
		store.getState().setSearch("credit");
		store.getState().setOpen("pluginType:t1", false);
		store.getState().setSearch("credi");
		expect(store.getState().search).toBe("credi");
		expect([...store.getState().closedInSearch]).toEqual([]);
	});

	it("expands all the keys it is given on top of what is open", () => {
		const store = create();
		store.getState().setOpen("table:account", true);
		store.getState().setSearch("credit");
		store.getState().setOpen("package:p1", false);
		store.getState().expandAll(["package:p1", "pluginType:t1", "step:s1"]);
		expect([...store.getState().expanded]).toEqual(["table:account", "package:p1", "pluginType:t1", "step:s1"]);
		expect([...store.getState().closedInSearch]).toEqual([]);
	});

	it("collapses everything, in every grouping", () => {
		const store = create();
		store.getState().expandAll(["package:p1", "table:account", "step:s1"]);
		store.getState().collapseAll(["package:p1"]);
		expect([...store.getState().expanded]).toEqual([]);
		expect([...store.getState().closedInSearch]).toEqual([]);
	});

	it("closes the groups a search opened when everything is collapsed during the search", () => {
		const store = create();
		store.getState().setSearch("credit");
		store.getState().setOpen("step:s1", true);
		store.getState().collapseAll(["package:p1", "pluginType:t1"]);
		expect([...store.getState().expanded]).toEqual([]);
		expect([...store.getState().closedInSearch]).toEqual(["package:p1", "pluginType:t1"]);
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
		expect([...store.getState().closedInSearch]).toEqual([]);
	});
});
