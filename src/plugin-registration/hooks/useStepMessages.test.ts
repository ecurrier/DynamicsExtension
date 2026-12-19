import { QueryClient, QueryObserver, skipToken } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createGateway } from "@/shared/connections";
import { type Environment } from "@/shared/storage";
import { type QueryTable } from "@/shared/types";
import { createFakeHttp } from "@/test/fakeHttp";

import { pluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { messagesForTableQuery, stepMessagesQuery, tablesForMessageQuery } from "./useStepMessages";
import { tableColumnsQuery } from "./useTableColumns";
import { registrationTablesGateway } from "./useTableNames";

const fake = vi.hoisted(() => ({ http: null as unknown }));

const mocks = vi.hoisted(() => ({
	invoke: vi.fn(async (_tabId: number, _command: string, _args: unknown): Promise<unknown> => null),
	getEnvironmentHttp: vi.fn(async (_environment: { id: string }, _options?: unknown) => fake.http),
}));

vi.mock("@/messaging/client", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	invoke: mocks.invoke,
}));

vi.mock("@/shared/connections/environmentHttp", () => ({ getEnvironmentHttp: mocks.getEnvironmentHttp }));

const environment = (id: string): Environment => ({
	id,
	name: id,
	environmentType: "Commercial",
	modelDrivenAppUrl: "https://org.crm.dynamics.com/",
	powerPagesUrl: "",
	environmentId: "",
	notes: "",
	servicePrincipalId: null,
	alert: null,
});

const MESSAGE = "11111111-1111-4111-8111-111111111111";
const FILTER = "22222222-2222-4222-8222-222222222222";
const MESSAGES = [{ id: MESSAGE, name: "Update", isCustomApi: false }];
const TABLE_MESSAGES = [{ id: MESSAGE, name: "Update", filterId: FILTER }];
const MESSAGE_TABLES = { tables: [{ table: "account", filterId: FILTER }], allowsNoTable: false, noTableFilterId: null };

const ACCOUNT = {
	logicalName: "account",
	displayName: "Account",
	entitySetName: "accounts",
	primaryIdAttribute: "accountid",
	primaryNameAttribute: "name",
	columns: [{ logicalName: "name", displayName: "Account Name" }],
	manyToOne: [],
	oneToMany: [],
	manyToMany: [],
} as unknown as QueryTable;

const answers: Record<string, unknown> = {
	"pluginRegistration.listMessages": MESSAGES,
	"pluginRegistration.listMessagesForTable": TABLE_MESSAGES,
	"pluginRegistration.listTablesForMessage": MESSAGE_TABLES,
	"query.getTable": ACCOUNT,
};

const page = (tabId = 4, ready = true) => createGateway(pluginRegistrationGateway, { kind: "page", tabId, ready });
const overEnvironment = (id: string) => createGateway(pluginRegistrationGateway, { kind: "environment", environment: environment(id) });
const tablesPage = (ready = true) => createGateway(registrationTablesGateway, { kind: "page", tabId: 4, ready });

const commandsSent = (): unknown[][] => mocks.invoke.mock.calls.map(([, command, args]) => [command, args]);

beforeEach(() => {
	mocks.invoke.mockReset();
	mocks.invoke.mockImplementation(async (_tabId, command) => answers[command] ?? null);
	mocks.getEnvironmentHttp.mockClear();
});

describe("stepMessagesQuery", () => {
	it("reads the messages once for a Connection and keeps them for the visit", async () => {
		const client = new QueryClient();
		const options = stepMessagesQuery(page());
		await expect(client.fetchQuery(options)).resolves.toEqual(MESSAGES);
		await expect(client.fetchQuery(stepMessagesQuery(page()))).resolves.toEqual(MESSAGES);
		expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith(4, "pluginRegistration.listMessages", undefined, { timeoutMs: 90_000 });
		expect(options).toMatchObject({ staleTime: Infinity, gcTime: Infinity, retry: false, enabled: true });
	});

	it("reads them again for another Connection", async () => {
		const { http, calls } = createFakeHttp({ "sdkmessages?": { value: [] }, "customapis?": { value: [] } });
		fake.http = http;
		const client = new QueryClient();
		await client.fetchQuery(stepMessagesQuery(page(4)));
		await client.fetchQuery(stepMessagesQuery(page(5)));
		await expect(client.fetchQuery(stepMessagesQuery(overEnvironment("env-1")))).resolves.toEqual([]);
		await client.fetchQuery(stepMessagesQuery(overEnvironment("env-1")));
		await client.fetchQuery(stepMessagesQuery(overEnvironment("env-2")));
		expect(mocks.invoke.mock.calls.map(([tabId]) => tabId)).toEqual([4, 5]);
		expect(mocks.getEnvironmentHttp.mock.calls.map(([target]) => target.id)).toEqual(["env-1", "env-2"]);
		expect(mocks.getEnvironmentHttp).toHaveBeenCalledWith(expect.anything(), { timeoutMs: 90_000 });
		expect(calls).toHaveLength(4);
		expect(stepMessagesQuery(page(4)).queryKey).toEqual(["page", 4, "pluginRegistration.listMessages", null]);
		expect(stepMessagesQuery(overEnvironment("env-1")).queryKey).toEqual(["connection", "env-1", "pluginRegistration.listMessages", null]);
	});

	it("waits until the Connection is ready", async () => {
		const client = new QueryClient();
		const observer = new QueryObserver(client, stepMessagesQuery(page(4, false)));
		const stop = observer.subscribe(() => undefined);
		await Promise.resolve();
		expect(observer.getCurrentResult().fetchStatus).toBe("idle");
		expect(mocks.invoke).not.toHaveBeenCalled();
		observer.setOptions(stepMessagesQuery(page(4, true)));
		await vi.waitFor(() => expect(observer.getCurrentResult().data).toEqual(MESSAGES));
		stop();
	});
});

describe("messagesForTableQuery and tablesForMessageQuery", () => {
	it("read one Table's messages and one message's Tables, once for each", async () => {
		const client = new QueryClient();
		const gateway = page();
		await expect(client.fetchQuery(messagesForTableQuery(gateway, "account"))).resolves.toEqual(TABLE_MESSAGES);
		await client.fetchQuery(messagesForTableQuery(gateway, "account"));
		await client.fetchQuery(messagesForTableQuery(gateway, "contact"));
		await expect(client.fetchQuery(tablesForMessageQuery(gateway, MESSAGE))).resolves.toEqual(MESSAGE_TABLES);
		await client.fetchQuery(tablesForMessageQuery(gateway, MESSAGE));
		expect(commandsSent()).toEqual([
			["pluginRegistration.listMessagesForTable", { table: "account" }],
			["pluginRegistration.listMessagesForTable", { table: "contact" }],
			["pluginRegistration.listTablesForMessage", { messageId: MESSAGE }],
		]);
		expect(messagesForTableQuery(gateway, "account").queryKey).toEqual(["page", 4, "pluginRegistration.listMessagesForTable", { table: "account" }]);
		expect(tablesForMessageQuery(overEnvironment("env-1"), MESSAGE).queryKey).toEqual([
			"connection",
			"env-1",
			"pluginRegistration.listTablesForMessage",
			{ messageId: MESSAGE },
		]);
	});

	it("read nothing while no Table or no message is chosen", async () => {
		const client = new QueryClient();
		expect(messagesForTableQuery(page(), null).queryFn).toBe(skipToken);
		expect(tablesForMessageQuery(page(), null).queryFn).toBe(skipToken);
		const forTable = new QueryObserver(client, messagesForTableQuery(page(), null));
		const forMessage = new QueryObserver(client, tablesForMessageQuery(page(), null));
		const stops = [forTable.subscribe(() => undefined), forMessage.subscribe(() => undefined)];
		await Promise.resolve();
		expect([forTable.getCurrentResult().fetchStatus, forMessage.getCurrentResult().fetchStatus]).toEqual(["idle", "idle"]);
		expect(mocks.invoke).not.toHaveBeenCalled();
		forTable.setOptions(messagesForTableQuery(page(), "account"));
		forMessage.setOptions(tablesForMessageQuery(page(), MESSAGE));
		await vi.waitFor(() => expect(forTable.getCurrentResult().data).toEqual(TABLE_MESSAGES));
		await vi.waitFor(() => expect(forMessage.getCurrentResult().data).toEqual(MESSAGE_TABLES));
		stops.forEach((stop) => stop());
	});
});

describe("tableColumnsQuery", () => {
	it("reads a Table through the existing reader and gives its Columns", async () => {
		const client = new QueryClient();
		const observer = new QueryObserver(client, tableColumnsQuery(tablesPage(), "account"));
		const stop = observer.subscribe(() => undefined);
		await vi.waitFor(() => expect(observer.getCurrentResult().data).toEqual(ACCOUNT.columns));
		stop();
		expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith(4, "query.getTable", { logicalName: "account" }, { timeoutMs: 90_000 });
		expect(tableColumnsQuery(tablesPage(), "account").queryKey).toEqual(["page", 4, "query.getTable", { logicalName: "account" }]);
	});

	it("reads nothing while no Table is chosen", () => {
		expect(tableColumnsQuery(tablesPage(), null).queryFn).toBe(skipToken);
		expect(tableColumnsQuery(tablesPage(false), "account").enabled).toBe(false);
	});
});
