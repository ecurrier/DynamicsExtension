import { beforeEach, describe, expect, it } from "vitest";

import { type WorkspaceLaunch } from "@/shared/types";

import { useNavigationStore } from "./navigationStore";

const traces = (launchedAt: string): WorkspaceLaunch => ({
	id: "plugin-traces",
	launch: { tabId: 1, orgOrigin: "https://contoso.crm.dynamics.com", environmentName: "Contoso", launchedAt },
});

const registration = (launchedAt: string): WorkspaceLaunch => ({
	id: "plugin-registration",
	launch: { tabId: 1, environmentId: null, stepId: "s1", launchedAt },
});

const navigation = () => useNavigationStore.getState();

describe("the way back from a hosted Workspace", () => {
	beforeEach(() => useNavigationStore.setState({ currentAreaId: "utilities.admin", workspace: null, previousWorkspaces: [] }));

	it("goes back to the Area from a Workspace that was opened from it", () => {
		navigation().openWorkspace(traces("1"));
		navigation().closeWorkspace();
		expect(navigation().workspace).toBeNull();
		expect(navigation().currentAreaId).toBe("utilities.admin");
	});

	it("goes back to the Workspace a link was followed from, and then to the Area", () => {
		navigation().openWorkspace(traces("1"));
		navigation().openWorkspace(registration("2"));
		navigation().closeWorkspace();
		expect(navigation().workspace).toEqual(traces("1"));
		navigation().closeWorkspace();
		expect(navigation().workspace).toBeNull();
	});

	it("holds each Workspace once, however often the links between two are followed", () => {
		navigation().openWorkspace(traces("1"));
		navigation().openWorkspace(registration("2"));
		navigation().openWorkspace(traces("3"));
		navigation().openWorkspace(registration("4"));
		expect(navigation().workspace).toEqual(registration("4"));
		expect(navigation().previousWorkspaces).toEqual([traces("3")]);
	});

	it("replaces an open Workspace with a new launch of the same one", () => {
		navigation().openWorkspace(registration("1"));
		navigation().openWorkspace(registration("2"));
		expect(navigation().workspace).toEqual(registration("2"));
		expect(navigation().previousWorkspaces).toEqual([]);
	});

	it("forgets the Workspaces when the user goes to an Area", () => {
		navigation().openWorkspace(traces("1"));
		navigation().openWorkspace(registration("2"));
		navigation().navigate("utilities.developer");
		expect(navigation().workspace).toBeNull();
		expect(navigation().previousWorkspaces).toEqual([]);
	});
});
