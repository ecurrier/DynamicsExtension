import { describe, expect, it } from "vitest";

import { areaWorkspaceLaunch, registeredStepLaunch, tracesLaunch } from "./areaLaunch";

const context = {
	tabId: 7,
	orgOrigin: "https://contoso.crm.dynamics.com",
	environmentName: "Contoso",
	pageReady: true,
	now: "2026-11-14T10:00:00.000Z",
};

describe("areaWorkspaceLaunch", () => {
	it("carries the tool into a Schema Tools launch", () => {
		expect(areaWorkspaceLaunch({ id: "schema-tools", tool: "polymorphic" }, context)).toEqual({
			id: "schema-tools",
			launch: { tool: "polymorphic", tabId: 7, environmentId: null, launchedAt: context.now },
		});
	});

	it("carries the tool into a Security Tools launch", () => {
		expect(areaWorkspaceLaunch({ id: "security-tools", tool: "privileges" }, context)).toEqual({
			id: "security-tools",
			launch: { tool: "privileges", tabId: 7, environmentId: null, launchedAt: context.now },
		});
	});

	it("gives the Trace Viewer the tab it reads through", () => {
		expect(areaWorkspaceLaunch({ id: "plugin-traces" }, context)).toEqual({
			id: "plugin-traces",
			launch: { tabId: 7, orgOrigin: context.orgOrigin, environmentName: "Contoso", launchedAt: context.now },
		});
	});

	it("refuses a Trace Viewer launch with no tab or no org", () => {
		expect(areaWorkspaceLaunch({ id: "plugin-traces" }, { ...context, tabId: null })).toBeNull();
		expect(areaWorkspaceLaunch({ id: "plugin-traces" }, { ...context, orgOrigin: null })).toBeNull();
	});

	it("opens the Data Transporter without a page, because it can read a saved environment instead", () => {
		expect(areaWorkspaceLaunch({ id: "data-transporter" }, { ...context, pageReady: false })).toEqual({
			id: "data-transporter",
			launch: { tabId: null, orgOrigin: null, environmentName: null, launchedAt: context.now },
		});
	});

	it("gives the Data Transporter the page as a source when the page is ready", () => {
		expect(areaWorkspaceLaunch({ id: "data-transporter" }, context)).toEqual({
			id: "data-transporter",
			launch: { tabId: 7, orgOrigin: context.orgOrigin, environmentName: "Contoso", launchedAt: context.now },
		});
	});

	it("opens the Query Builder on the page's tab with no Query", () => {
		expect(areaWorkspaceLaunch({ id: "query-builder" }, context)).toEqual({
			id: "query-builder",
			launch: { tabId: 7, environmentId: null, fetchXml: null, launchedAt: context.now },
		});
	});

	it("opens Plug-in Registration on the page's tab with no step to arrive at", () => {
		expect(areaWorkspaceLaunch({ id: "plugin-registration" }, context)).toEqual({
			id: "plugin-registration",
			launch: { tabId: 7, environmentId: null, stepId: null, launchedAt: context.now },
		});
	});

	it("opens Plug-in Registration with no tab, because it can read a saved Environment", () => {
		expect(areaWorkspaceLaunch({ id: "plugin-registration" }, { ...context, tabId: null, pageReady: false })).toEqual({
			id: "plugin-registration",
			launch: { tabId: null, environmentId: null, stepId: null, launchedAt: context.now },
		});
	});

	it("refuses the Results Viewer,which opens from a results footer and not from navigation", () => {
		expect(areaWorkspaceLaunch({ id: "results-viewer" }, context)).toBeNull();
	});
});

describe("registeredStepLaunch", () => {
	const stepId = "00000000-0000-4000-8000-000000004002";

	it("opens Plug-in Registration on a step over the page's tab", () => {
		expect(registeredStepLaunch({ stepId, connection: { kind: "page" } }, context)).toEqual({
			id: "plugin-registration",
			launch: { tabId: 7, environmentId: null, stepId, launchedAt: context.now },
		});
	});

	it("opens it over the Environment the caller reads, with or without a tab", () => {
		const connection = { kind: "environment" as const, environmentId: "env-dev" };
		expect(registeredStepLaunch({ stepId, connection }, context)).toMatchObject({ launch: { tabId: 7, environmentId: "env-dev", stepId } });
		expect(registeredStepLaunch({ stepId, connection }, { ...context, tabId: null })).toMatchObject({ launch: { tabId: null, environmentId: "env-dev" } });
	});
});

describe("tracesLaunch", () => {
	it("opens the Trace Viewer on the page's tab with the filter", () => {
		const filter = { kind: "pluginType" as const, typeName: "Contoso.Plugins.AuditWriter" };
		expect(tracesLaunch(filter, context)).toEqual({
			id: "plugin-traces",
			launch: { tabId: 7, orgOrigin: context.orgOrigin, environmentName: "Contoso", launchedAt: context.now, filter },
		});
	});

	it("refuses when there is no page to read traces through", () => {
		expect(tracesLaunch({ kind: "pluginType", typeName: "Contoso.Plugins.AuditWriter" }, { ...context, tabId: null })).toBeNull();
	});
});
