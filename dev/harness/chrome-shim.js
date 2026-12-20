(() => {
	const listeners = [];
	const grantedOrigins = new Set(new URLSearchParams(location.search).get("granted") === "1" ? ["https://org12345.crm.dynamics.com/*"] : []);
	const permissionListeners = { added: [] };
	const tabListeners = { removed: [], updated: [], history: [], activated: [] };
	const sidePanelOptions = { path: "sidepanel.html", enabled: true, openPanelOnActionClick: false };
	const pageTarget = { entityLogicalName: "account", recordId: null, formId: null, viewId: null };
	// Add ?closedTab=<id> to the harness URL to exercise the "tab has been closed" path.
	const closedTabs = new Set(
		(new URLSearchParams(location.search).get("closedTab") ?? "")
			.split(",")
			.map((value) => Number(value))
			.filter((value) => Number.isInteger(value) && value > 0)
	);
	// These items survive a reload of the same tab, so the Query Builder's remembered Queries can be checked.
	const persistedKeys = { local: ["workingQuery", "queryHistory", "storedQueries", "registrationGrouping", "registrationSolutions"], session: [] };
	const persistedKey = (areaName, key) => `harness:${areaName}:${key}`;
	const persist = (areaName, key, value) => {
		if (!(persistedKeys[areaName] ?? []).includes(key)) {
			return;
		}
		try {
			if (value === undefined) {
				sessionStorage.removeItem(persistedKey(areaName, key));
			} else {
				sessionStorage.setItem(persistedKey(areaName, key), JSON.stringify(value));
			}
		} catch {
			// sessionStorage can be unavailable; the item then lives in memory only.
		}
	};
	const restorePersisted = (areaName) => {
		const restored = {};
		for (const key of persistedKeys[areaName] ?? []) {
			try {
				const raw = sessionStorage.getItem(persistedKey(areaName, key));
				if (raw !== null) {
					restored[key] = JSON.parse(raw);
				}
			} catch {
				// Ignore an unreadable entry and keep the seed.
			}
		}
		return restored;
	};
	const takeQueryBuilderLaunch = () => {
		try {
			const raw = sessionStorage.getItem("harness:queryBuilderLaunch");
			sessionStorage.removeItem("harness:queryBuilderLaunch");
			return raw === null ? null : JSON.parse(raw);
		} catch {
			return null;
		}
	};
	const makeArea = (initial, areaName = "local") => {
		const store = { ...initial, ...restorePersisted(areaName) };
		return {
			get: async (keys) => {
				if (keys === null || keys === undefined) {
					return { ...store };
				}
				const list = Array.isArray(keys) ? keys : typeof keys === "string" ? [keys] : Object.keys(keys);
				const out = {};
				for (const k of list) {
					if (k in store) {
						out[k] = store[k];
					}
				}
				return out;
			},
			set: async (items) => {
				const changes = {};
				for (const [k, v] of Object.entries(items)) {
					changes[k] = { oldValue: store[k], newValue: v };
					store[k] = v;
					persist(areaName, k, v);
				}
				listeners.forEach((l) => l(changes, areaName));
			},
			remove: async (keys) => {
				const list = Array.isArray(keys) ? keys : [keys];
				const changes = {};
				for (const k of list) {
					changes[k] = { oldValue: store[k], newValue: undefined };
					delete store[k];
					persist(areaName, k, undefined);
				}
				listeners.forEach((l) => l(changes, areaName));
			},
			clear: async () => {
				for (const k of Object.keys(store)) {
					delete store[k];
				}
			},
			getBytesInUse: async () => 0,
			onChanged: { addListener: (l) => listeners.push(l), removeListener: () => {} },
		};
	};

	const legacy = {
		"Settings.environments.11111111-1111-4111-8111-111111111111": {
			environmentName: "Contoso Dev",
			environmentType: "Commercial",
			modelDrivenAppUrl: "https://contoso-dev.crm.dynamics.com/",
			powerPagesUrl: "https://contoso-dev.powerappsportals.com/",
			environmentId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
		},
		"Settings.environments.22222222-2222-4222-8222-222222222222": {
			environmentName: "Contoso UAT",
			environmentType: "GCC",
			modelDrivenAppUrl: "https://contoso-uat.crm9.dynamics.com/",
			powerPagesUrl: "",
			environmentId: "ffffffff-1111-4222-8333-444444444444",
		},
		"Settings.extension": {
			Extension: { OpenLastVisitedPage: { Enabled: false } },
			Utilities: {
				OpenMakerUrl: { DefaultEnvironment: false },
				OpenControlEditor: { UseDefaultSolution: true },
				OpenAdminCenter: { DefaultEnvironment: false },
			},
			Security: { ApplyChanges: { RequireConfirmation: true } },
		},
		"Templates.model-driven-app.33333333-3333-4333-8333-333333333333": {
			templateName: "Contact defaults",
			fields: { firstname: "Test", lastname: "User", donotemail: true },
		},
	};

	const entityInfos = {
		systemuser: {
			logicalName: "systemuser",
			displayName: "User",
			entitySetName: "systemusers",
			primaryIdAttribute: "systemuserid",
			primaryNameAttribute: "fullname",
		},
		team: {
			logicalName: "team",
			displayName: "Team",
			entitySetName: "teams",
			primaryIdAttribute: "teamid",
			primaryNameAttribute: "name",
		},
		contact: {
			logicalName: "contact",
			displayName: "Contact",
			entitySetName: "contacts",
			primaryIdAttribute: "contactid",
			primaryNameAttribute: "fullname",
		},
		account: {
			logicalName: "account",
			displayName: "Account",
			entitySetName: "accounts",
			primaryIdAttribute: "accountid",
			primaryNameAttribute: "name",
		},
	};
	const sampleRecords = {
		systemuser: ["Jane Doe", "John Smith", "Priya Patel", "Marcus Chen", "Ana Souza"],
		team: ["Sales Team", "Service Team", "Marketing"],
		contact: ["Alex Johnson", "Sam Lee", "Taylor O'Brien", "Jordan Kim", "Casey Morgan", "Riley Diaz"],
		account: ["Contoso Ltd", "Fabrikam Inc", "Northwind Traders", "Adventure Works"],
	};
	const searchRecords = (entity, query, top) =>
		(sampleRecords[entity] ?? [])
			.map((name, index) => ({
				id: `${entity}-${index + 1}`,
				name,
				modifiedOn: new Date(Date.now() - index * 3600000).toISOString(),
			}))
			.filter((row) => !query || row.name.toLowerCase().includes(query.toLowerCase()))
			.slice(0, top);

	const roles = [
		{ id: "r1", name: "Basic User", businessUnitId: "bu1", parentRootRoleId: "r1" },
		{ id: "r2", name: "Sales Manager", businessUnitId: "bu1", parentRootRoleId: "r2" },
		{ id: "r3", name: "System Administrator", businessUnitId: "bu1", parentRootRoleId: "r3" },
		{ id: "r4", name: "System Customizer", businessUnitId: "bu1", parentRootRoleId: "r4" },
		{ id: "r5", name: "Basic User", businessUnitId: "bu2", parentRootRoleId: "r1" },
		{ id: "r6", name: "Basic User", businessUnitId: "bu3", parentRootRoleId: "r1" },
		{ id: "r7", name: "Sales Manager", businessUnitId: "bu2", parentRootRoleId: "r2" },
		{ id: "r8", name: "Field Technician", businessUnitId: "bu2", parentRootRoleId: null },
	];

	const PRIVILEGE_TABLES = ["Account", "Contact", "Incident", "Opportunity"];
	const ACCESS_TYPES = ["Create", "Read", "Write", "Delete", "Append", "AppendTo", "Assign", "Share"];
	const DEPTHS = ["None", "User", "BusinessUnit", "ParentChild", "Organization"];
	const rolePrivilegeFixtures = (roleIds) => {
		const out = [];
		roleIds.forEach((roleId, roleIndex) => {
			PRIVILEGE_TABLES.forEach((table, tableIndex) => {
				ACCESS_TYPES.forEach((accessType, accessIndex) => {
					const seed = roleIndex * 7 + tableIndex * 3 + accessIndex;
					const depth = roleId === "r3" ? "Organization" : DEPTHS[seed % DEPTHS.length];
					if (depth === "None" && roleId !== "r1") {
						return;
					}
					out.push({
						roleId,
						privilegeId: `p-${accessType}-${table}`,
						name: `prv${accessType}${table}`,
						accessType,
						tableSchemaName: table,
						depth,
					});
				});
			});
		});
		return out;
	};

	const guid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
	const remoteUnits = [
		{ businessunitid: guid(101), name: "Remote Root" },
		{ businessunitid: guid(102), name: "Remote Sales" },
	];
	const remoteRoles = [
		{ roleid: guid(201), name: "Basic User", _businessunitid_value: guid(101) },
		{ roleid: guid(202), name: "Remote Manager", _businessunitid_value: guid(101) },
		{ roleid: guid(203), name: "System Administrator", _businessunitid_value: guid(101) },
		{ roleid: guid(204), name: "Basic User", _businessunitid_value: guid(102) },
	];
	const remoteUsers = [
		{ systemuserid: guid(301), fullname: "Remote Jane" },
		{ systemuserid: guid(302), fullname: "Remote John" },
	];
	const jsonResponse = (body, status = 200) =>
		new Response(body === undefined ? null : JSON.stringify(body), {
			status,
			headers: { "Content-Type": "application/json" },
		});
	const realFetch = window.fetch.bind(window);
	window.fetch = async (input, init) => {
		const url = typeof input === "string" ? input : input.url;
		if (url.includes("login.microsoftonline.")) {
			console.log("[harness] token request", url);
			return jsonResponse({ access_token: "harness-token", expires_in: 3600 });
		}
		const marker = "/api/data/v9.2/";
		const index = url.indexOf(marker);
		if (index < 0) {
			return realFetch(input, init);
		}
		const path = decodeURIComponent(url.slice(index + marker.length));
		const method = init?.method ?? "GET";
		const variant = queryVariantOf(url);
		console.log("[harness] dataverse", method, path.slice(0, 80));
		await new Promise((r) => setTimeout(r, 150));
		const refusalResponse = (refusal) =>
			refusal ? jsonResponse({ error: { code: "0x80040203", message: refusal.message } }, refusal.status) : new Response(null, { status: 204 });
		if (path.startsWith("WhoAmI")) {
			return jsonResponse({ UserId: guid(999), BusinessUnitId: guid(101), OrganizationId: guid(1) });
		}
		if (path.startsWith("roles?") && path.includes("link-entity")) {
			return jsonResponse({ value: remoteRoles.filter((r) => [guid(201), guid(203)].includes(r.roleid)) });
		}
		if (path.startsWith("roles?")) {
			return jsonResponse({ value: remoteRoles });
		}
		if (path.startsWith("businessunits?")) {
			return jsonResponse({ value: remoteUnits });
		}
		if (path.startsWith("systemusers?") && path.includes("businessunitid")) {
			return jsonResponse({ value: [{ systemuserid: guid(301) }] });
		}
		if (path.startsWith("systemusers?")) {
			return jsonResponse({ value: remoteUsers });
		}
		if (path.startsWith("environmentvariabledefinitions?")) {
			return jsonResponse({ value: environmentVariables.map(toDefinitionRecord) });
		}
		if (method === "POST" && path.startsWith("environmentvariablevalues")) {
			return jsonResponse({ environmentvariablevalueid: guid(870) }, 201);
		}
		if (path.startsWith("pluginpackages?") && method === "POST") {
			const body = JSON.parse(init?.body ?? "{}");
			logPackageCreate(path, body);
			const created = createSeededPackage(body, solutionHeaderOf(init));
			return created.refusal ? refusalResponse(created.refusal) : jsonResponse({ pluginpackageid: created.package.id }, 201);
		}
		if (path.startsWith("pluginpackages?")) {
			return jsonResponse({ value: pluginPackages.map(toPackageRecord) });
		}
		if (path.startsWith("pluginpackages(")) {
			const pkg = pluginPackages.find((candidate) => path.includes(candidate.id));
			if (!pkg) {
				return jsonResponse({ error: { message: "Not found" } }, 404);
			}
			if (method === "PATCH") {
				return refusalResponse(uploadSeededBuild(pkg, String(JSON.parse(init?.body ?? "{}").content ?? "").length));
			}
			if (method === "DELETE") {
				logWrite("DELETE", path);
				return refusalResponse(deleteSeededParent("package", pkg.id));
			}
			return jsonResponse(toPackageRecord(pkg));
		}
		if (path.startsWith("plugintypes?")) {
			return jsonResponse({ value: pluginTypes.map(toPluginTypeRecord) });
		}
		if (path.startsWith("plugintypes(")) {
			const type = pluginTypes.find((candidate) => path.includes(candidate.id));
			if (type && method === "DELETE") {
				logWrite("DELETE", path);
				return refusalResponse(deleteSeededParent("pluginType", type.id));
			}
			return type ? jsonResponse(toPluginTypeRecord(type)) : jsonResponse({ error: { message: "Not found" } }, 404);
		}
		const layerRequest = path.match(/^msdyn_componentlayers\?.*msdyn_solutioncomponentname eq '(PluginPackage|PluginAssembly|SDKMessageProcessingStep)'/);
		if (layerRequest) {
			const component = registrationLayers(path.match(/msdyn_componentid eq '([^']+)'/)?.[1], layerRequest[1]);
			return jsonResponse({ value: component ? component.layers.map((layer) => toLayerRecord(component, layer)) : [] });
		}
		if (path.startsWith("sdkmessageprocessingsteps?")) {
			return jsonResponse({ value: stepRecords(!path.includes("ishidden/Value eq false")) });
		}
		if (path === "sdkmessageprocessingsteps" && method === "POST") {
			const body = JSON.parse(init?.body ?? "{}");
			logWrite("POST", path, body);
			const created = createSeededStep(body, solutionHeaderOf(init));
			return created.refusal ? refusalResponse(created.refusal) : jsonResponse(toStepRecord(created.step), 201);
		}
		if (path === "sdkmessageprocessingstepimages" && method === "POST") {
			logWrite("POST", path, JSON.parse(init?.body ?? "{}"));
			const created = createSeededImage(JSON.parse(init?.body ?? "{}"), solutionHeaderOf(init));
			return created.refusal ? refusalResponse(created.refusal) : jsonResponse(toImageRecord(created.step, created.image), 201);
		}
		if (path.startsWith("sdkmessageprocessingstepimages(") && method !== "GET") {
			const id = path.match(/^sdkmessageprocessingstepimages\(([0-9a-f-]{36})\)/)?.[1];
			if (method === "DELETE") {
				logWrite("DELETE", path);
				return refusalResponse(deleteSeededImage(id));
			}
			logWrite("PATCH", path, JSON.parse(init?.body ?? "{}"));
			return refusalResponse(patchSeededImage(id, JSON.parse(init?.body ?? "{}")));
		}
		if (path.startsWith("sdkmessageprocessingstepimages?")) {
			return jsonResponse({ value: imageRecords(path.match(/_sdkmessageprocessingstepid_value eq ([0-9a-f-]{36})/)?.[1]) });
		}
		if (path.startsWith("sdkmessageprocessingstepsecureconfigs") && method === "POST") {
			logWrite("POST", path, JSON.parse(init?.body ?? "{}"));
			const row = createSecureConfigurationRow(JSON.parse(init?.body ?? "{}").secureconfig ?? "");
			return jsonResponse({ sdkmessageprocessingstepsecureconfigid: row.id, secureconfig: row.value }, 201);
		}
		if (path.startsWith("sdkmessageprocessingstepsecureconfigs(") && method !== "GET") {
			const id = path.match(/^sdkmessageprocessingstepsecureconfigs\(([0-9a-f-]{36})\)/)?.[1];
			if (method === "DELETE") {
				logWrite("DELETE", path);
			}
			return refusalResponse(
				method === "DELETE" ? deleteSecureConfigurationRow(id) : writeSecureConfigurationRow(id, JSON.parse(init?.body ?? "{}").secureconfig ?? "")
			);
		}
		if (path.startsWith("sdkmessageprocessingstepsecureconfigs(")) {
			const secured = pluginSteps.find((candidate) => candidate.secureConfiguration && path.includes(candidate.secureConfiguration.id));
			if (!secured) {
				return jsonResponse({ error: { message: "Not found" } }, 404);
			}
			if (!secured.secureConfiguration.readable) {
				return jsonResponse(
					{ error: { code: "0x80040220", message: "Principal user is missing prvReadSdkMessageProcessingStepSecureConfig privilege." } },
					403
				);
			}
			return jsonResponse({
				sdkmessageprocessingstepsecureconfigid: secured.secureConfiguration.id,
				secureconfig: secured.secureConfiguration.value,
			});
		}
		if (path.startsWith("sdkmessageprocessingsteps(") && method === "PATCH") {
			console.log("[harness] PATCH", path, init?.body ?? "");
			return refusalResponse(patchSeededStep(path.match(/^sdkmessageprocessingsteps\(([0-9a-f-]{36})\)/)?.[1], JSON.parse(init?.body ?? "{}")));
		}
		if (path.startsWith("sdkmessageprocessingsteps(") && method === "DELETE") {
			logWrite("DELETE", path);
			return refusalResponse(deleteSeededStep(path.match(/^sdkmessageprocessingsteps\(([0-9a-f-]{36})\)/)?.[1]));
		}
		if (path.startsWith("sdkmessageprocessingsteps(")) {
			const step = pluginSteps.find((candidate) => path.includes(candidate.id));
			return step ? jsonResponse(toStepRecord(step)) : jsonResponse({ error: { message: "Not found" } }, 404);
		}
		if (path.startsWith("solutions?")) {
			return SOLUTIONS_REFUSAL ? refusalResponse(SOLUTIONS_REFUSAL) : jsonResponse({ value: solutionRecords(path) });
		}
		if (path.startsWith("solutioncomponents?")) {
			return jsonResponse({ value: solutionComponentRecords(path) });
		}
		if (path === "AddSolutionComponent" && method === "POST") {
			const body = JSON.parse(init?.body ?? "{}");
			logWrite("POST", path, body);
			const refusal = addSeededStepToSolution(body);
			return refusal ? refusalResponse(refusal) : jsonResponse({ id: guid(4790) });
		}
		if (path.startsWith("sdkmessages?")) {
			return jsonResponse(messageRecordsPage(path, url));
		}
		if (path.startsWith("customapis?")) {
			return jsonResponse({ value: customApiRecords() });
		}
		if (path.startsWith("sdkmessagefilters?")) {
			const filters = messageFilterRecords(path);
			return filters
				? jsonResponse({ value: filters })
				: jsonResponse({ error: { code: "0x0", message: "harness: read sdkmessagefilters for one Table or one message, never the whole table" } }, 400);
		}
		if (path.startsWith("pluginassemblies?")) {
			return jsonResponse({ value: pluginAssemblies.map(toAssemblyRecord) });
		}
		if (path.startsWith("pluginassemblies(")) {
			const assembly = pluginAssemblies.find((candidate) => path.includes(candidate.id));
			if (assembly && method === "PATCH") {
				return refusalResponse(uploadSeededBuild(assembly, String(JSON.parse(init?.body ?? "{}").content ?? "").length));
			}
			if (assembly && method === "DELETE") {
				logWrite("DELETE", path);
				return refusalResponse(deleteSeededParent("assembly", assembly.id));
			}
			return assembly ? jsonResponse(toAssemblyRecord(assembly)) : jsonResponse({ error: { message: "Not found" } }, 404);
		}
		const queryMetadata = queryMetadataResponse(path, variant);
		if (queryMetadata) {
			return queryMetadata;
		}
		if (path === "$batch" && method === "POST") {
			return batchQueryResponse(init?.body, variant);
		}
		if (path.startsWith("savedqueries?") && path.includes("statecode eq 0")) {
			return jsonResponse({ value: savedQueryRecords(viewTableOf(path)) });
		}
		if (path.startsWith("userqueries?")) {
			return jsonResponse({ error: { code: "0x80040220", message: "Principal user is missing prvReadUserQuery privilege on entity 'userquery'." } }, 403);
		}
		const queryRun = path.match(/^(\w+)\?fetchXml=([\s\S]*)$/);
		if (queryRun && init?.headers?.Prefer === 'odata.include-annotations="*"') {
			const { status, body } = queryRunBody(queryRun[1], queryRun[2], variant);
			return jsonResponse(body, status);
		}
		if (path.startsWith("EntityDefinitions?")) {
			return jsonResponse({ value: transportEntities.map(toEntityDefinition) });
		}
		if (path.startsWith("EntityDefinitions(") && path.includes("LookupAttributeMetadata")) {
			return jsonResponse({
				value: transportAttributes
					.filter((a) => a.targets.length)
					.map((a) => ({ LogicalName: a.logicalName, Targets: a.targets.map((t) => t.logicalName) })),
			});
		}
		if (path.startsWith("EntityDefinitions(") && path.includes("ManyToOneRelationships")) {
			return jsonResponse({
				value: transportAttributes.flatMap((a) =>
					a.targets.map((t) => ({
						ReferencingAttribute: a.logicalName,
						ReferencedEntity: t.logicalName,
						ReferencingEntityNavigationPropertyName: t.navigationProperty,
					}))
				),
			});
		}
		if (path.startsWith("EntityDefinitions(")) {
			const logicalName = path.match(/LogicalName='([^']+)'/)?.[1];
			const entity = transportEntities.find((candidate) => candidate.logicalName === logicalName) ?? transportEntities[0];
			return jsonResponse({ ...toEntityDefinition(entity), Attributes: transportAttributes.map(toAttributeDefinition) });
		}
		if (path.startsWith("savedqueries?")) {
			return jsonResponse({
				value: transportViews.map((v) => ({
					savedqueryid: v.id,
					name: v.name,
					fetchxml: v.fetchXml,
					querytype: v.queryType,
					isdefault: v.isDefault,
				})),
			});
		}
		if (path.startsWith("accounts?fetchXml") && path.includes('operator="in"')) {
			const ids = [...path.matchAll(/<value>([^<]+)<\/value>/g)].map((match) => match[1]);
			return jsonResponse({ value: ids.filter((_, index) => index % 2 === 0).map((id) => ({ accountid: id })) });
		}
		if (path.startsWith("accounts?fetchXml")) {
			return jsonResponse({
				value: [...transportRows.slice(0, 60).map((row) => ({ accountid: row.accountid })), { accountid: guid(7999) }],
			});
		}
		if (path.startsWith("accounts?$skiptoken")) {
			return jsonResponse({ value: transportRows.slice(100) });
		}
		if (method === "POST" || method === "DELETE" || method === "PATCH") {
			return new Response(null, { status: 204 });
		}
		return jsonResponse({ error: { message: `harness: no fake response for ${method} ${path}` } }, 404);
	};

	const environmentVariables = [
		{
			id: guid(801),
			schemaName: "contoso_ApiBaseUrl",
			displayName: "API Base URL",
			description: "Base address of the integration API",
			type: 100000000,
			defaultValue: "https://api.contoso.com",
			currentValue: "https://api-dev.contoso.com",
			valueId: guid(851),
			isManaged: true,
			hint: null,
			valueSchema: null,
		},
		{
			id: guid(802),
			schemaName: "contoso_RetryCount",
			displayName: "Retry Count",
			description: null,
			type: 100000001,
			defaultValue: "3",
			currentValue: null,
			valueId: null,
			isManaged: false,
			hint: "Between 1 and 10",
			valueSchema: null,
		},
		{
			id: guid(803),
			schemaName: "contoso_NewPricing",
			displayName: "New Pricing Engine",
			description: "Turns on the new pricing engine",
			type: 100000002,
			defaultValue: "no",
			currentValue: "yes",
			valueId: guid(853),
			isManaged: false,
			hint: null,
			valueSchema: null,
		},
		{
			id: guid(804),
			schemaName: "contoso_RegionMapping",
			displayName: "Region Mapping",
			description: null,
			type: 100000003,
			defaultValue: null,
			currentValue: '{"na":"US","eu":"DE"}',
			valueId: guid(854),
			isManaged: false,
			hint: null,
			valueSchema: null,
		},
		{
			id: guid(805),
			schemaName: "contoso_SharePointSite",
			displayName: "SharePoint Site",
			description: null,
			type: 100000004,
			defaultValue: null,
			currentValue: '{"siteUrl":"https://contoso.sharepoint.com/sites/sales"}',
			valueId: guid(855),
			isManaged: true,
			hint: null,
			valueSchema: null,
		},
		{
			id: guid(806),
			schemaName: "contoso_ApiKey",
			displayName: "API Key",
			description: "Stored in Azure Key Vault",
			type: 100000005,
			defaultValue: null,
			currentValue: "/subscriptions/1/resourceGroups/rg/providers/Microsoft.KeyVault/vaults/kv/secrets/api-key",
			valueId: guid(856),
			isManaged: false,
			hint: null,
			valueSchema: null,
		},
	];
	const toDefinitionRecord = (variable) => ({
		environmentvariabledefinitionid: variable.id,
		schemaname: variable.schemaName,
		displayname: variable.displayName,
		description: variable.description,
		type: variable.type,
		defaultvalue: variable.defaultValue,
		ismanaged: variable.isManaged,
		hint: variable.hint,
		valueschema: variable.valueSchema,
		environmentvariabledefinition_environmentvariablevalue: variable.valueId
			? [{ environmentvariablevalueid: variable.valueId, value: variable.currentValue }]
			: [],
	});

	const pluginAssemblies = [
		{ id: guid(4100), name: "Contoso.Plugins", version: "1.0.0.0", packageId: guid(4300), isManaged: false, modifiedOn: "2026-09-08T14:12:00Z" },
		{ id: guid(4102), name: "Fabrikam.Integration", version: "1.2.0.0", packageId: guid(4301), isManaged: true, modifiedOn: "2026-07-30T08:45:00Z" },
		{ id: guid(4101), name: "Contoso.Workflows", version: "2.3.0.0", packageId: null, isManaged: false, modifiedOn: "2026-09-09T16:20:00Z" },
	];
	const pluginTypes = [
		{ id: guid(4200), name: "Contoso.Plugins.AccountPreCreate", assemblyId: guid(4100), isWorkflowActivity: false },
		{ id: guid(4201), name: "Contoso.Plugins.ContactPostUpdate", assemblyId: guid(4100), isWorkflowActivity: false },
		{ id: guid(4204), name: "Contoso.Plugins.ValidateCreditLimit", assemblyId: guid(4100), isWorkflowActivity: false },
		{ id: guid(4205), name: "Contoso.Plugins.SyncToErp", assemblyId: guid(4100), isWorkflowActivity: false },
		{ id: guid(4206), name: "Contoso.Plugins.AuditWriter", assemblyId: guid(4100), isWorkflowActivity: false },
		{ id: guid(4207), name: "Contoso.Plugins.CalculateOrderTotals", assemblyId: guid(4100), isWorkflowActivity: false },
		{ id: guid(4203), name: "Fabrikam.Integration.SyncOrders", assemblyId: guid(4102), isWorkflowActivity: false },
		{ id: guid(4208), name: "Contoso.Workflows.OpportunityRollup", assemblyId: guid(4101), isWorkflowActivity: false },
		{ id: guid(4202), name: "Contoso.Workflows.SendNotification", assemblyId: guid(4101), isWorkflowActivity: true },
	];
	const ACTIVE_LAYER = { solutionName: "Active", publisherName: "Contoso", isManaged: false, version: null, changedOn: "2026-09-08T14:12:00Z" };
	const FABRIKAM_LAYER = {
		solutionName: "FabrikamIntegration",
		publisherName: "Fabrikam",
		isManaged: true,
		version: "2.0.1.0",
		changedOn: "2026-07-30T08:45:00Z",
	};
	const layersOf = (isManaged, hasActiveLayer) =>
		[...(hasActiveLayer ? [ACTIVE_LAYER] : []), ...(isManaged ? [FABRIKAM_LAYER] : [])].map((layer, index) => ({ order: index + 1, ...layer }));
	const pluginPackages = [
		{
			id: guid(4300),
			name: "Contoso.Plugins",
			uniqueName: "contoso_Contoso.Plugins",
			version: "1.4.0",
			modifiedOn: "2026-09-08T14:12:00Z",
			modifiedBy: "Jane Doe",
			isManaged: false,
			layers: layersOf(false, true),
		},
		{
			id: guid(4301),
			name: "Fabrikam.Integration",
			uniqueName: "fabrikam_Fabrikam.Integration",
			version: "2.0.1",
			modifiedOn: "2026-07-30T08:45:00Z",
			modifiedBy: "Fabrikam Deploy",
			isManaged: true,
			layers: layersOf(true, true),
		},
	];
	const pluginTypeById = (id) => pluginTypes.find((candidate) => candidate.id === id);
	const pluginAssemblyById = (id) => pluginAssemblies.find((candidate) => candidate.id === id);
	const seedImage = (index, type, columns) => ({
		id: guid(4400 + index),
		type,
		name: type,
		entityAlias: type,
		columns,
		messagePropertyName: "Target",
	});
	const seedStep = (index, pluginTypeId, message, table, stage, overrides = {}) => {
		const type = pluginTypeById(pluginTypeId);
		const isManaged = pluginAssemblyById(type.assemblyId).isManaged;
		return {
			id: guid(4000 + index),
			name: `${type.name}: ${message} of ${table}`,
			pluginTypeId,
			message,
			table,
			stage,
			mode: 0,
			executionOrder: 1,
			enabled: true,
			isManaged,
			filteringColumns: [],
			description: null,
			runAsUser: null,
			asyncAutoDelete: false,
			unsecureConfiguration: null,
			secureConfiguration: null,
			hasActiveLayer: !isManaged,
			solutions: [],
			images: [],
			...overrides,
		};
	};
	const ERP_CONFIGURATION = '{"endpoint":"erp-dev"}';
	const pluginSteps = [
		seedStep(0, guid(4200), "Create", "account", 10, { solutions: ["ContosoCore"] }),
		seedStep(1, guid(4201), "Update", "contact", 40, { filteringColumns: ["emailaddress1", "telephone1"], solutions: ["ContosoCore"] }),
		seedStep(2, guid(4204), "Update", "account", 20, {
			solutions: ["ContosoCore", "ContosoPlugins"],
			filteringColumns: ["creditlimit", "creditonhold"],
			description: "Stops an update that takes the account over its credit limit.",
			images: [seedImage(0, "PreImage", ["creditlimit", "creditonhold", "name"])],
		}),
		seedStep(3, guid(4204), "Create", "account", 20),
		seedStep(4, guid(4205), "Create", "account", 40, {
			solutions: ["ContosoPlugins"],
			mode: 1,
			asyncAutoDelete: true,
			unsecureConfiguration: ERP_CONFIGURATION,
			secureConfiguration: { id: guid(4601), value: '{"erpKey":"only an administrator reads this"}', readable: false },
		}),
		seedStep(5, guid(4205), "Update", "account", 40, {
			solutions: ["ContosoPlugins"],
			mode: 1,
			asyncAutoDelete: true,
			filteringColumns: ["name", "creditlimit", "primarycontactid"],
			unsecureConfiguration: ERP_CONFIGURATION,
			secureConfiguration: { id: guid(4600), value: '{"erpKey":"harness-only"}', readable: true },
			images: [seedImage(1, "PreImage", ["name", "creditlimit"]), seedImage(2, "PostImage", [])],
		}),
		seedStep(6, guid(4206), "Update", "account", 40, { executionOrder: 2, enabled: false }),
		seedStep(7, guid(4206), "Update", "account", 40, { mode: 1, executionOrder: 2, filteringColumns: ["name", "ownerid"] }),
		seedStep(8, guid(4207), "Update", "salesorder", 20, {
			solutions: ["ContosoPlugins"],
			name: "Recalculate order totals when the discount changes",
			filteringColumns: ["discountpercentage"],
		}),
		seedStep(9, guid(4208), "Win", "opportunity", 40, { runAsUser: { id: guid(4500), name: "Integration Service" } }),
		seedStep(10, guid(4208), "Update", "opportunity", 40, { mode: 1, enabled: false, filteringColumns: ["estimatedvalue"] }),
		seedStep(11, guid(4203), "Create", "salesorder", 40, { mode: 1 }),
		seedStep(12, guid(4203), "Update", "salesorder", 40, { mode: 1, filteringColumns: ["totalamount", "statecode"], hasActiveLayer: true }),
		seedStep(13, guid(4203), "Delete", "salesorder", 10),
	];
	const toLegacyStep = (step) => {
		const type = pluginTypeById(step.pluginTypeId);
		const assembly = pluginAssemblyById(type.assemblyId);
		return {
			id: step.id,
			name: step.name,
			stage: step.stage,
			mode: step.mode,
			rank: step.executionOrder,
			enabled: step.enabled,
			isManaged: step.isManaged,
			filteringAttributes: step.filteringColumns.length > 0 ? step.filteringColumns.join(",") : null,
			description: step.description,
			asyncAutoDelete: step.asyncAutoDelete,
			messageName: step.message,
			primaryEntity: step.table,
			pluginTypeId: type.id,
			pluginTypeName: type.name,
			pluginTypeFriendlyName: null,
			assemblyId: assembly.id,
			assemblyName: assembly.name,
			assemblyVersion: assembly.version,
		};
	};
	const toRegistrationStep = (step) => ({
		id: step.id,
		name: step.name,
		pluginTypeId: step.pluginTypeId,
		pluginTypeName: pluginTypeById(step.pluginTypeId).name,
		message: step.message,
		table: step.table,
		stage: step.stage,
		mode: step.mode,
		executionOrder: step.executionOrder,
		enabled: step.enabled,
		isManaged: step.isManaged,
		filteringColumns: [...step.filteringColumns],
		description: step.description,
		runAsUser: step.runAsUser ? { ...step.runAsUser } : null,
		asyncAutoDelete: step.asyncAutoDelete,
		unsecureConfiguration: step.unsecureConfiguration,
		hasSecureConfiguration: step.secureConfiguration !== null,
		images: step.images.map((image) => ({ ...image, columns: [...image.columns] })),
	});
	const toSecureConfiguration = (step) => {
		if (!step.secureConfiguration) {
			return { state: "none" };
		}
		const { id, value, readable } = step.secureConfiguration;
		return readable ? { state: "readable", id, value } : { state: "unreadable", id };
	};
	if (new URLSearchParams(location.search).get("registration") === "empty") {
		for (const list of [pluginPackages, pluginAssemblies, pluginTypes, pluginSteps]) {
			list.length = 0;
		}
	}
	const seededStepsIn = (parameter) =>
		new Set(
			(new URLSearchParams(location.search).get(parameter) ?? "")
				.split(",")
				.map((value) => value.trim())
				.filter((value) => /^\d{1,4}$/.test(value))
				.map((value) => guid(Number(value)))
		);
	const refusedSteps = seededStepsIn("registrationFailStep");
	const refusedSaves = seededStepsIn("registrationFailSave");
	const refusedSecureConfigurations = seededStepsIn("registrationFailSecureConfiguration");
	const refusedDeletes = seededStepsIn("registrationFailDelete");
	const refusedUpdates = seededStepsIn("registrationFailUpdate");
	const STEP_CREATE_FAILURE = new URLSearchParams(location.search).get("registrationFailCreate");
	const STEP_CREATE_REFUSAL = ["1", "cleanup"].includes(STEP_CREATE_FAILURE)
		? { status: 400, message: "This user cannot register a step on this message. (harness)" }
		: null;
	const STEP_STATE_BODIES = { enabled: { statecode: 0, statuscode: 1 }, disabled: { statecode: 1, statuscode: 2 } };
	const setSeededStepState = (id, enabled) => {
		const step = pluginSteps.find((candidate) => candidate.id === id);
		if (!step) {
			return { status: 404, message: `sdkmessageprocessingstep With Id = ${id} Does Not Exist` };
		}
		if (refusedSteps.has(id)) {
			return { status: 400, message: `The step ${step.name} is required by the system. It cannot be enabled or disabled. (harness)` };
		}
		step.enabled = enabled;
		return null;
	};
	const SECURE_CONFIGURATION_BIND = "sdkmessageprocessingstepsecureconfigid@odata.bind";
	const STEP_USER_NAMES = { [guid(301)]: "Remote Jane", [guid(302)]: "Remote John", [guid(4500)]: "Integration Service", u1: "Jane Doe" };
	const unlinkedSecureConfigurations = [];
	let createdSecureConfigurations = 0;
	const boundId = (reference) => String(reference).match(/\(([^)]+)\)/)?.[1] ?? null;
	const stepNotFound = (id) => ({ status: 404, message: `sdkmessageprocessingstep With Id = ${id} Does Not Exist` });
	const seededStep = (id) => pluginSteps.find((candidate) => candidate.id === id);
	const stepPatchBody = (changes) => {
		const body = {};
		const bind = (entitySet, id) => (id === null ? null : `/${entitySet}(${id})`);
		if (changes.name !== undefined) {
			body.name = changes.name;
		}
		if (changes.pluginTypeId !== undefined) {
			body["eventhandler_plugintype@odata.bind"] = bind("plugintypes", changes.pluginTypeId);
			body["plugintypeid@odata.bind"] = bind("plugintypes", changes.pluginTypeId);
		}
		if (changes.messageId !== undefined) {
			body["sdkmessageid@odata.bind"] = bind("sdkmessages", changes.messageId);
		}
		if (changes.filterId !== undefined) {
			body["sdkmessagefilterid@odata.bind"] = bind("sdkmessagefilters", changes.filterId);
		}
		if (changes.stage !== undefined) {
			body.stage = changes.stage;
		}
		if (changes.mode !== undefined) {
			body.mode = changes.mode;
		}
		if (changes.executionOrder !== undefined) {
			body.rank = changes.executionOrder;
		}
		if (changes.filteringColumns !== undefined) {
			body.filteringattributes = changes.filteringColumns.length > 0 ? changes.filteringColumns.join(",") : null;
		}
		if (changes.description !== undefined) {
			body.description = changes.description;
		}
		if (changes.runAsUserId !== undefined) {
			body["impersonatinguserid@odata.bind"] = bind("systemusers", changes.runAsUserId);
		}
		if (changes.asyncAutoDelete !== undefined) {
			body.asyncautodelete = changes.asyncAutoDelete;
		}
		if (changes.unsecureConfiguration !== undefined) {
			body.configuration = changes.unsecureConfiguration;
		}
		return body;
	};
	const linkSecureConfiguration = (step, reference) => {
		if (refusedSecureConfigurations.has(step.id)) {
			return { status: 403, message: "Principal user is missing prvWriteSdkMessageProcessingStepSecureConfig privilege. (harness)" };
		}
		if (step.secureConfiguration) {
			unlinkedSecureConfigurations.push(step.secureConfiguration);
			step.secureConfiguration = null;
		}
		if (reference !== null) {
			const index = unlinkedSecureConfigurations.findIndex((candidate) => candidate.id === boundId(reference));
			if (index < 0) {
				return { status: 404, message: `sdkmessageprocessingstepsecureconfig With Id = ${boundId(reference)} Does Not Exist` };
			}
			step.secureConfiguration = unlinkedSecureConfigurations.splice(index, 1)[0];
		}
		return null;
	};
	const patchSeededStep = (id, body) => {
		if ("statecode" in body) {
			return setSeededStepState(id, body.statecode === 0);
		}
		const step = seededStep(id);
		if (!step) {
			return stepNotFound(id);
		}
		if (SECURE_CONFIGURATION_BIND in body) {
			return linkSecureConfiguration(step, body[SECURE_CONFIGURATION_BIND]);
		}
		if (refusedSaves.has(id)) {
			return { status: 400, message: `The step ${step.name} cannot be changed by this user. (harness)` };
		}
		applyStepBody(step, body);
		if (step.isManaged) {
			step.hasActiveLayer = true;
		}
		return null;
	};
	const applyStepBody = (step, body) => {
		const has = (column) => column in body;
		if (has("name")) {
			step.name = body.name;
		}
		if (has("eventhandler_plugintype@odata.bind")) {
			step.pluginTypeId = boundId(body["eventhandler_plugintype@odata.bind"]);
		}
		if (has("sdkmessageid@odata.bind")) {
			step.message = stepMessages.find((message) => message.id === boundId(body["sdkmessageid@odata.bind"]))?.name ?? step.message;
		}
		if (has("sdkmessagefilterid@odata.bind")) {
			const filterId = body["sdkmessagefilterid@odata.bind"] === null ? null : boundId(body["sdkmessagefilterid@odata.bind"]);
			const filter = stepMessages.flatMap((message) => message.filters).find((candidate) => candidate.id === filterId);
			step.table = filter && filter.table !== NO_TABLE_CODE ? filter.table : null;
		}
		if (has("stage")) {
			step.stage = body.stage;
		}
		if (has("mode")) {
			step.mode = body.mode;
		}
		if (has("rank")) {
			step.executionOrder = body.rank;
		}
		if (has("filteringattributes")) {
			step.filteringColumns = body.filteringattributes ? String(body.filteringattributes).split(",") : [];
		}
		if (has("description")) {
			step.description = body.description;
		}
		if (has("impersonatinguserid@odata.bind")) {
			const userId = body["impersonatinguserid@odata.bind"] === null ? null : boundId(body["impersonatinguserid@odata.bind"]);
			step.runAsUser = userId === null ? null : { id: userId, name: STEP_USER_NAMES[userId] ?? "Contoso User" };
		}
		if (has("asyncautodelete")) {
			step.asyncAutoDelete = body.asyncautodelete;
		}
		if (has("configuration")) {
			step.unsecureConfiguration = body.configuration;
		}
	};
	const deleteSeededStep = (id) => {
		const step = seededStep(id);
		if (!step) {
			return stepNotFound(id);
		}
		if (refusedDeletes.has(id)) {
			return { status: 400, message: `The step ${step.name} is required by another component. It cannot be deleted. (harness)` };
		}
		if (step.secureConfiguration) {
			unlinkedSecureConfigurations.push(step.secureConfiguration);
		}
		pluginSteps.splice(pluginSteps.indexOf(step), 1);
		return null;
	};
	const PARENT_ENTITIES = { package: "pluginpackage", assembly: "pluginassembly", pluginType: "plugintype" };
	const seededParents = { package: pluginPackages, assembly: pluginAssemblies, pluginType: pluginTypes };
	const removeWhere = (list, matches) => {
		for (let index = list.length - 1; index >= 0; index -= 1) {
			if (matches(list[index])) {
				list.splice(index, 1);
			}
		}
	};
	const deleteSeededParent = (kind, id) => {
		const parent = seededParents[kind].find((candidate) => candidate.id === id);
		if (!parent) {
			return { status: 404, message: `${PARENT_ENTITIES[kind]} With Id = ${id} Does Not Exist` };
		}
		if (refusedDeletes.has(id)) {
			return { status: 400, message: `${parent.name} is required by another component. It cannot be deleted. (harness)` };
		}
		const owner = kind === "assembly" ? parent : kind === "pluginType" ? pluginAssemblyById(parent.assemblyId) : null;
		if (owner && owner.packageId !== null) {
			return { status: 400, message: `${parent.name} is part of a package. It cannot be deleted by itself. (harness)` };
		}
		removeWhere(seededParents[kind], (candidate) => candidate === parent);
		if (kind === "package") {
			removeWhere(pluginAssemblies, (assembly) => assembly.packageId === id);
		}
		removeWhere(pluginTypes, (type) => !pluginAssemblyById(type.assemblyId));
		removeWhere(pluginSteps, (step) => !pluginTypeById(step.pluginTypeId));
		return null;
	};
	const createSecureConfigurationRow = (value) => {
		createdSecureConfigurations += 1;
		const row = { id: guid(4610 + createdSecureConfigurations), value, readable: true };
		unlinkedSecureConfigurations.push(row);
		return row;
	};
	const writeSecureConfigurationRow = (id, value) => {
		const step = pluginSteps.find((candidate) => candidate.secureConfiguration?.id === id);
		const row = step ? step.secureConfiguration : unlinkedSecureConfigurations.find((candidate) => candidate.id === id);
		if (!row) {
			return { status: 404, message: `sdkmessageprocessingstepsecureconfig With Id = ${id} Does Not Exist` };
		}
		if (step && refusedSecureConfigurations.has(step.id)) {
			return { status: 403, message: "Principal user is missing prvWriteSdkMessageProcessingStepSecureConfig privilege. (harness)" };
		}
		row.value = value;
		return null;
	};
	const deleteSecureConfigurationRow = (id) => {
		if (pluginSteps.some((candidate) => candidate.secureConfiguration?.id === id)) {
			return { status: 400, message: "The secure configuration is referenced by a step. It cannot be deleted. (harness)" };
		}
		const index = unlinkedSecureConfigurations.findIndex((candidate) => candidate.id === id);
		if (index < 0) {
			return { status: 404, message: `sdkmessageprocessingstepsecureconfig With Id = ${id} Does Not Exist` };
		}
		if (STEP_CREATE_FAILURE === "cleanup") {
			return { status: 403, message: "Principal user is missing prvDeleteSdkMessageProcessingStepSecureConfig privilege. (harness)" };
		}
		unlinkedSecureConfigurations.splice(index, 1);
		return null;
	};
	const orThrow = (refusal) => {
		if (refusal) {
			throw new Error(refusal.message);
		}
	};
	const logWrite = (method, path, body) => console.log("[harness]", method, path, ...(body === undefined ? [] : [JSON.stringify(body)]));
	const composeRegistration = () => ({
		packages: pluginPackages.map((pkg) => ({
			id: pkg.id,
			name: pkg.name,
			uniqueName: pkg.uniqueName,
			version: pkg.version,
			isManaged: pkg.isManaged,
			modifiedOn: pkg.modifiedOn,
			modifiedBy: pkg.modifiedBy,
		})),
		assemblies: pluginAssemblies.map((assembly) => ({
			id: assembly.id,
			packageId: assembly.packageId,
			name: assembly.name,
			version: assembly.version,
			isManaged: assembly.isManaged,
			modifiedOn: assembly.modifiedOn,
		})),
		pluginTypes: pluginTypes.map((type) => ({
			id: type.id,
			assemblyId: type.assemblyId,
			typeName: type.name,
			isWorkflowActivity: type.isWorkflowActivity,
			isManaged: pluginAssemblyById(type.assemblyId).isManaged,
		})),
		steps: pluginSteps.map(toRegistrationStep),
	});
	const registrationComponent = (id) => {
		const pkg = pluginPackages.find((candidate) => candidate.id === id);
		if (pkg) {
			return { componentName: "PluginPackage", name: pkg.name, layers: pkg.layers };
		}
		const assembly = pluginAssemblyById(id);
		if (assembly) {
			return { componentName: "PluginAssembly", name: assembly.name, layers: layersOf(assembly.isManaged, !assembly.isManaged) };
		}
		const step = pluginSteps.find((candidate) => candidate.id === id);
		return step ? { componentName: "SDKMessageProcessingStep", name: step.name, layers: layersOf(step.isManaged, step.hasActiveLayer) } : null;
	};
	const registrationLayers = (id, componentName) => {
		const component = registrationComponent(id);
		return component && component.componentName === componentName ? component : null;
	};
	const composePackages = () =>
		pluginPackages.map((pkg) => ({
			id: pkg.id,
			name: pkg.name,
			uniqueName: pkg.uniqueName,
			version: pkg.version,
			modifiedOn: pkg.modifiedOn,
			modifiedBy: pkg.modifiedBy,
			isManaged: pkg.isManaged,
			assemblies: pluginAssemblies
				.filter((assembly) => assembly.packageId === pkg.id)
				.map((assembly) => ({
					id: assembly.id,
					name: assembly.name,
					version: assembly.version,
					types: pluginTypes
						.filter((type) => type.assemblyId === assembly.id)
						.map((type) => ({
							id: type.id,
							typeName: type.name,
							friendlyName: null,
							stepCount: pluginSteps.filter((step) => step.pluginTypeId === type.id).length,
						})),
				})),
		}));
	const recordUpload = (pkg, length) => {
		const isPackage = pluginPackages.includes(pkg);
		console.log(isPackage ? "[harness] package upload" : "[harness] assembly upload", pkg.name, length);
		pkg.modifiedOn = new Date().toISOString();
		if (isPackage) {
			pkg.modifiedBy = "Harness User";
		}
	};
	const uploadSeededBuild = (target, length) => {
		if (refusedUpdates.has(target.id)) {
			return { status: 400, message: `The build of ${target.name} drops a Plug-in Type that a step uses. Delete the step first. (harness)` };
		}
		recordUpload(target, length);
		return null;
	};
	const updateSeededBuild = (kind, args) => {
		const target = seededParents[kind].find((candidate) => candidate.id === args.id);
		orThrow(
			target ? uploadSeededBuild(target, args.content.length) : { status: 404, message: `${PARENT_ENTITIES[kind]} With Id = ${args.id} Does Not Exist` }
		);
	};
	const unregisterSeededParent = (kind, entitySet, id) => {
		logWrite("DELETE", `${entitySet}(${id})`);
		orThrow(deleteSeededParent(kind, id));
	};
	const toPackageRecord = (pkg) => ({
		pluginpackageid: pkg.id,
		name: pkg.name,
		uniquename: pkg.uniqueName,
		version: pkg.version,
		modifiedon: pkg.modifiedOn,
		ismanaged: pkg.isManaged,
		_modifiedby_value: guid(301),
		"_modifiedby_value@OData.Community.Display.V1.FormattedValue": pkg.modifiedBy,
	});
	const toPluginTypeRecord = (type) => ({
		plugintypeid: type.id,
		typename: type.name,
		friendlyname: type.name.includes("Contact") ? "{9931d7aa-6062-4c4c-bfc8-ecd0302e164c}" : null,
		isworkflowactivity: type.isWorkflowActivity,
		ismanaged: pluginAssemblyById(type.assemblyId).isManaged,
		_pluginassemblyid_value: type.assemblyId,
	});
	const toLayerRecord = (component, layer) => ({
		msdyn_name: component.name,
		msdyn_solutionname: layer.solutionName,
		msdyn_publishername: layer.publisherName,
		msdyn_order: layer.order,
		msdyn_ismanaged: layer.isManaged,
		msdyn_solutionversion: layer.version,
		msdyn_changedon: layer.changedOn,
	});
	const toAssemblyRecord = (assembly) => ({
		pluginassemblyid: assembly.id,
		name: assembly.name,
		version: assembly.version,
		ismanaged: assembly.isManaged,
		modifiedon: assembly.modifiedOn,
		_packageid_value: assembly.packageId ?? null,
	});
	const toStepRecord = (step) => {
		const type = pluginTypeById(step.pluginTypeId);
		return {
			sdkmessageprocessingstepid: step.id,
			name: step.name,
			stage: step.stage,
			mode: step.mode,
			rank: step.executionOrder,
			statecode: step.enabled ? 0 : 1,
			statuscode: step.enabled ? 1 : 2,
			ismanaged: step.isManaged,
			filteringattributes: step.filteringColumns.length > 0 ? step.filteringColumns.join(",") : null,
			description: step.description,
			asyncautodelete: step.asyncAutoDelete,
			configuration: step.unsecureConfiguration,
			_eventhandler_value: type.id,
			_plugintypeid_value: type.id,
			_impersonatinguserid_value: step.runAsUser ? step.runAsUser.id : null,
			...(step.runAsUser ? { "_impersonatinguserid_value@OData.Community.Display.V1.FormattedValue": step.runAsUser.name } : {}),
			_sdkmessageprocessingstepsecureconfigid_value: step.secureConfiguration ? step.secureConfiguration.id : null,
			plugintypeid: {
				plugintypeid: type.id,
				typename: type.name,
				friendlyname: type.name.includes("Contact") ? "{9931d7aa-6062-4c4c-bfc8-ecd0302e164c}" : null,
				name: type.name,
				_pluginassemblyid_value: type.assemblyId,
			},
			sdkmessageid: { name: step.message },
			sdkmessagefilterid: step.table ? { primaryobjecttypecode: step.table } : null,
		};
	};
	const stepRecords = (includeHidden) => {
		const records = pluginSteps.map(toStepRecord);
		return includeHidden && pluginSteps.length > 0
			? [...records, { ...toStepRecord(pluginSteps[0]), sdkmessageprocessingstepid: guid(4099), name: "A step the platform hides" }]
			: records;
	};
	const IMAGE_TYPE_CODES = { PreImage: 0, PostImage: 1, Both: 2 };
	const IMAGE_TYPES = ["PreImage", "PostImage", "Both"];
	const IMAGE_STEP_BIND = "sdkmessageprocessingstepid@odata.bind";
	const toImageRecord = (step, image) => ({
		sdkmessageprocessingstepimageid: image.id,
		imagetype: IMAGE_TYPE_CODES[image.type],
		name: image.name,
		entityalias: image.entityAlias,
		attributes: image.columns.length > 0 ? image.columns.join(",") : null,
		messagepropertyname: image.messagePropertyName,
		_sdkmessageprocessingstepid_value: step.id,
	});
	const imageRecords = (stepId) =>
		pluginSteps.filter((step) => !stepId || step.id === stepId).flatMap((step) => step.images.map((image) => toImageRecord(step, image)));
	const refusedImages = seededStepsIn("registrationFailImage");
	const SOLUTION_HEADER = "MSCRM.SolutionUniqueName";
	const DEFAULT_SOLUTION_NAME = "Default";
	const STEP_COMPONENT_TYPE = 92;
	const seedSolution = (index, uniqueName, friendlyName, prefix, overrides = {}) => ({
		id: guid(4700 + index),
		uniqueName,
		friendlyName,
		prefix,
		isManaged: false,
		isVisible: true,
		...overrides,
	});
	const registrationSolutions = [
		seedSolution(0, DEFAULT_SOLUTION_NAME, "Default Solution", "new"),
		seedSolution(1, "Active", "Active Solution", "new", { isVisible: false }),
		seedSolution(2, "ContosoPlugins", "Contoso Plug-ins", "contoso"),
		seedSolution(3, "ContosoCore", "Contoso Core", "contoso"),
		seedSolution(4, "IntegrationSandbox", "Integration Sandbox", "sbx"),
		seedSolution(5, "ContosoFieldService", "Contoso Field Service", "cfs"),
		seedSolution(6, "FabrikamIntegration", "Fabrikam Integration", "fabrikam", { isManaged: true }),
	];
	const SOLUTIONS_REFUSAL =
		new URLSearchParams(location.search).get("registrationFailSolutions") === "1"
			? { status: 403, message: "Principal user is missing prvReadSolution privilege. (harness)" }
			: null;
	const sameSolutionName = (left, right) => String(left).trim().toLowerCase() === String(right).trim().toLowerCase();
	const isDefaultSolutionName = (uniqueName) => sameSolutionName(uniqueName, DEFAULT_SOLUTION_NAME);
	const seededSolution = (uniqueName) => registrationSolutions.find((candidate) => sameSolutionName(candidate.uniqueName, uniqueName));
	const defaultSolutionFirst = (left, right) =>
		Number(!left.isDefault) - Number(!right.isDefault) ||
		left.friendlyName.localeCompare(right.friendlyName, undefined, { sensitivity: "base" }) ||
		left.uniqueName.localeCompare(right.uniqueName);
	const toSolutionRecord = (solution) => ({
		solutionid: solution.id,
		uniquename: solution.uniqueName,
		friendlyname: solution.friendlyName,
		ismanaged: solution.isManaged,
		isvisible: solution.isVisible,
		publisherid: { customizationprefix: solution.prefix },
	});
	const solutionRecords = (path) =>
		registrationSolutions
			.filter(
				(solution) =>
					(path.includes(`uniquename eq '${DEFAULT_SOLUTION_NAME}'`) && isDefaultSolutionName(solution.uniqueName)) ||
					((!path.includes("ismanaged eq false") || !solution.isManaged) && (!path.includes("isvisible eq true") || solution.isVisible))
			)
			.map(toSolutionRecord);
	const listRegistrationSolutions = () =>
		registrationSolutions
			.filter((solution) => isDefaultSolutionName(solution.uniqueName) || (!solution.isManaged && solution.isVisible))
			.map((solution) => ({
				uniqueName: solution.uniqueName,
				friendlyName: solution.friendlyName,
				publisherPrefix: solution.prefix,
				isDefault: isDefaultSolutionName(solution.uniqueName),
			}))
			.sort(defaultSolutionFirst);
	const solutionsHolding = (step) =>
		[DEFAULT_SOLUTION_NAME, ...(step.hasActiveLayer ? ["Active"] : []), ...(step.isManaged ? ["FabrikamIntegration"] : []), ...step.solutions].map(
			seededSolution
		);
	const solutionComponentRecords = (path) => {
		const step = seededStep(path.match(/objectid eq ([0-9a-f-]{36})/)?.[1]);
		if (!step || !path.includes(`componenttype eq ${STEP_COMPONENT_TYPE}`)) {
			return [];
		}
		return solutionsHolding(step).map((solution, index) => ({
			solutioncomponentid: guid(4800 + index),
			objectid: step.id,
			componenttype: STEP_COMPONENT_TYPE,
			solutionid: toSolutionRecord(solution),
		}));
	};
	const listStepSolutions = (stepId) => {
		const step = seededStep(stepId);
		return (step ? solutionsHolding(step) : [])
			.filter((solution) => isDefaultSolutionName(solution.uniqueName) || solution.isVisible)
			.map((solution) => ({
				uniqueName: solution.uniqueName,
				friendlyName: solution.friendlyName,
				isManaged: solution.isManaged,
				isDefault: isDefaultSolutionName(solution.uniqueName),
			}))
			.sort(defaultSolutionFirst);
	};
	const solutionNotFound = (uniqueName) => ({ status: 400, message: `The solution ${uniqueName} does not exist in this environment. (harness)` });
	const refusedAdditions = seededStepsIn("registrationFailAddToSolution");
	const addStepToSolutionBody = (args) => ({
		ComponentId: args.id,
		ComponentType: STEP_COMPONENT_TYPE,
		SolutionUniqueName: String(args.solution).trim(),
		AddRequiredComponents: false,
	});
	const addSeededStepToSolution = (body) => {
		const step = seededStep(String(body.ComponentId).toLowerCase());
		if (!step || body.ComponentType !== STEP_COMPONENT_TYPE) {
			return stepNotFound(body.ComponentId);
		}
		const solution = seededSolution(body.SolutionUniqueName);
		if (!solution) {
			return solutionNotFound(body.SolutionUniqueName);
		}
		if (solution.isManaged) {
			return { status: 400, message: `The solution ${solution.friendlyName} is managed. Components cannot be added to it. (harness)` };
		}
		if (refusedAdditions.has(step.id)) {
			return { status: 403, message: `The step ${step.name} cannot be added to the solution ${solution.friendlyName} by this user. (harness)` };
		}
		if (!solutionsHolding(step).includes(solution)) {
			step.solutions.push(solution.uniqueName);
		}
		return null;
	};
	const solutionHeaderOf = (init) => init?.headers?.[SOLUTION_HEADER] ?? null;
	const solutionHeaderFor = (solution) =>
		typeof solution === "string" && solution.trim() !== "" && !isDefaultSolutionName(solution) ? solution.trim() : null;
	const createInSolution = (solution) => {
		if (solution === null) {
			return null;
		}
		console.log("[harness]", SOLUTION_HEADER, solution);
		return seededSolution(solution) ? null : solutionNotFound(solution);
	};
	let createdSteps = 0;
	const SERVER_ONLY_DEPLOYMENT = 0;
	const stepCreateBody = (args) => ({
		...stepPatchBody({
			name: args.name,
			pluginTypeId: args.pluginTypeId,
			messageId: args.messageId,
			stage: args.stage,
			mode: args.mode,
			executionOrder: args.executionOrder,
			asyncAutoDelete: args.asyncAutoDelete,
			...(args.filterId === null ? {} : { filterId: args.filterId }),
			...(args.filteringColumns.length > 0 ? { filteringColumns: args.filteringColumns } : {}),
			...(args.description === null ? {} : { description: args.description }),
			...(args.runAsUserId === null ? {} : { runAsUserId: args.runAsUserId }),
			...(args.unsecureConfiguration === null ? {} : { unsecureConfiguration: args.unsecureConfiguration }),
		}),
		supporteddeployment: SERVER_ONLY_DEPLOYMENT,
		...(args.secureConfigurationId === null
			? {}
			: { [SECURE_CONFIGURATION_BIND]: `/sdkmessageprocessingstepsecureconfigs(${args.secureConfigurationId})` }),
	});
	const createSeededStep = (body, solution = null) => {
		const refusedSolution = createInSolution(solution);
		if (refusedSolution) {
			return { refusal: refusedSolution };
		}
		if (STEP_CREATE_REFUSAL) {
			return { refusal: STEP_CREATE_REFUSAL };
		}
		for (const column of ["name", "stage", "mode", "rank", "eventhandler_plugintype@odata.bind", "sdkmessageid@odata.bind"]) {
			if (body[column] === undefined || body[column] === null || body[column] === "") {
				return { refusal: { status: 400, message: `Required column ${column} is missing. (harness)` } };
			}
		}
		const pluginTypeId = boundId(body["eventhandler_plugintype@odata.bind"]);
		const messageId = boundId(body["sdkmessageid@odata.bind"]);
		if (!pluginTypeById(pluginTypeId)) {
			return { refusal: { status: 404, message: `plugintype With Id = ${pluginTypeId} Does Not Exist` } };
		}
		if (!stepMessages.some((message) => message.id === messageId)) {
			return { refusal: { status: 404, message: `sdkmessage With Id = ${messageId} Does Not Exist` } };
		}
		const { [SECURE_CONFIGURATION_BIND]: secureConfiguration = null, ...columns } = body;
		const step = {
			...seedStep(0, pluginTypeId, "", null, 0),
			id: guid(4020 + createdSteps + 1),
			isManaged: false,
			hasActiveLayer: true,
			solutions: solution === null ? [] : [seededSolution(solution).uniqueName],
		};
		applyStepBody(step, columns);
		const refusedLink = secureConfiguration === null ? null : linkSecureConfiguration(step, secureConfiguration);
		if (refusedLink) {
			return { refusal: refusedLink };
		}
		createdSteps += 1;
		pluginSteps.push(step);
		return { step };
	};
	const PACKAGE_CREATE_REFUSAL =
		new URLSearchParams(location.search).get("registrationFailRegister") === "1"
			? { status: 400, message: "The package holds an assembly that this environment does not accept. (harness)" }
			: null;
	const logPackageCreate = (path, body) => logWrite("POST", path, { ...body, content: `${String(body.content ?? "").length} characters` });
	let createdPackages = 0;
	const createSeededPackage = (body, solution = null) => {
		const refusedSolution = createInSolution(solution);
		if (refusedSolution) {
			return { refusal: refusedSolution };
		}
		if (PACKAGE_CREATE_REFUSAL) {
			return { refusal: PACKAGE_CREATE_REFUSAL };
		}
		for (const column of ["name", "uniquename", "version", "content"]) {
			if (!body[column]) {
				return { refusal: { status: 400, message: `Required column ${column} is missing. (harness)` } };
			}
		}
		if (pluginPackages.some((pkg) => pkg.uniqueName.toLowerCase() === body.uniquename.toLowerCase())) {
			return { refusal: { status: 412, message: `A package with the unique name ${body.uniquename} exists already. (harness)` } };
		}
		createdPackages += 1;
		const registeredOn = new Date().toISOString();
		const assemblyName = body.name.slice(body.name.indexOf("_") + 1);
		const created = {
			id: guid(4310 + createdPackages),
			name: body.name,
			uniqueName: body.uniquename,
			version: body.version,
			modifiedOn: registeredOn,
			modifiedBy: "Harness User",
			isManaged: false,
			layers: layersOf(false, true),
		};
		const assemblyId = guid(4110 + createdPackages);
		pluginPackages.push(created);
		pluginAssemblies.push({ id: assemblyId, name: assemblyName, version: "1.0.0.0", packageId: created.id, isManaged: false, modifiedOn: registeredOn });
		["InvoicePostCreate", "InvoicePreValidate"].forEach((name, index) =>
			pluginTypes.push({ id: guid(4219 + 2 * createdPackages + index), name: `${assemblyName}.${name}`, assemblyId, isWorkflowActivity: false })
		);
		return { package: created };
	};
	let createdImages = 0;
	const imageNotFound = (id) => ({ status: 404, message: `sdkmessageprocessingstepimage With Id = ${id} Does Not Exist` });
	const imageRefusal = (step) =>
		refusedImages.has(step.id) ? { status: 400, message: `The Images of the step ${step.name} cannot be changed by this user. (harness)` } : null;
	const stepOfImage = (id) => pluginSteps.find((candidate) => candidate.images.some((image) => image.id === id));
	const imagePatchBody = (changes) => {
		const body = {};
		if (changes.type !== undefined) {
			body.imagetype = IMAGE_TYPE_CODES[changes.type];
		}
		if (changes.entityAlias !== undefined) {
			body.name = changes.entityAlias;
			body.entityalias = changes.entityAlias;
		}
		if (changes.messagePropertyName !== undefined) {
			body.messagepropertyname = changes.messagePropertyName;
		}
		if (changes.columns !== undefined) {
			body.attributes = changes.columns.length > 0 ? changes.columns.join(",") : null;
		}
		return body;
	};
	const imageCreateBody = (args) => {
		const { attributes, ...body } = imagePatchBody(args);
		return { [IMAGE_STEP_BIND]: `/sdkmessageprocessingsteps(${args.stepId})`, ...body, ...(attributes === null ? {} : { attributes }) };
	};
	const applyImageBody = (image, body) => {
		const has = (column) => column in body;
		if (has("imagetype")) {
			image.type = IMAGE_TYPES[body.imagetype] ?? image.type;
		}
		if (has("name")) {
			image.name = body.name;
		}
		if (has("entityalias")) {
			image.entityAlias = body.entityalias;
		}
		if (has("messagepropertyname")) {
			image.messagePropertyName = body.messagepropertyname;
		}
		if (has("attributes")) {
			image.columns = body.attributes ? String(body.attributes).split(",") : [];
		}
	};
	const createSeededImage = (body, solution = null) => {
		const stepId = boundId(body[IMAGE_STEP_BIND]);
		const step = seededStep(stepId);
		const refusedSolution = createInSolution(solution);
		if (!step) {
			return { refusal: stepNotFound(stepId) };
		}
		if (refusedSolution) {
			return { refusal: refusedSolution };
		}
		if (imageRefusal(step)) {
			return { refusal: imageRefusal(step) };
		}
		for (const column of ["imagetype", "name", "entityalias", "messagepropertyname"]) {
			if (body[column] === undefined || body[column] === null || body[column] === "") {
				return { refusal: { status: 400, message: `Required column ${column} is missing. (harness)` } };
			}
		}
		createdImages += 1;
		const image = { id: guid(4410 + createdImages), type: "PreImage", name: "", entityAlias: "", columns: [], messagePropertyName: "" };
		applyImageBody(image, body);
		step.images.push(image);
		return { step, image };
	};
	const patchSeededImage = (id, body) => {
		const step = stepOfImage(id);
		if (!step) {
			return imageNotFound(id);
		}
		if (imageRefusal(step)) {
			return imageRefusal(step);
		}
		applyImageBody(
			step.images.find((image) => image.id === id),
			body
		);
		return null;
	};
	const deleteSeededImage = (id) => {
		const step = stepOfImage(id);
		if (!step) {
			return imageNotFound(id);
		}
		if (imageRefusal(step)) {
			return imageRefusal(step);
		}
		step.images = step.images.filter((image) => image.id !== id);
		return null;
	};

	const REGISTRATION_TABLES = ["account", "contact", "opportunity", "salesorder"];
	const NO_TABLE_CODE = "none";
	const STEP_MESSAGE_TABLES = {
		AddUserToRecordTeam: REGISTRATION_TABLES,
		Assign: REGISTRATION_TABLES,
		Associate: REGISTRATION_TABLES,
		CalculateActualValueOpportunity: ["opportunity"],
		CalculatePrice: ["opportunity", "salesorder"],
		CancelSalesOrder: ["salesorder"],
		ConvertSalesOrderToInvoice: ["salesorder"],
		Create: REGISTRATION_TABLES,
		CreateMultiple: REGISTRATION_TABLES,
		Delete: REGISTRATION_TABLES,
		Disassociate: REGISTRATION_TABLES,
		FulfillSalesOrder: ["salesorder"],
		GenerateInvoiceFromOpportunity: ["opportunity"],
		GenerateQuoteFromOpportunity: ["opportunity"],
		GenerateSalesOrderFromOpportunity: ["opportunity"],
		GetSalesOrderProductsFromOpportunity: ["salesorder"],
		GrantAccess: REGISTRATION_TABLES,
		LockSalesOrderPricing: ["salesorder"],
		Lose: ["opportunity"],
		Merge: ["account", "contact"],
		ModifyAccess: REGISTRATION_TABLES,
		RemoveUserFromRecordTeam: REGISTRATION_TABLES,
		Retrieve: REGISTRATION_TABLES,
		RetrieveMultiple: REGISTRATION_TABLES,
		RetrievePrincipalAccess: REGISTRATION_TABLES,
		RetrieveSharedPrincipalsAndAccess: REGISTRATION_TABLES,
		RevokeAccess: REGISTRATION_TABLES,
		Rollup: ["account", "contact", "opportunity"],
		SetState: REGISTRATION_TABLES,
		UnlockSalesOrderPricing: ["salesorder"],
		Update: REGISTRATION_TABLES,
		UpdateMultiple: REGISTRATION_TABLES,
		Upsert: REGISTRATION_TABLES,
		Win: ["opportunity"],
	};
	const STEP_MESSAGE_NAMES = [
		"AddItemCampaign",
		"AddItemCampaignActivity",
		"AddListMembersList",
		"AddMemberList",
		"AddMembersTeam",
		"AddPrincipalToQueue",
		"AddPrivilegesRole",
		"AddProductToKit",
		"AddRecurrence",
		"AddSolutionComponent",
		"AddSubstituteProduct",
		"AddToQueue",
		"AddUserToRecordTeam",
		"ApplyRecordCreationAndUpdateRule",
		"ApplyRoutingRule",
		"Assign",
		"Associate",
		"BackgroundSendEmail",
		"Book",
		"BulkDelete",
		"BulkDetectDuplicates",
		"CalculateActualValueOpportunity",
		"CalculatePrice",
		"CalculateRollupField",
		"CalculateTotalTimeIncident",
		"CancelContract",
		"CancelSalesOrder",
		"CheckIncomingEmail",
		"CheckPromoteEmail",
		"CloneAsPatch",
		"CloneAsSolution",
		"CloneContract",
		"CloneProduct",
		"CloseIncident",
		"CloseQuote",
		"CompoundUpdateDuplicateDetectionRule",
		"ConvertKitToProduct",
		"ConvertOwnerTeamToAccessTeam",
		"ConvertProductToKit",
		"ConvertQuoteToSalesOrder",
		"ConvertSalesOrderToInvoice",
		"CopyCampaign",
		"CopyCampaignResponse",
		"CopyDynamicListToStatic",
		"CopyMembersList",
		"CopySystemForm",
		"Create",
		"CreateActivitiesList",
		"CreateException",
		"CreateInstance",
		"CreateKnowledgeArticleTranslation",
		"CreateKnowledgeArticleVersion",
		"CreateMultiple",
		"CreateWorkflowFromTemplate",
		"Delete",
		"DeleteMultiple",
		"DeleteOpenInstances",
		"DeliverIncomingEmail",
		"DeliverPromoteEmail",
		"Disassociate",
		"DistributeCampaignActivity",
		"ExecuteByIdSavedQuery",
		"ExecuteByIdUserQuery",
		"ExecuteWorkflow",
		"ExportSolution",
		"ExportTranslation",
		"FulfillSalesOrder",
		"GenerateInvoiceFromOpportunity",
		"GenerateQuoteFromOpportunity",
		"GenerateSalesOrderFromOpportunity",
		"GenerateSocialProfile",
		"GetInvoiceProductsFromOpportunity",
		"GetQuoteProductsFromOpportunity",
		"GetSalesOrderProductsFromOpportunity",
		"GetTrackingTokenEmail",
		"GrantAccess",
		"ImportSolution",
		"ImportTranslation",
		"InstallSampleData",
		"InstantiateFilters",
		"InstantiateTemplate",
		"IsValidStateTransition",
		"LockInvoicePricing",
		"LockSalesOrderPricing",
		"Lose",
		"MakeAvailableToOrganizationReport",
		"MakeAvailableToOrganizationTemplate",
		"MakeUnavailableToOrganizationReport",
		"MakeUnavailableToOrganizationTemplate",
		"Merge",
		"ModifyAccess",
		"PickFromQueue",
		"ProcessInboundEmail",
		"PropagateByExpression",
		"PublishAll",
		"PublishDuplicateRule",
		"PublishProductHierarchy",
		"PublishTheme",
		"PublishXml",
		"QualifyLead",
		"QualifyMemberList",
		"QueryExpressionToFetchXml",
		"ReassignObjectsOwner",
		"ReassignObjectsSystemUser",
		"Recalculate",
		"ReleaseToQueue",
		"RemoveFromQueue",
		"RemoveItemCampaign",
		"RemoveItemCampaignActivity",
		"RemoveMemberList",
		"RemoveMembersTeam",
		"RemoveParent",
		"RemovePrivilegeRole",
		"RemoveProductFromKit",
		"RemoveSolutionComponent",
		"RemoveSubstituteProduct",
		"RemoveUserFromRecordTeam",
		"RenewContract",
		"RenewEntitlement",
		"ReplacePrivilegesRole",
		"Reschedule",
		"ResetUserFilters",
		"Retrieve",
		"RetrieveBusinessHierarchyBusinessUnit",
		"RetrieveMembersTeam",
		"RetrieveMultiple",
		"RetrievePrincipalAccess",
		"RetrieveSharedPrincipalsAndAccess",
		"RetrieveSubsidiaryTeamsBusinessUnit",
		"RetrieveSubsidiaryUsersBusinessUnit",
		"RetrieveTeamsSystemUser",
		"RetrieveUnpublished",
		"RetrieveUnpublishedMultiple",
		"RetrieveUserQueues",
		"ReviseQuote",
		"RevokeAccess",
		"Rollup",
		"RouteTo",
		"SearchByBodyKbArticle",
		"SearchByKeywordsKbArticle",
		"SearchByTitleKbArticle",
		"Send",
		"SendBulkMail",
		"SendEmailFromTemplate",
		"SendFax",
		"SendFromTemplate",
		"SendTemplate",
		"SetBusinessEquipment",
		"SetBusinessSystemUser",
		"SetLocLabels",
		"SetParentBusinessUnit",
		"SetParentSystemUser",
		"SetParentTeam",
		"SetProcess",
		"SetReportRelated",
		"SetState",
		"TransformImport",
		"TriggerServiceEndpointCheck",
		"UninstallSampleData",
		"UnlockInvoicePricing",
		"UnlockSalesOrderPricing",
		"UnpublishDuplicateRule",
		"Update",
		"UpdateMultiple",
		"UpdateProductProperties",
		"UpdateSolutionComponent",
		"UpdateUserSettingsSystemUser",
		"Upsert",
		"ValidateRecurrenceRule",
		"Win",
	];
	const CUSTOM_API_STEP_TYPES = { none: 0, asyncOnly: 1, syncAndAsync: 2 };
	const STEP_CUSTOM_APIS = [
		{ name: "contoso_CalculateCreditScore", tables: ["account"], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
		{ name: "contoso_CloseOpportunityAsWon", tables: ["opportunity"], stepType: CUSTOM_API_STEP_TYPES.asyncOnly },
		{ name: "contoso_GetExchangeRate", tables: [NO_TABLE_CODE], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
		{ name: "contoso_ImportPriceList", tables: [], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
		{ name: "contoso_InternalRecalculate", tables: [], stepType: CUSTOM_API_STEP_TYPES.none },
		{ name: "contoso_MergeDuplicateContacts", tables: ["contact"], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
		{ name: "contoso_NotifyWarehouse", tables: [], stepType: CUSTOM_API_STEP_TYPES.asyncOnly },
		{ name: "contoso_RecalculateOrderTotals", tables: ["salesorder"], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
		{ name: "contoso_SendOrderConfirmation", tables: ["salesorder"], stepType: CUSTOM_API_STEP_TYPES.asyncOnly },
		{ name: "contoso_SyncToErp", tables: [NO_TABLE_CODE], stepType: CUSTOM_API_STEP_TYPES.asyncOnly },
		{ name: "contoso_ValidateAddress", tables: [NO_TABLE_CODE], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
		{ name: "fabrikam_GetShippingQuote", tables: [], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
		{ name: "fabrikam_SyncOrders", tables: [NO_TABLE_CODE], stepType: CUSTOM_API_STEP_TYPES.syncAndAsync },
	];
	const EXCLUDED_STEP_MESSAGES = ["SetStateDynamicEntity", "RemoveRelated", "SetRelated", "Execute"];
	const stepMessages = [];
	const seedStepMessage = (name, tables, overrides = {}) => {
		const index = stepMessages.length;
		stepMessages.push({
			id: guid(30000 + index),
			name,
			isPrivate: false,
			customApiStepType: null,
			filters: tables.map((table, position) => ({ id: guid(40000 + index * 10 + position), table, allowed: true, visible: true })),
			...overrides,
		});
	};
	for (const name of STEP_MESSAGE_NAMES) {
		seedStepMessage(name, STEP_MESSAGE_TABLES[name] ?? [NO_TABLE_CODE]);
	}
	for (const api of STEP_CUSTOM_APIS) {
		seedStepMessage(api.name, api.tables, { customApiStepType: api.stepType });
	}
	seedStepMessage("Execute", [NO_TABLE_CODE]);
	seedStepMessage("SetStateDynamicEntity", REGISTRATION_TABLES);
	seedStepMessage("RemoveRelated", [NO_TABLE_CODE]);
	seedStepMessage("SetRelated", [NO_TABLE_CODE]);
	seedStepMessage("RetrieveTimelineWallRecords", ["account", "contact"], { isPrivate: true });
	seedStepMessage("RetrieveEntity", [NO_TABLE_CODE]);
	seedStepMessage("RetrieveAttribute", [NO_TABLE_CODE]);
	seedStepMessage("UpsertMultiple", []);
	stepMessages.find((message) => message.name === "RetrieveEntity").filters[0].allowed = false;
	stepMessages.find((message) => message.name === "RetrieveAttribute").filters[0].visible = false;
	stepMessages.find((message) => message.name === "Retrieve").filters.push({ id: guid(49000), table: "contact", allowed: false, visible: true });
	const byMessageName = (left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
	const stepFilters = (message) => message.filters.filter((filter) => filter.allowed && filter.visible);
	const takesSteps = (message) => !message.isPrivate && !EXCLUDED_STEP_MESSAGES.includes(message.name);
	const customApiAllowsSteps = (message) => message.customApiStepType !== null && message.customApiStepType !== CUSTOM_API_STEP_TYPES.none;
	const listStepMessages = () =>
		stepMessages
			.filter((message) => takesSteps(message) && (stepFilters(message).length > 0 || customApiAllowsSteps(message)))
			.map((message) => ({ id: message.id, name: message.name, isCustomApi: message.customApiStepType !== null }))
			.sort(byMessageName);
	const listMessagesForTable = (table) =>
		stepMessages
			.filter(takesSteps)
			.flatMap((message) => {
				const filter = stepFilters(message).find((candidate) => candidate.table === table);
				return filter ? [{ id: message.id, name: message.name, filterId: filter.id }] : [];
			})
			.sort(byMessageName);
	const listTablesForMessage = (messageId) => {
		const filters = stepFilters(stepMessages.find((message) => message.id === messageId) ?? { filters: [] });
		const noTable = filters.find((filter) => filter.table === NO_TABLE_CODE);
		return {
			tables: filters
				.filter((filter) => filter.table !== NO_TABLE_CODE)
				.map((filter) => ({ table: filter.table, filterId: filter.id }))
				.sort((left, right) => left.table.localeCompare(right.table)),
			allowsNoTable: noTable !== undefined || filters.length === 0,
			noTableFilterId: noTable ? noTable.id : null,
		};
	};
	const MESSAGE_PAGE_SIZE = 100;
	const ELIGIBLE_FILTER_CLAUSE = "iscustomprocessingstepallowed eq true and isvisible eq true";
	const requestedFilters = (message, path) => (path.includes(ELIGIBLE_FILTER_CLAUSE) ? stepFilters(message) : message.filters);
	const messageRecordsPage = (path, url) => {
		const records = stepMessages
			.filter((message) => !(path.includes("isprivate eq false") && message.isPrivate) && !path.includes(`name ne '${message.name}'`))
			.map((message) => ({
				sdkmessageid: message.id,
				name: message.name,
				...(path.includes("$expand=sdkmessageid_sdkmessagefilter(")
					? {
							sdkmessageid_sdkmessagefilter: requestedFilters(message, path)
								.slice(0, path.includes("$top=1") ? 1 : undefined)
								.map((filter) => ({ sdkmessagefilterid: filter.id })),
						}
					: {}),
			}));
		const skip = Number(path.match(/\$skiptoken=(\d+)/)?.[1] ?? 0);
		const next = skip + MESSAGE_PAGE_SIZE;
		return {
			value: records.slice(skip, next),
			...(next < records.length ? { "@odata.nextLink": `${url.replace(/&\$skiptoken=\d+$/, "")}&$skiptoken=${next}` } : {}),
		};
	};
	const customApiRecords = () =>
		stepMessages
			.filter((message) => message.customApiStepType !== null)
			.map((message) => ({
				customapiid: guid(50000 + stepMessages.indexOf(message)),
				uniquename: message.name,
				allowedcustomprocessingsteptype: message.customApiStepType,
			}));
	const messageFilterRecords = (path) => {
		const table = path.match(/primaryobjecttypecode eq '([^']+)'/)?.[1];
		const messageId = path.match(/_sdkmessageid_value eq ([0-9a-f-]{36})/)?.[1];
		if (!table && !messageId) {
			return null;
		}
		return stepMessages
			.filter((message) => !messageId || message.id === messageId)
			.flatMap((message) =>
				requestedFilters(message, path)
					.filter((filter) => !table || filter.table === table)
					.map((filter) => ({
						sdkmessagefilterid: filter.id,
						primaryobjecttypecode: filter.table,
						secondaryobjecttypecode: NO_TABLE_CODE,
						_sdkmessageid_value: message.id,
						...(path.includes("$expand=sdkmessageid(")
							? { sdkmessageid: { sdkmessageid: message.id, name: message.name, isprivate: message.isPrivate } }
							: {}),
					}))
			);
	};

	const transportEntities = [
		{
			logicalName: "account",
			displayName: "Account",
			entitySetName: "accounts",
			primaryIdAttribute: "accountid",
			primaryNameAttribute: "name",
		},
		{
			logicalName: "contact",
			displayName: "Contact",
			entitySetName: "contacts",
			primaryIdAttribute: "contactid",
			primaryNameAttribute: "fullname",
		},
		{
			logicalName: "systemuser",
			displayName: "User",
			entitySetName: "systemusers",
			primaryIdAttribute: "systemuserid",
			primaryNameAttribute: "fullname",
		},
		{
			logicalName: "salesorder",
			displayName: "Order",
			entitySetName: "salesorders",
			primaryIdAttribute: "salesorderid",
			primaryNameAttribute: "name",
		},
		{
			logicalName: "opportunity",
			displayName: "Opportunity",
			entitySetName: "opportunities",
			primaryIdAttribute: "opportunityid",
			primaryNameAttribute: "name",
		},
	];
	const transportViews = [
		{
			id: guid(6001),
			name: "Active Accounts",
			fetchXml:
				'<fetch><entity name="account"><attribute name="accountid" /><attribute name="name" /><attribute name="revenue" /><attribute name="primarycontactid" /><filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter></entity></fetch>',
			queryType: 0,
			isDefault: true,
		},
		{
			id: guid(6002),
			name: "My Active Accounts",
			fetchXml: '<fetch><entity name="account"><attribute name="name" /></entity></fetch>',
			queryType: 0,
			isDefault: false,
		},
	];
	const transportAttribute = (logicalName, displayName, attributeType, overrides = {}) => ({
		logicalName,
		displayName,
		attributeType,
		attributeOf: null,
		isPrimaryId: false,
		isValidForCreate: true,
		isValidForUpdate: true,
		isLogical: false,
		targets: [],
		...overrides,
	});
	const transportAttributes = [
		transportAttribute("accountid", "Account", "Uniqueidentifier", { isPrimaryId: true, isValidForUpdate: false }),
		transportAttribute("name", "Account Name", "String"),
		transportAttribute("revenue", "Annual Revenue", "Money"),
		transportAttribute("primarycontactid", "Primary Contact", "Lookup", {
			targets: [{ logicalName: "contact", navigationProperty: "primarycontactid" }],
		}),
		transportAttribute("ownerid", "Owner", "Owner", {
			targets: [{ logicalName: "systemuser", navigationProperty: "ownerid" }],
		}),
		transportAttribute("createdon", "Created On", "DateTime", { isValidForCreate: false, isValidForUpdate: false }),
	];
	const transportRows = Array.from({ length: 120 }, (_, i) => ({
		accountid: guid(7000 + i),
		name: `Account ${i}`,
		revenue: i * 1000,
		_primarycontactid_value: i % 3 ? guid(8000 + (i % 5)) : null,
		"_primarycontactid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "contact",
		_ownerid_value: guid(501),
		createdon: new Date().toISOString(),
	}));
	const toEntityDefinition = (entity) => ({
		LogicalName: entity.logicalName,
		DisplayName: { UserLocalizedLabel: { Label: entity.displayName } },
		EntitySetName: entity.entitySetName,
		PrimaryIdAttribute: entity.primaryIdAttribute,
		PrimaryNameAttribute: entity.primaryNameAttribute,
	});
	const toAttributeDefinition = (attribute) => ({
		LogicalName: attribute.logicalName,
		DisplayName: { UserLocalizedLabel: { Label: attribute.displayName } },
		AttributeType: attribute.attributeType,
		AttributeOf: attribute.attributeOf,
		IsValidForCreate: attribute.isValidForCreate,
		IsValidForUpdate: attribute.isValidForUpdate,
		IsPrimaryId: attribute.isPrimaryId,
		IsLogical: attribute.isLogical,
	});
	const transportPageLink = "https://org12345.crm.dynamics.com/api/data/v9.2/accounts?$skiptoken=page2";

	const queryLabel = (text) => ({ UserLocalizedLabel: { Label: text } });
	const queryOptions = (...pairs) => pairs.map(([value, label]) => ({ value, label }));
	const queryCol = (logicalName, displayName, attributeType, overrides = {}) => ({
		logicalName,
		displayName,
		attributeType,
		typeName: `${attributeType}Type`,
		attributeOf: null,
		isPrimaryId: false,
		isPrimaryName: false,
		isValidForRead: true,
		behavior: null,
		format: null,
		options: [],
		targets: [],
		...overrides,
	});
	const queryStateOptions = queryOptions([0, "Active"], [1, "Inactive"]);
	const queryStatusOptions = queryOptions([1, "Active"], [2, "Inactive"]);
	const queryYesNo = (no, yes) => queryOptions([0, no], [1, yes]);
	const QUERY_FILLER_NAMES = [
		["Loyalty Points", "Integer"],
		["Survey Score", "Decimal"],
		["Preferred Language", "String"],
		["Renewal Date", "DateTime"],
		["Credit Limit", "Money"],
		["Payment Terms", "String"],
		["Shipping Method", "String"],
		["Tax Exempt", "Boolean"],
		["Key Account", "Boolean"],
		["Market Segment", "String"],
		["Partner Tier", "String"],
		["Website Visits", "Integer"],
		["Last Survey Date", "DateTime"],
		["Support Plan", "String"],
		["Annual Budget", "Money"],
		["Territory Code", "String"],
	];
	const queryFillerColumns = Array.from({ length: 48 }, (_, i) => {
		const [display, type] = QUERY_FILLER_NAMES[i % QUERY_FILLER_NAMES.length];
		const round = Math.floor(i / QUERY_FILLER_NAMES.length);
		return queryCol(`new_f${String(i + 1).padStart(3, "0")}`, round === 0 ? display : `${display} ${round + 1}`, type, {
			...(type === "DateTime" ? { behavior: "DateOnly", format: "DateOnly" } : {}),
			...(type === "Boolean" ? { options: queryYesNo("No", "Yes") } : {}),
		});
	});
	const queryFixtures = {
		account: {
			columns: [
				queryCol("accountid", "Account", "Uniqueidentifier", { isPrimaryId: true }),
				queryCol("name", "Account Name", "String", { isPrimaryName: true }),
				queryCol("accountnumber", "Account Number", "String"),
				queryCol("revenue", "Annual Revenue", "Money"),
				queryCol("numberofemployees", "Number of Employees", "Integer"),
				queryCol("creditlimit", "Credit Limit", "Money"),
				queryCol("creditonhold", "Credit Hold", "Boolean", { options: queryYesNo("No", "Yes") }),
				queryCol("description", "Description", "Memo"),
				queryCol("industrycode", "Industry", "Picklist", {
					options: queryOptions([1, "Accounting"], [2, "Agriculture"], [3, "Broadcasting"], [4, "Consulting"]),
				}),
				queryCol("statecode", "Status", "State", { options: queryStateOptions }),
				queryCol("statuscode", "Status Reason", "Status", { options: queryStatusOptions }),
				queryCol("donotemail", "Do not allow Emails", "Boolean", { options: queryYesNo("Allow", "Do Not Allow") }),
				queryCol("primarycontactid", "Primary Contact", "Lookup", { targets: [{ logicalName: "contact", navigationProperty: "primarycontactid" }] }),
				queryCol("primarycontactidname", "Primary Contact Name", "String", { attributeOf: "primarycontactid", isValidForRead: true }),
				queryCol("parentaccountid", "Parent Account", "Lookup", { targets: [{ logicalName: "account", navigationProperty: "parentaccountid" }] }),
				queryCol("ownerid", "Owner", "Owner", { targets: [{ logicalName: "systemuser", navigationProperty: "ownerid" }] }),
				queryCol("createdon", "Created On", "DateTime", { behavior: "UserLocal", format: "DateAndTime" }),
				queryCol("lastusedincampaign", "Last Date Included in Campaign", "DateTime", { behavior: "DateOnly", format: "DateOnly" }),
				queryCol("new_regions", "Regions", "Virtual", {
					typeName: "MultiSelectPicklistType",
					options: queryOptions([100000000, "North"], [100000001, "South"], [100000002, "East"], [100000003, "West"]),
				}),
				queryCol("new_secret", "Secret", "String", { isValidForRead: false }),
				...queryFillerColumns,
			],
			manyToOne: [
				{
					schemaName: "account_parent_account",
					lookupColumn: "parentaccountid",
					referencedTable: "account",
					referencedColumn: "accountid",
					navigationProperty: "parentaccountid",
				},
				{
					schemaName: "account_primary_contact",
					lookupColumn: "primarycontactid",
					referencedTable: "contact",
					referencedColumn: "contactid",
					navigationProperty: "primarycontactid",
				},
				{
					schemaName: "owner_accounts",
					lookupColumn: "ownerid",
					referencedTable: "systemuser",
					referencedColumn: "systemuserid",
					navigationProperty: "ownerid",
				},
			],
			oneToMany: [
				{
					schemaName: "account_parent_account",
					referencedColumn: "accountid",
					referencingTable: "account",
					referencingColumn: "parentaccountid",
					navigationProperty: "account_parent_account",
				},
				{
					schemaName: "contact_customer_accounts",
					referencedColumn: "accountid",
					referencingTable: "contact",
					referencingColumn: "parentcustomerid",
					navigationProperty: "contact_customer_accounts",
				},
			],
			manyToMany: [
				{
					schemaName: "new_account_contact",
					intersectTable: "new_account_contact",
					first: { table: "account", intersectColumn: "accountid", navigationProperty: "new_account_contact" },
					second: { table: "contact", intersectColumn: "contactid", navigationProperty: "new_account_contact" },
				},
			],
		},
		contact: {
			columns: [
				queryCol("contactid", "Contact", "Uniqueidentifier", { isPrimaryId: true }),
				queryCol("fullname", "Full Name", "String", { isPrimaryName: true }),
				queryCol("firstname", "First Name", "String"),
				queryCol("lastname", "Last Name", "String"),
				queryCol("emailaddress1", "Email", "String"),
				queryCol("telephone1", "Business Phone", "String"),
				queryCol("parentcustomerid", "Company Name", "Customer", {
					targets: [
						{ logicalName: "account", navigationProperty: "parentcustomerid_account" },
						{ logicalName: "contact", navigationProperty: "parentcustomerid_contact" },
					],
				}),
				queryCol("gendercode", "Gender", "Picklist", { options: queryOptions([1, "Male"], [2, "Female"]) }),
				queryCol("birthdate", "Birthday", "DateTime", { behavior: "DateOnly", format: "DateOnly" }),
				queryCol("donotphone", "Do not allow Phone Calls", "Boolean", { options: queryYesNo("Allow", "Do Not Allow") }),
				queryCol("statecode", "Status", "State", { options: queryStateOptions }),
				queryCol("statuscode", "Status Reason", "Status", { options: queryStatusOptions }),
				queryCol("ownerid", "Owner", "Owner", { targets: [{ logicalName: "systemuser", navigationProperty: "ownerid" }] }),
				queryCol("createdon", "Created On", "DateTime", { behavior: "UserLocal", format: "DateAndTime" }),
			],
			manyToOne: [
				{
					schemaName: "contact_customer_accounts",
					lookupColumn: "parentcustomerid",
					referencedTable: "account",
					referencedColumn: "accountid",
					navigationProperty: "parentcustomerid_account",
				},
				{
					schemaName: "contact_customer_contacts",
					lookupColumn: "parentcustomerid",
					referencedTable: "contact",
					referencedColumn: "contactid",
					navigationProperty: "parentcustomerid_contact",
				},
				{
					schemaName: "owner_contacts",
					lookupColumn: "ownerid",
					referencedTable: "systemuser",
					referencedColumn: "systemuserid",
					navigationProperty: "ownerid",
				},
			],
			oneToMany: [
				{
					schemaName: "account_primary_contact",
					referencedColumn: "contactid",
					referencingTable: "account",
					referencingColumn: "primarycontactid",
					navigationProperty: "account_primary_contact",
				},
				{
					schemaName: "contact_customer_contacts",
					referencedColumn: "contactid",
					referencingTable: "contact",
					referencingColumn: "parentcustomerid",
					navigationProperty: "contact_customer_contacts",
				},
			],
			manyToMany: [
				{
					schemaName: "new_account_contact",
					intersectTable: "new_account_contact",
					first: { table: "account", intersectColumn: "accountid", navigationProperty: "new_account_contact" },
					second: { table: "contact", intersectColumn: "contactid", navigationProperty: "new_account_contact" },
				},
			],
		},
	};
	const queryCustomerTargets = [
		{ logicalName: "account", navigationProperty: "customerid_account" },
		{ logicalName: "contact", navigationProperty: "customerid_contact" },
	];
	queryFixtures.salesorder = {
		columns: [
			queryCol("salesorderid", "Order", "Uniqueidentifier", { isPrimaryId: true }),
			queryCol("name", "Name", "String", { isPrimaryName: true }),
			queryCol("ordernumber", "Order ID", "String"),
			queryCol("customerid", "Customer", "Customer", { targets: queryCustomerTargets }),
			queryCol("opportunityid", "Opportunity", "Lookup", { targets: [{ logicalName: "opportunity", navigationProperty: "opportunityid" }] }),
			queryCol("totalamount", "Total Amount", "Money"),
			queryCol("totallineitemamount", "Total Detail Amount", "Money"),
			queryCol("discountpercentage", "Order Discount (%)", "Decimal"),
			queryCol("discountamount", "Order Discount Amount", "Money"),
			queryCol("freightamount", "Freight Amount", "Money"),
			queryCol("requestdeliveryby", "Requested Delivery Date", "DateTime", { behavior: "DateOnly", format: "DateOnly" }),
			queryCol("datefulfilled", "Date Fulfilled", "DateTime", { behavior: "DateOnly", format: "DateOnly" }),
			queryCol("ispricelocked", "Prices Locked", "Boolean", { options: queryYesNo("No", "Yes") }),
			queryCol("statecode", "Status", "State", {
				options: queryOptions([0, "Active"], [1, "Submitted"], [2, "Canceled"], [3, "Fulfilled"], [4, "Invoiced"]),
			}),
			queryCol("statuscode", "Status Reason", "Status", {
				options: queryOptions([1, "New"], [2, "Pending"], [3, "In Progress"], [4, "No Money"], [100001, "Complete"], [100003, "Invoiced"]),
			}),
			queryCol("ownerid", "Owner", "Owner", { targets: [{ logicalName: "systemuser", navigationProperty: "ownerid" }] }),
			queryCol("createdon", "Created On", "DateTime", { behavior: "UserLocal", format: "DateAndTime" }),
		],
		manyToOne: [
			{
				schemaName: "opportunity_sales_orders",
				lookupColumn: "opportunityid",
				referencedTable: "opportunity",
				referencedColumn: "opportunityid",
				navigationProperty: "opportunityid",
			},
			{
				schemaName: "order_customer_accounts",
				lookupColumn: "customerid",
				referencedTable: "account",
				referencedColumn: "accountid",
				navigationProperty: "customerid_account",
			},
			{
				schemaName: "order_customer_contacts",
				lookupColumn: "customerid",
				referencedTable: "contact",
				referencedColumn: "contactid",
				navigationProperty: "customerid_contact",
			},
		],
		oneToMany: [],
		manyToMany: [],
	};
	queryFixtures.opportunity = {
		columns: [
			queryCol("opportunityid", "Opportunity", "Uniqueidentifier", { isPrimaryId: true }),
			queryCol("name", "Topic", "String", { isPrimaryName: true }),
			queryCol("customerid", "Potential Customer", "Customer", { targets: queryCustomerTargets }),
			queryCol("parentaccountid", "Account", "Lookup", { targets: [{ logicalName: "account", navigationProperty: "parentaccountid" }] }),
			queryCol("parentcontactid", "Contact", "Lookup", { targets: [{ logicalName: "contact", navigationProperty: "parentcontactid" }] }),
			queryCol("estimatedvalue", "Est. Revenue", "Money"),
			queryCol("actualvalue", "Actual Revenue", "Money"),
			queryCol("closeprobability", "Probability", "Integer"),
			queryCol("estimatedclosedate", "Est. Close Date", "DateTime", { behavior: "DateOnly", format: "DateOnly" }),
			queryCol("actualclosedate", "Actual Close Date", "DateTime", { behavior: "DateOnly", format: "DateOnly" }),
			queryCol("opportunityratingcode", "Rating", "Picklist", { options: queryOptions([1, "Hot"], [2, "Warm"], [3, "Cold"]) }),
			queryCol("description", "Description", "Memo"),
			queryCol("statecode", "Status", "State", { options: queryOptions([0, "Open"], [1, "Won"], [2, "Lost"]) }),
			queryCol("statuscode", "Status Reason", "Status", {
				options: queryOptions([1, "In Progress"], [2, "On Hold"], [3, "Won"], [4, "Canceled"], [5, "Out-Sold"]),
			}),
			queryCol("ownerid", "Owner", "Owner", { targets: [{ logicalName: "systemuser", navigationProperty: "ownerid" }] }),
			queryCol("createdon", "Created On", "DateTime", { behavior: "UserLocal", format: "DateAndTime" }),
		],
		manyToOne: [
			{
				schemaName: "opportunity_customer_accounts",
				lookupColumn: "customerid",
				referencedTable: "account",
				referencedColumn: "accountid",
				navigationProperty: "customerid_account",
			},
			{
				schemaName: "opportunity_customer_contacts",
				lookupColumn: "customerid",
				referencedTable: "contact",
				referencedColumn: "contactid",
				navigationProperty: "customerid_contact",
			},
			{
				schemaName: "opportunity_parent_account",
				lookupColumn: "parentaccountid",
				referencedTable: "account",
				referencedColumn: "accountid",
				navigationProperty: "parentaccountid",
			},
			{
				schemaName: "opportunity_parent_contact",
				lookupColumn: "parentcontactid",
				referencedTable: "contact",
				referencedColumn: "contactid",
				navigationProperty: "parentcontactid",
			},
		],
		oneToMany: [
			{
				schemaName: "opportunity_sales_orders",
				referencedColumn: "opportunityid",
				referencingTable: "salesorder",
				referencingColumn: "opportunityid",
				navigationProperty: "opportunity_sales_orders",
			},
		],
		manyToMany: [],
	};
	const queryTableSummaries = () =>
		transportEntities.map((entity) => ({ ...entity, isIntersect: false })).sort((left, right) => left.displayName.localeCompare(right.displayName));
	const queryEntitySet = (logicalName) => transportEntities.find((entity) => entity.logicalName === logicalName)?.entitySetName ?? null;
	const queryColumnTypes = {
		String: "text",
		EntityName: "text",
		Memo: "memo",
		Integer: "wholeNumber",
		BigInt: "wholeNumber",
		Decimal: "decimalOrMoney",
		Double: "decimalOrMoney",
		Money: "decimalOrMoney",
		DateTime: "dateTime",
		Picklist: "choice",
		Boolean: "yesNo",
		Lookup: "lookup",
		Customer: "lookup",
		Owner: "owner",
		Uniqueidentifier: "uniqueIdentifier",
		State: "stateOrStatus",
		Status: "stateOrStatus",
	};
	const toQueryTable = (logicalName) => {
		const fixture = queryFixtures[logicalName];
		if (!fixture) {
			throw new Error(`The table ${logicalName} does not exist in this environment`);
		}
		const entity = transportEntities.find((candidate) => candidate.logicalName === logicalName);
		return {
			logicalName,
			displayName: entity.displayName,
			entitySetName: entity.entitySetName,
			primaryIdAttribute: entity.primaryIdAttribute,
			primaryNameAttribute: entity.primaryNameAttribute,
			columns: fixture.columns
				.map((column) => ({
					logicalName: column.logicalName,
					displayName: column.displayName,
					attributeType: column.attributeType,
					attributeTypeName: column.typeName,
					columnType: column.typeName === "MultiSelectPicklistType" ? "multiChoice" : (queryColumnTypes[column.attributeType] ?? null),
					attributeOf: column.attributeOf,
					isPrimaryId: column.isPrimaryId,
					isPrimaryName: column.isPrimaryName,
					isValidForRead: column.isValidForRead,
					dateOnly: column.behavior === "DateOnly" || column.format === "DateOnly",
					options: column.options.map((option) => ({ ...option })),
					targets: column.targets.map((target) => ({ ...target, entitySetName: queryEntitySet(target.logicalName) })),
				}))
				.sort((left, right) => left.logicalName.localeCompare(right.logicalName)),
			manyToOne: fixture.manyToOne.map((relationship) => ({ ...relationship })),
			oneToMany: fixture.oneToMany.map((relationship) => ({ ...relationship })),
			manyToMany: fixture.manyToMany.map((relationship) => ({ ...relationship, first: { ...relationship.first }, second: { ...relationship.second } })),
		};
	};
	const QUERY_VARIANT_HOSTS = { "contoso-test.crm.dynamics.com": "test", "contoso-staging.crm.dynamics.com": "staging" };
	const queryVariantOf = (url) => {
		try {
			return QUERY_VARIANT_HOSTS[new URL(url).host] ?? "base";
		} catch {
			return "base";
		}
	};
	const QUERY_MISSING_COLUMNS = { base: [], test: [], staging: ["new_regions"] };
	const queryColumnsFor = (logicalName, variant = "base") =>
		queryFixtures[logicalName].columns.filter((column) => logicalName !== "account" || !QUERY_MISSING_COLUMNS[variant].includes(column.logicalName));
	const QUERY_TYPE_SPECIFIC = ["MaxLength", "Precision", "Format", "DateTimeBehavior", "Targets", "OptionSet"];
	const queryCastOf = (column) => {
		if (column.typeName === "MultiSelectPicklistType") {
			return "MultiSelectPicklistAttributeMetadata";
		}
		return (
			{
				String: "StringAttributeMetadata",
				Memo: "MemoAttributeMetadata",
				Money: "MoneyAttributeMetadata",
				Decimal: "DecimalAttributeMetadata",
				Double: "DoubleAttributeMetadata",
				DateTime: "DateTimeAttributeMetadata",
				Lookup: "LookupAttributeMetadata",
				Customer: "LookupAttributeMetadata",
				Owner: "LookupAttributeMetadata",
				Picklist: "PicklistAttributeMetadata",
				State: "StateAttributeMetadata",
				Status: "StatusAttributeMetadata",
				Boolean: "BooleanAttributeMetadata",
			}[column.attributeType] ?? null
		);
	};
	const toRawOption = (option) => ({ Value: option.value, Label: queryLabel(option.label) });
	const toRawTyped = (column) => {
		const record = { LogicalName: column.logicalName };
		if (column.attributeType === "String" || column.attributeType === "Memo") {
			record.MaxLength = column.attributeType === "Memo" ? 2000 : 100;
		}
		if (column.attributeType === "Money" || column.attributeType === "Decimal" || column.attributeType === "Double") {
			record.Precision = 2;
		}
		if (column.attributeType === "DateTime") {
			record.DateTimeBehavior = { Value: column.behavior };
			record.Format = column.format;
		}
		if (column.targets.length) {
			record.Targets = column.targets.map((target) => target.logicalName);
		}
		if (column.attributeType === "Boolean") {
			record.OptionSet = { Name: column.logicalName, TrueOption: toRawOption(column.options[1]), FalseOption: toRawOption(column.options[0]) };
		} else if (column.options.length) {
			record.OptionSet = { Name: column.logicalName, Options: column.options.map(toRawOption) };
		}
		return record;
	};
	const queryMetadataResponse = (path, variant = "base") => {
		const logicalName = path.match(/^EntityDefinitions\(LogicalName='([^']+)'\)/)?.[1];
		const baseFixture = logicalName ? queryFixtures[logicalName] : undefined;
		if (!baseFixture) {
			return null;
		}
		const fixture = { ...baseFixture, columns: queryColumnsFor(logicalName, variant) };
		if (path.includes("/Attributes?")) {
			const property = QUERY_TYPE_SPECIFIC.find((candidate) => path.includes(candidate));
			if (property) {
				return jsonResponse(
					{ error: { code: "0x0", message: `Could not find a property named '${property}' on type 'Microsoft.Dynamics.CRM.AttributeMetadata'.` } },
					400
				);
			}
			return jsonResponse({
				value: fixture.columns.map((column) => ({
					LogicalName: column.logicalName,
					SchemaName: column.logicalName,
					DisplayName: queryLabel(column.displayName),
					AttributeType: column.attributeType,
					AttributeTypeName: { Value: column.typeName },
					AttributeOf: column.attributeOf,
					IsPrimaryId: column.isPrimaryId,
					IsPrimaryName: column.isPrimaryName,
					IsCustomAttribute: column.logicalName.startsWith("new_"),
					IsLogical: false,
					IsValidForCreate: !column.isPrimaryId,
					IsValidForUpdate: !column.isPrimaryId,
					IsValidForRead: column.isValidForRead,
					RequiredLevel: { Value: column.isPrimaryName ? "ApplicationRequired" : "None" },
				})),
			});
		}
		const cast = path.match(/\/Attributes\/Microsoft\.Dynamics\.CRM\.(\w+)\?/)?.[1];
		if (cast) {
			return jsonResponse({ value: fixture.columns.filter((column) => queryCastOf(column) === cast).map(toRawTyped) });
		}
		if (path.includes("/ManyToOneRelationships?")) {
			return jsonResponse({
				value: fixture.manyToOne.map((relationship) => ({
					ReferencingAttribute: relationship.lookupColumn,
					ReferencedEntity: relationship.referencedTable,
					ReferencingEntityNavigationPropertyName: relationship.navigationProperty,
				})),
			});
		}
		if (path.includes("$expand=ManyToOneRelationships(")) {
			return jsonResponse({
				LogicalName: logicalName,
				ManyToOneRelationships: fixture.manyToOne.map((relationship) => ({
					SchemaName: relationship.schemaName,
					ReferencingAttribute: relationship.lookupColumn,
					ReferencedEntity: relationship.referencedTable,
					ReferencedAttribute: relationship.referencedColumn,
					ReferencingEntityNavigationPropertyName: relationship.navigationProperty,
				})),
				OneToManyRelationships: fixture.oneToMany.map((relationship) => ({
					SchemaName: relationship.schemaName,
					ReferencedAttribute: relationship.referencedColumn,
					ReferencingEntity: relationship.referencingTable,
					ReferencingAttribute: relationship.referencingColumn,
					ReferencedEntityNavigationPropertyName: relationship.navigationProperty,
				})),
				ManyToManyRelationships: fixture.manyToMany.map((relationship) => ({
					SchemaName: relationship.schemaName,
					IntersectEntityName: relationship.intersectTable,
					Entity1LogicalName: relationship.first.table,
					Entity1IntersectAttribute: relationship.first.intersectColumn,
					Entity1NavigationPropertyName: relationship.first.navigationProperty,
					Entity2LogicalName: relationship.second.table,
					Entity2IntersectAttribute: relationship.second.intersectColumn,
					Entity2NavigationPropertyName: relationship.second.navigationProperty,
				})),
			});
		}
		return null;
	};
	const QUERY_INDUSTRIES = ["Accounting", "Agriculture", "Broadcasting", "Consulting"];
	const queryAccounts = Array.from({ length: 130 }, (_, i) => {
		const industry = (i % 4) + 1;
		const active = i % 7 !== 0;
		return {
			"@odata.etag": `W/"${90000 + i}"`,
			accountid: guid(9000 + i),
			name: i === 49 ? 'Fourth Coffee & Tea <Ltd> "East"' : `Query Account ${String(i + 1).padStart(3, "0")}`,
			accountnumber: `AC-${1000 + i}`,
			revenue: i * 2500,
			"revenue@OData.Community.Display.V1.FormattedValue": `$${(i * 2500).toLocaleString("en-US")}.00`,
			numberofemployees: 10 + i,
			industrycode: industry,
			"industrycode@OData.Community.Display.V1.FormattedValue": QUERY_INDUSTRIES[industry - 1],
			statecode: active ? 0 : 1,
			"statecode@OData.Community.Display.V1.FormattedValue": active ? "Active" : "Inactive",
			statuscode: active ? 1 : 2,
			"statuscode@OData.Community.Display.V1.FormattedValue": active ? "Active" : "Inactive",
			donotemail: i % 5 === 0,
			"donotemail@OData.Community.Display.V1.FormattedValue": i % 5 === 0 ? "Do Not Allow" : "Allow",
			...(i % 3
				? {
						_primarycontactid_value: guid(9500 + (i % 12)),
						"_primarycontactid_value@OData.Community.Display.V1.FormattedValue": `Query Contact ${(i % 12) + 1}`,
						"_primarycontactid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "contact",
					}
				: {}),
			_ownerid_value: guid(501),
			"_ownerid_value@OData.Community.Display.V1.FormattedValue": "Jane Doe",
			"_ownerid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "systemuser",
			createdon: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
			"createdon@OData.Community.Display.V1.FormattedValue": new Date(Date.UTC(2026, 0, 1 + i)).toLocaleString("en-US"),
		};
	});
	const queryContacts = Array.from({ length: 12 }, (_, i) => ({
		"@odata.etag": `W/"${95000 + i}"`,
		contactid: guid(9500 + i),
		fullname: `Query Contact ${i + 1}`,
		firstname: "Query",
		lastname: `Contact ${i + 1}`,
		emailaddress1: `contact${i + 1}@contoso.example`,
		_parentcustomerid_value: guid(9000 + i),
		"_parentcustomerid_value@OData.Community.Display.V1.FormattedValue": `Query Account ${String(i + 1).padStart(3, "0")}`,
		"_parentcustomerid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "account",
		statecode: 0,
		"statecode@OData.Community.Display.V1.FormattedValue": "Active",
	}));
	const withRevenue = (row, revenue) => ({
		...row,
		revenue,
		"revenue@OData.Community.Display.V1.FormattedValue": `$${revenue.toLocaleString("en-US")}.00`,
	});
	const testAccounts = [
		...queryAccounts.flatMap((row, i) => {
			if (i % 10 === 3) {
				return [];
			}
			if (i % 6 === 4) {
				return [
					{
						...row,
						accountid: guid(9300 + i),
						...(row._primarycontactid_value ? { _primarycontactid_value: guid(9700 + (i % 12)) } : {}),
					},
				];
			}
			if (i % 8 === 1) {
				return [withRevenue(row, row.revenue + 1000)];
			}
			if (i % 11 === 5) {
				const industry = (row.industrycode % 4) + 1;
				return [{ ...row, industrycode: industry, "industrycode@OData.Community.Display.V1.FormattedValue": QUERY_INDUSTRIES[industry - 1] }];
			}
			return [row];
		}),
		...Array.from({ length: 4 }, (_, k) => ({
			...withRevenue(queryAccounts[k], 77000 + k),
			"@odata.etag": `W/"${98500 + k}"`,
			accountid: guid(9850 + k),
			name: `Test Only Account ${k + 1}`,
			accountnumber: `AC-T${k + 1}`,
		})),
		{ ...queryAccounts[9], "@odata.etag": `W/"${98600}"`, accountid: guid(9860), accountnumber: "AC-T-DUP" },
		{ ...queryAccounts[10], "@odata.etag": `W/"${98601}"`, accountid: guid(9861), name: null, accountnumber: "AC-T-NONAME" },
	];
	const stagingAccounts = queryAccounts.flatMap((row, i) => {
		if (i < 5) {
			return [];
		}
		if (i % 13 === 2) {
			return [{ ...row, name: `${row.name} (Staging)` }];
		}
		if (i % 9 === 7) {
			return [{ ...row, accountnumber: `${row.accountnumber}-S` }];
		}
		return [row];
	});
	const QUERY_ACCOUNTS = { base: queryAccounts, test: testAccounts, staging: stagingAccounts };
	const querySetsFor = (variant = "base") => ({
		accounts: { logicalName: "account", primaryId: "accountid", rows: QUERY_ACCOUNTS[variant] },
		contacts: { logicalName: "contact", primaryId: "contactid", rows: queryContacts },
		salesorders: { logicalName: "salesorder", primaryId: "salesorderid", rows: [] },
		opportunities: { logicalName: "opportunity", primaryId: "opportunityid", rows: [] },
	});
	const unescapeQueryXml = (value) =>
		value.replace(/&(lt|gt|quot|apos|amp|#\d+);/g, (_, entity) =>
			entity.startsWith("#") ? String.fromCharCode(Number(entity.slice(1))) : { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[entity]
		);
	const fetchAttribute = (fetchXml, name) => {
		const open = fetchXml.match(/<fetch\b[^>]*>/)?.[0] ?? "";
		const match = open.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
		return match ? unescapeQueryXml(match[1] ?? match[2]) : undefined;
	};
	const queryError = (status, message) => ({ status, body: { error: { code: "0x80041103", message } } });
	const linkedContactRows = (rows, fetchXml) => {
		const link = fetchXml.match(/<link-entity\b([^>]*)>([\s\S]*?)<\/link-entity>/);
		if (!link || !/\sname\s*=\s*["']contact["']/.test(link[1])) {
			return rows;
		}
		const prefix = link[1].match(/\salias\s*=\s*["']([^"']+)["']/)?.[1] ?? "contact1";
		const columns = [...link[2].matchAll(/<attribute\s+name\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]);
		return rows.map((row) => {
			const contact = queryContacts.find((candidate) => candidate.contactid === row._primarycontactid_value);
			if (!contact) {
				return row;
			}
			const linked = {};
			for (const column of columns) {
				const key = contact[column] !== undefined ? column : `_${column}_value`;
				for (const [name, value] of Object.entries(contact)) {
					if (name === key || name.startsWith(`${key}@`)) {
						linked[`${prefix}.${column}${name.slice(key.length)}`] = value;
					}
				}
			}
			return { ...row, ...linked };
		});
	};
	const primaryIdInList = (fetchXml, primaryId) => {
		const conditions = [...fetchXml.matchAll(/<condition\s+attribute\s*=\s*["'](\w+)["']\s+operator\s*=\s*["']in["']\s*>([\s\S]*?)<\/condition>/g)];
		const match = conditions.find((candidate) => candidate[1] === primaryId);
		if (!match) {
			return null;
		}
		return new Set([...match[2].matchAll(/<value>([^<]*)<\/value>/g)].map((value) => value[1].trim().toLowerCase().replace(/[{}]/g, "")));
	};
	const queryRunBody = (entitySetName, fetchXml, variant = "base") => {
		const fixtureSet = querySetsFor(variant)[entitySetName];
		if (!fixtureSet) {
			return queryError(404, `Resource not found for the segment '${entitySetName}'.`);
		}
		const listed = primaryIdInList(fetchXml, fixtureSet.primaryId);
		const set = listed ? { ...fixtureSet, rows: fixtureSet.rows.filter((row) => listed.has(row[fixtureSet.primaryId])) } : fixtureSet;
		const known = new Set(Object.keys(queryFixtures).flatMap((logicalName) => queryColumnsFor(logicalName, variant).map((column) => column.logicalName)));
		const unknown = [...fetchXml.matchAll(/<attribute\s+name\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]).find((name) => !known.has(name));
		if (unknown) {
			return queryError(400, `'${set.logicalName}' entity doesn't contain attribute with Name = '${unknown}' and NameMapping = 'Logical'.`);
		}
		const context = `https://org12345.crm.dynamics.com/api/data/v9.2/$metadata#${entitySetName}`;
		const top = fetchAttribute(fetchXml, "top");
		if (fetchAttribute(fetchXml, "aggregate") === "true") {
			const aliases = [...fetchXml.matchAll(/\salias\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]);
			return { status: 200, body: { "@odata.context": context, value: [Object.fromEntries(aliases.map((alias) => [alias, set.rows.length]))] } };
		}
		if (top !== undefined) {
			return { status: 200, body: { "@odata.context": context, value: set.rows.slice(0, Number(top)) } };
		}
		const count = Number(fetchAttribute(fetchXml, "count") ?? 5000);
		const page = Number(fetchAttribute(fetchXml, "page") ?? 1);
		const cookie = fetchAttribute(fetchXml, "paging-cookie");
		if (page > 1 && cookie !== undefined && !cookie.startsWith(`<cookie page="${page - 1}">`)) {
			return queryError(400, `harness: the paging cookie for page ${page} must come from page ${page - 1}, got ${cookie.slice(0, 40)}`);
		}
		const rows = linkedContactRows(set.rows.slice((page - 1) * count, page * count), fetchXml);
		const more = page * count < set.rows.length;
		const body = { "@odata.context": context };
		if (fetchAttribute(fetchXml, "returntotalrecordcount") === "true") {
			body["@odata.count"] = Math.min(set.rows.length, 5000);
			body["@Microsoft.Dynamics.CRM.totalrecordcount"] = Math.min(set.rows.length, 5000);
			body["@Microsoft.Dynamics.CRM.totalrecordcountlimitexceeded"] = set.rows.length > 5000;
		}
		if (more && rows.length) {
			const first = rows[0];
			const last = rows[rows.length - 1];
			const escape = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
			const nameColumn = set.logicalName === "account" ? "name" : "fullname";
			const inner = `<cookie page="${page}"><${nameColumn} last="${escape(last[nameColumn])}" first="${escape(first[nameColumn])}" /><${set.primaryId} last="{${last[set.primaryId].toUpperCase()}}" first="{${first[set.primaryId].toUpperCase()}}" /></cookie>`;
			body["@Microsoft.Dynamics.CRM.fetchxmlpagingcookie"] =
				`<cookie pagenumber="${page + 1}" pagingcookie="${encodeURIComponent(encodeURIComponent(inner))}" istracking="False" />`;
			body["@Microsoft.Dynamics.CRM.morerecords"] = true;
		}
		body.value = rows;
		return { status: 200, body };
	};
	const toQueryRunResult = ({ status, body }) => {
		if (status !== 200) {
			const error = new Error(body.error.message);
			error.name = "DataverseHttpError";
			throw error;
		}
		const encoded = body["@Microsoft.Dynamics.CRM.fetchxmlpagingcookie"]?.match(/\spagingcookie="([^"]*)"/)?.[1];
		return {
			rows: body.value,
			moreRecords: body["@Microsoft.Dynamics.CRM.morerecords"] === true,
			pagingCookie: encoded ? decodeURIComponent(decodeURIComponent(encoded)) : null,
			totalRecordCount: body["@Microsoft.Dynamics.CRM.totalrecordcount"] ?? null,
			totalRecordCountLimitExceeded: body["@Microsoft.Dynamics.CRM.totalrecordcountlimitexceeded"] === true,
			elapsedMs: 150,
			annotations: Object.fromEntries(Object.entries(body).filter(([key]) => key.startsWith("@"))),
		};
	};
	const BATCH_STATUS_TEXT = { 200: "OK", 400: "Bad Request", 404: "Not Found" };
	const batchResponse = (status, body) => {
		const boundary = `batchresponse_${crypto.randomUUID()}`;
		const text = [
			`--${boundary}`,
			"Content-Type: application/http",
			"Content-Transfer-Encoding: binary",
			"",
			`HTTP/1.1 ${status} ${BATCH_STATUS_TEXT[status] ?? "Error"}`,
			"Content-Type: application/json; odata.metadata=minimal; odata.streaming=true",
			"OData-Version: 4.0",
			"",
			JSON.stringify(body),
			`--${boundary}--`,
			"",
		].join("\r\n");
		return new Response(text, { status: status === 200 ? 200 : 400, headers: { "Content-Type": `multipart/mixed; boundary=${boundary}` } });
	};
	const batchQueryResponse = (requestBody, variant) => {
		const requestLine = String(requestBody ?? "").match(/^GET (\S+) HTTP\/1\.1\r?$/m);
		const marker = "/api/data/v9.2/";
		const target = requestLine ? requestLine[1] : "";
		const innerPath = target.includes(marker) ? decodeURIComponent(target.slice(target.indexOf(marker) + marker.length)) : "";
		const queryRun = innerPath.match(/^(\w+)\?fetchXml=([\s\S]*)$/);
		console.log("[harness] $batch", requestLine ? `GET of ${target.length} characters` : "without a GET request");
		if (!queryRun) {
			return batchResponse(400, { error: { code: "0x0", message: "harness: the $batch stub answers only one Fetch XML GET with an absolute URL" } });
		}
		const { status, body } = queryRunBody(queryRun[1], queryRun[2], variant);
		return batchResponse(status, body);
	};
	const queryViews = {
		account: {
			system: [
				{
					id: guid(7001),
					name: "Active Accounts",
					queryType: 0,
					isDefault: true,
					fetchXml:
						'<fetch version="1.0" mapping="logical"><entity name="account"><attribute name="name" /><attribute name="accountnumber" /><attribute name="primarycontactid" /><order attribute="name" /><filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter></entity></fetch>',
				},
				{
					id: guid(7002),
					name: "Accounts in Consulting",
					queryType: 0,
					isDefault: false,
					fetchXml:
						'<fetch version="1.0" mapping="logical"><entity name="account"><attribute name="name" /><attribute name="revenue" /><filter type="and"><condition attribute="industrycode" operator="eq" value="4" /></filter></entity></fetch>',
				},
				{
					id: guid(7003),
					name: "Quick Find Active Accounts",
					queryType: 4,
					isDefault: false,
					fetchXml:
						'<fetch version="1.0" mapping="logical"><entity name="account"><attribute name="name" /><filter type="and"><condition attribute="statecode" operator="eq" value="0" /></filter><filter type="or" isquickfindfields="1"><condition attribute="name" operator="like" value="{0}" /><condition attribute="accountnumber" operator="like" value="{0}" /></filter></entity></fetch>',
				},
				{
					id: guid(7004),
					name: "Account Lookup View",
					queryType: 64,
					isDefault: false,
					fetchXml:
						'<fetch version="1.0" mapping="logical"><entity name="account"><attribute name="name" /><attribute name="accountnumber" /></entity></fetch>',
				},
			],
			personal: [
				{
					id: guid(7101),
					name: "My big accounts",
					queryType: 0,
					fetchXml:
						'<fetch version="1.0" mapping="logical"><entity name="account"><attribute name="name" /><attribute name="revenue" /><order attribute="revenue" descending="true" /><filter type="and"><condition attribute="revenue" operator="ge" value="100000" /></filter></entity></fetch>',
				},
				{
					id: guid(7102),
					name: "Accounts without a contact",
					queryType: 0,
					fetchXml:
						'<fetch version="1.0" mapping="logical"><entity name="account"><attribute name="name" /><filter type="and"><condition attribute="primarycontactid" operator="null" /></filter></entity></fetch>',
				},
			],
		},
	};
	const viewTableOf = (path) => path.match(/returnedtypecode eq '([^']+)'/)?.[1] ?? "";
	const savedQueryRecords = (logicalName) =>
		(queryViews[logicalName]?.system ?? []).map((view) => ({
			savedqueryid: view.id,
			name: view.name,
			fetchxml: view.fetchXml,
			querytype: view.queryType,
			isdefault: view.isDefault,
		}));
	const queryViewList = (logicalName) => ({
		views: [
			...(queryViews[logicalName]?.system ?? []).map((view) => ({ ...view, kind: "system" })),
			...(queryViews[logicalName]?.personal ?? []).map((view) => ({ ...view, kind: "personal", isDefault: false })),
		],
		personalViewsUnavailable: null,
	});
	const harnessNestedFetchXml = [
		'<fetch top="25">',
		'  <entity name="account">',
		'    <attribute name="name" />',
		'    <attribute name="revenue" />',
		'    <filter type="and">',
		'      <condition attribute="statecode" operator="eq" value="0" />',
		'      <filter type="or">',
		'        <condition attribute="industrycode" operator="eq" value="1" />',
		'        <condition attribute="name" operator="like" value="Contoso%" />',
		"      </filter>",
		"    </filter>",
		'    <link-entity name="contact" from="contactid" to="primarycontactid" link-type="outer" alias="pc">',
		'      <attribute name="fullname" />',
		"    </link-entity>",
		"  </entity>",
		"</fetch>",
	].join("\n");
	const harnessBatchFetchXml = () => {
		const ids = Array.from({ length: 600 }, (_, i) => (i % 30 === 0 ? guid(9000 + i / 30) : guid(20000 + i)));
		return [
			"<fetch>",
			'  <entity name="account">',
			'    <attribute name="name" />',
			'    <attribute name="accountnumber" />',
			'    <filter type="and">',
			'      <condition attribute="accountid" operator="in">',
			...ids.map((id) => `        <value>${id}</value>`),
			"      </condition>",
			"    </filter>",
			"  </entity>",
			"</fetch>",
		].join("\n");
	};

	const harnessFormAttributes = [
		{
			logicalName: "name",
			displayName: "Account Name",
			attributeType: "string",
			controls: [
				{
					name: "name",
					label: "Account Name",
					controlType: "standard",
					tab: "General",
					section: "Account Information",
					visible: true,
					disabled: false,
				},
			],
		},
		{
			logicalName: "telephone1",
			displayName: "Main Phone",
			attributeType: "string",
			controls: [
				{
					name: "telephone1",
					label: "Main Phone",
					controlType: "standard",
					tab: "General",
					section: "Account Information",
					visible: false,
					disabled: false,
				},
			],
		},
		{
			logicalName: "new_status",
			displayName: "Onboarding Status",
			attributeType: "optionset",
			controls: [
				{
					name: "new_status",
					label: "Onboarding Status",
					controlType: "optionset",
					tab: "Details",
					section: "Onboarding",
					visible: true,
					disabled: true,
				},
			],
		},
		{ logicalName: "new_creditlimit", displayName: "Credit Limit", attributeType: "money", controls: [] },
	];
	// Add ?dirty=1 to the harness URL to make the form report unsaved changes after a Record Columns save.
	const harnessRecord = {
		dirty: new URLSearchParams(location.search).has("dirty"),
		lastSave: null,
		values: {
			accountid: guid(960),
			name: "Contoso Ltd",
			telephone1: "555-0100",
			description: "Key partner for the northwest region.\nRenewals are handled by the partner team.",
			new_creditlimit: 5000,
			"new_creditlimit@OData.Community.Display.V1.FormattedValue": "$5,000.00",
			new_status: 100000001,
			"new_status@OData.Community.Display.V1.FormattedValue": "In Progress",
			industrycode: null,
			new_tags: "1,2",
			"new_tags@OData.Community.Display.V1.FormattedValue": "Key Account; Partner",
			new_renewaldate: "2026-01-31",
			"new_renewaldate@OData.Community.Display.V1.FormattedValue": "1/31/2026",
			new_lastcontacted: "2026-09-20T15:30:00Z",
			"new_lastcontacted@OData.Community.Display.V1.FormattedValue": "9/20/2026 8:30 AM",
			new_meetingslot: "2026-09-25T10:00:00Z",
			"new_meetingslot@OData.Community.Display.V1.FormattedValue": "9/25/2026 10:00 AM",
			createdon: "2026-01-01T09:30:00Z",
			"createdon@OData.Community.Display.V1.FormattedValue": "1/1/2026 1:30 AM",
			modifiedon: "2026-09-22T18:04:00Z",
			"modifiedon@OData.Community.Display.V1.FormattedValue": "9/22/2026 11:04 AM",
			_ownerid_value: "systemuser-1",
			"_ownerid_value@OData.Community.Display.V1.FormattedValue": "Jane Doe",
			"_ownerid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "systemuser",
			_parentaccountid_value: "account-2",
			"_parentaccountid_value@OData.Community.Display.V1.FormattedValue": "Fabrikam Inc",
			"_parentaccountid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "account",
			_primarycontactid_value: null,
			_new_customer_value: "contact-1",
			"_new_customer_value@OData.Community.Display.V1.FormattedValue": "Alex Johnson",
			"_new_customer_value@Microsoft.Dynamics.CRM.lookuplogicalname": "contact",
			donotemail: false,
			"donotemail@OData.Community.Display.V1.FormattedValue": "Allow",
			numberofemployees: 120,
			"numberofemployees@OData.Community.Display.V1.FormattedValue": "120",
			new_riskscore: 42,
			versionnumber: 99,
			processid: guid(980),
			entityimage: null,
			new_contract: null,
			...Object.fromEntries(
				Array.from({ length: 40 }, (_, index) => [
					`new_extra${String(index + 1).padStart(2, "0")}`,
					index % 3 === 0 ? `Extra value ${index + 1}` : null,
				])
			),
		},
	};
	const harnessOptionLabels = {
		new_status: { 100000000: "New", 100000001: "In Progress", 100000002: "Done" },
		industrycode: { 1: "Accounting", 2: "Agriculture and Non-petrol Natural Resource Extraction" },
		donotemail: { false: "Allow", true: "Do Not Allow" },
	};
	const harnessTagLabels = { 1: "Key Account", 2: "Partner" };
	const formatted = (key) => `${key}@OData.Community.Display.V1.FormattedValue`;
	const applyHarnessSave = (payload) => {
		if (payload.name === "FAIL") {
			throw new Error("Contoso.Plugins.AccountValidation: The account name FAIL is not allowed (harness)");
		}
		const values = harnessRecord.values;
		for (const [key, value] of Object.entries(payload)) {
			if (key.endsWith("@odata.bind")) {
				const navigation = key.slice(0, -"@odata.bind".length);
				const column = Object.keys(values)
					.map((candidate) => /^_(.+)_value$/.exec(candidate)?.[1])
					.find((candidate) => candidate && (navigation === candidate || navigation.startsWith(`${candidate}_`)));
				const valueKey = `_${column ?? navigation}_value`;
				delete values[formatted(valueKey)];
				delete values[`${valueKey}@Microsoft.Dynamics.CRM.lookuplogicalname`];
				if (value === null) {
					values[valueKey] = null;
					continue;
				}
				const [, entitySet, id] = /^\/(\w+)\((.+)\)$/.exec(value) ?? [];
				const entity = Object.values(entityInfos).find((info) => info.entitySetName === entitySet)?.logicalName ?? entitySet;
				const index = Number(String(id).split("-").pop()) - 1;
				values[valueKey] = id;
				values[formatted(valueKey)] = sampleRecords[entity]?.[index] ?? id;
				values[`${valueKey}@Microsoft.Dynamics.CRM.lookuplogicalname`] = entity;
				continue;
			}
			values[key] = value;
			delete values[formatted(key)];
			if (value !== null && harnessOptionLabels[key]) {
				values[formatted(key)] = harnessOptionLabels[key][value] ?? String(value);
			}
			if (value !== null && key === "new_tags") {
				values[formatted(key)] = String(value)
					.split(",")
					.map((tag) => harnessTagLabels[tag] ?? tag)
					.join("; ");
			}
		}
		values.modifiedon = new Date().toISOString();
		values.versionnumber += 1;
		harnessRecord.lastSave = payload;
		console.log("[harness] webapi.saveRecord", JSON.stringify(payload));
	};
	const responses = {
		"global.getPageContext": () => "model-driven-app",
		"global.showEnvironmentAlert": (args) => ({
			shown: !!args.alert?.enabled,
			reason: args.alert?.enabled ? "shown" : "disabled",
		}),
		"global.clearEnvironmentAlert": () => undefined,
		"transport.listEntities": () => transportEntities.map((entity) => ({ ...entity })),
		"codegen.getTableModel": ({ entityLogicalName }) => {
			const col = (o) => ({
				typeName: `${o.attributeType}Type`,
				attributeOf: null,
				isPrimaryId: false,
				isPrimaryName: false,
				isCustom: o.logicalName.startsWith("new_"),
				isLogical: false,
				isValidForCreate: true,
				isValidForUpdate: true,
				isValidForRead: true,
				requiredLevel: "None",
				maxLength: null,
				precision: null,
				dateTimeBehavior: null,
				dateTimeFormat: null,
				targets: [],
				optionSet: null,
				...o,
			});
			const name = entityLogicalName || "account";
			const title = name.charAt(0).toUpperCase() + name.slice(1);
			const status = {
				name: `new_${name}_new_status`,
				displayName: `new_${name}_new_status`,
				isGlobal: false,
				options: [
					{ value: 100000000, label: "New" },
					{ value: 100000001, label: "In Progress" },
					{ value: 100000002, label: "Done" },
				],
			};
			const industry = {
				name: "industrycode",
				displayName: "Industry",
				isGlobal: true,
				options: [
					{ value: 1, label: "Accounting" },
					{ value: 2, label: "Agriculture and Non-petrol Natural Resource Extraction" },
				],
			};
			return {
				logicalName: name,
				schemaName: title,
				displayName: title,
				displayCollectionName: `${title}s`,
				entitySetName: `${name}s`,
				primaryIdAttribute: `${name}id`,
				primaryNameAttribute: "name",
				isCustom: name.startsWith("new_"),
				columns: [
					col({
						logicalName: `${name}id`,
						schemaName: `${title}Id`,
						displayName: title,
						attributeType: "Uniqueidentifier",
						isPrimaryId: true,
						requiredLevel: "SystemRequired",
						isValidForUpdate: false,
					}),
					col({
						logicalName: "name",
						schemaName: "Name",
						displayName: `${title} Name`,
						attributeType: "String",
						isPrimaryName: true,
						requiredLevel: "ApplicationRequired",
						maxLength: 160,
					}),
					col({
						logicalName: "new_creditlimit",
						schemaName: "new_CreditLimit",
						displayName: "Credit Limit",
						attributeType: "Money",
						precision: 2,
					}),
					col({
						logicalName: "new_status",
						schemaName: "new_Status",
						displayName: "Onboarding Status",
						attributeType: "Picklist",
						optionSet: status,
					}),
					col({
						logicalName: "industrycode",
						schemaName: "IndustryCode",
						displayName: "Industry",
						attributeType: "Picklist",
						optionSet: industry,
					}),
					col({
						logicalName: "new_tags",
						schemaName: "new_Tags",
						displayName: "Tags",
						attributeType: "Virtual",
						typeName: "MultiSelectPicklistType",
						optionSet: {
							name: `new_${name}_new_tags`,
							displayName: `new_${name}_new_tags`,
							isGlobal: false,
							options: [
								{ value: 1, label: "Key Account" },
								{ value: 2, label: "Partner" },
							],
						},
					}),
					col({
						logicalName: "new_renewaldate",
						schemaName: "new_RenewalDate",
						displayName: "Renewal Date",
						attributeType: "DateTime",
						dateTimeBehavior: "DateOnly",
						dateTimeFormat: "DateOnly",
					}),
					col({
						logicalName: "createdon",
						schemaName: "CreatedOn",
						displayName: "Created On",
						attributeType: "DateTime",
						dateTimeBehavior: "UserLocal",
						dateTimeFormat: "DateAndTime",
						isValidForCreate: false,
						isValidForUpdate: false,
					}),
					col({
						logicalName: "ownerid",
						schemaName: "OwnerId",
						displayName: "Owner",
						attributeType: "Owner",
						requiredLevel: "SystemRequired",
						targets: [
							{ logicalName: "systemuser", navigationProperty: "ownerid", entitySetName: "systemusers" },
							{ logicalName: "team", navigationProperty: "ownerid", entitySetName: "teams" },
						],
					}),
					col({
						logicalName: "parentaccountid",
						schemaName: "ParentAccountId",
						displayName: "Parent Account",
						attributeType: "Lookup",
						targets: [{ logicalName: "account", navigationProperty: "parentaccountid", entitySetName: "accounts" }],
					}),
					col({
						logicalName: "parentaccountidname",
						schemaName: "ParentAccountIdName",
						displayName: "Parent Account",
						attributeType: "String",
						attributeOf: "parentaccountid",
						isLogical: true,
					}),
					col({
						logicalName: "telephone1",
						schemaName: "Telephone1",
						displayName: "Main Phone",
						attributeType: "String",
						maxLength: 50,
					}),
					col({
						logicalName: "description",
						schemaName: "Description",
						displayName: "Description",
						attributeType: "Memo",
						maxLength: 2000,
					}),
					col({
						logicalName: "primarycontactid",
						schemaName: "PrimaryContactId",
						displayName: "Primary Contact",
						attributeType: "Lookup",
						targets: [{ logicalName: "contact", navigationProperty: "primarycontactid", entitySetName: "contacts" }],
					}),
					col({
						logicalName: "new_customer",
						schemaName: "new_Customer",
						displayName: "Billing Customer",
						attributeType: "Customer",
						targets: [
							{ logicalName: "account", navigationProperty: "new_customer_account", entitySetName: "accounts" },
							{ logicalName: "contact", navigationProperty: "new_customer_contact", entitySetName: "contacts" },
						],
					}),
					col({
						logicalName: "donotemail",
						schemaName: "DoNotEMail",
						displayName: "Do not allow Emails",
						attributeType: "Boolean",
						optionSet: {
							name: `${name}_donotemail`,
							displayName: `${name}_donotemail`,
							isGlobal: false,
							options: [
								{ value: 0, label: "Allow" },
								{ value: 1, label: "Do Not Allow" },
							],
						},
					}),
					col({
						logicalName: "numberofemployees",
						schemaName: "NumberOfEmployees",
						displayName: "Number of Employees",
						attributeType: "Integer",
					}),
					col({
						logicalName: "new_riskscore",
						schemaName: "new_RiskScore",
						displayName: "Risk Score",
						attributeType: "Integer",
						isValidForCreate: false,
						isValidForUpdate: false,
					}),
					col({
						logicalName: "new_lastcontacted",
						schemaName: "new_LastContacted",
						displayName: "Last Contacted",
						attributeType: "DateTime",
						dateTimeBehavior: "UserLocal",
						dateTimeFormat: "DateAndTime",
					}),
					col({
						logicalName: "new_meetingslot",
						schemaName: "new_MeetingSlot",
						displayName: "Meeting Slot",
						attributeType: "DateTime",
						dateTimeBehavior: "TimeZoneIndependent",
						dateTimeFormat: "DateAndTime",
					}),
					col({
						logicalName: "modifiedon",
						schemaName: "ModifiedOn",
						displayName: "Modified On",
						attributeType: "DateTime",
						dateTimeBehavior: "UserLocal",
						dateTimeFormat: "DateAndTime",
						isValidForCreate: false,
						isValidForUpdate: false,
					}),
					col({
						logicalName: "processid",
						schemaName: "ProcessId",
						displayName: "Process",
						attributeType: "Uniqueidentifier",
						isCustom: false,
					}),
					col({
						logicalName: "entityimage",
						schemaName: "EntityImage",
						displayName: "Default Image",
						attributeType: "Virtual",
						typeName: "ImageType",
					}),
					col({
						logicalName: "new_contract",
						schemaName: "new_Contract",
						displayName: "Contract",
						attributeType: "Virtual",
						typeName: "FileType",
					}),
					...Array.from({ length: 40 }, (_, index) => {
						const number = String(index + 1).padStart(2, "0");
						return col({
							logicalName: `new_extra${number}`,
							schemaName: `new_Extra${number}`,
							displayName: `Extra Field ${number}`,
							attributeType: "String",
							maxLength: 100,
						});
					}),
					col({
						logicalName: "versionnumber",
						schemaName: "VersionNumber",
						displayName: "Version Number",
						attributeType: "BigInt",
						isValidForCreate: false,
						isValidForUpdate: false,
					}),
				],
			};
		},
		"codegen.getGlobalChoices": () => [
			{
				name: "budgetstatus",
				displayName: "Budget Status",
				isGlobal: true,
				tableLogicalName: null,
				columnLogicalName: null,
				options: [
					{ value: 0, label: "No Committed Budget" },
					{ value: 1, label: "May Buy" },
					{ value: 2, label: "Can Buy" },
					{ value: 3, label: "Will Buy" },
				],
			},
			{
				name: "industrycode",
				displayName: "Industry",
				isGlobal: true,
				tableLogicalName: null,
				columnLogicalName: null,
				options: [
					{ value: 1, label: "Accounting" },
					{ value: 2, label: "Agriculture and Non-petrol Natural Resource Extraction" },
				],
			},
		],
		"investigate.listTables": () => transportEntities.map((entity) => ({ ...entity })),
		"investigate.getTableColumns": (args) => ({
			info: transportEntities.find((entity) => entity.logicalName === args.entityLogicalName) ?? transportEntities[0],
			attributes: transportAttributes.map((attribute) => ({ ...attribute })),
		}),
		"investigate.getRecordCounts": (args) => ({
			counts: args.entityLogicalNames
				.map((name, index) => ({ entityLogicalName: name, count: (index + 1) * 1373 }))
				.sort((left, right) => right.count - left.count),
			missing: [],
		}),
		"investigate.getTableAutomation": (args) => ({
			entityLogicalName: args.entityLogicalName,
			items: [
				...pluginSteps
					.slice(0, 2)
					.map(toLegacyStep)
					.map((step) => ({
						id: step.id,
						name: step.name,
						kind: "plugin",
						messages: [step.messageName],
						stage: step.stage,
						stageLabel: { 10: "Pre-validation", 20: "Pre-operation", 40: "Post-operation" }[step.stage] ?? null,
						mode: step.mode === 1 ? "async" : "sync",
						rank: step.rank,
						enabled: step.enabled,
						isManaged: step.isManaged,
						filteringAttributes: step.filteringAttributes ? step.filteringAttributes.split(",") : [],
						owner: step.pluginTypeName,
						description: null,
					})),
				{
					id: guid(912),
					name: "Notify owner on status change",
					kind: "flow",
					messages: ["Update"],
					stage: null,
					stageLabel: null,
					mode: null,
					rank: null,
					enabled: true,
					isManaged: false,
					filteringAttributes: ["statuscode"],
					owner: null,
					description: null,
				},
				{
					id: guid(913),
					name: "Require credit limit",
					kind: "businessrule",
					messages: ["Create", "Update"],
					stage: null,
					stageLabel: null,
					mode: "sync",
					rank: 1,
					enabled: true,
					isManaged: false,
					filteringAttributes: [],
					owner: null,
					description: null,
				},
			],
			registrations: [
				{
					id: guid(914),
					name: "Notify owner on status change",
					entityName: args.entityLogicalName,
					message: "Update",
					filteringAttributes: "statuscode",
				},
			],
			registrationsUnavailable: null,
			recentRuns: [
				{
					id: guid(915),
					name: "Notify owner on status change",
					statusLabel: "Failed",
					failed: true,
					message: "The flow run timed out after 30 seconds",
					startedOn: "2026-09-05T09:12:00Z",
					completedOn: "2026-09-05T09:12:30Z",
				},
				{
					id: guid(916),
					name: "Rollup field calculation",
					statusLabel: "Succeeded",
					failed: false,
					message: null,
					startedOn: "2026-09-05T08:00:00Z",
					completedOn: "2026-09-05T08:00:04Z",
				},
			],
			runsUnavailable: null,
		}),
		"investigate.getRecordAccess": (args) => ({
			entityLogicalName: args.entityLogicalName,
			recordId: args.recordId,
			systemUserId: args.systemUserId,
			userName: "Jane Doe",
			userBusinessUnitName: "Contoso Europe",
			rights: ["ReadAccess", "AppendToAccess"],
			ownerId: guid(920),
			ownerName: "John Smith",
			ownerType: "systemuser",
			ownerIsCurrentUser: false,
			recordBusinessUnitName: "Contoso",
			roles: [
				{ id: "r1", name: "Salesperson", businessUnitName: "Contoso Europe", viaTeam: null },
				{ id: "r3", name: "Marketing Reader", businessUnitName: null, viaTeam: "EMEA Marketing" },
			],
			teams: [
				{ id: "t1", name: "EMEA Marketing", teamTypeLabel: "Owner", isDefault: false },
				{ id: "t2", name: "Contoso Europe", teamTypeLabel: "Owner", isDefault: true },
			],
			privileges: [
				{ name: "prvReadAccount", depthLabel: "Basic", inheritedFromTeam: false },
				{ name: "prvAppendToAccount", depthLabel: "Local", inheritedFromTeam: false },
			],
			shares: [],
			sharesUnavailable: null,
			privilegesUnavailable: null,
		}),
		"investigate.getRecordHistory": (args) => ({
			entityLogicalName: args.entityLogicalName,
			recordId: args.recordId,
			entries: [
				{
					id: guid(930),
					createdOn: "2026-09-04T14:22:11Z",
					userId: "u1",
					userName: "Jane Doe",
					actionLabel: "Update",
					operationLabel: "Update",
				},
				{
					id: guid(931),
					createdOn: "2026-08-30T08:01:00Z",
					userId: "u2",
					userName: "John Smith",
					actionLabel: "Assign",
					operationLabel: "Update",
				},
			],
			truncated: false,
			configuration: {
				organizationEnabled: true,
				tableEnabled: true,
				auditedColumns: 18,
				totalColumns: 74,
				unauditedLookups: ["primarycontactid", "transactioncurrencyid"],
			},
			unavailable: null,
		}),
		"investigate.getAuditDetail": (args) => ({
			auditId: args.auditId,
			detailType: "Column changes",
			changes: [
				{ attribute: "name", oldValue: "Contoso Ltd", newValue: "Contoso Limited" },
				{ attribute: "revenue", oldValue: "100000", newValue: "250000" },
				{ attribute: "description", oldValue: null, newValue: "Key account" },
			],
			note: null,
		}),
		"investigate.getSolutionLayers": (args) => ({
			componentId: args.componentId,
			solutionComponentName: args.solutionComponentName,
			componentName: "Account Main Form",
			layers: [
				{
					order: 1,
					solutionName: "Active",
					publisherName: "Contoso",
					isManaged: false,
					version: null,
					changedOn: "2026-09-01T10:00:00Z",
				},
				{
					order: 2,
					solutionName: "ContosoSales",
					publisherName: "Contoso",
					isManaged: true,
					version: "2.4.1.0",
					changedOn: "2026-07-14T10:00:00Z",
				},
				{
					order: 3,
					solutionName: "System",
					publisherName: "Microsoft",
					isManaged: true,
					version: "9.2.0.0",
					changedOn: null,
				},
			],
			hasUnmanagedLayer: true,
			unavailable: null,
		}),
		"investigate.getColumnUsage": (args) => ({
			entityLogicalName: args.entityLogicalName,
			attributeLogicalName: args.attributeLogicalName,
			attributeDisplayName: "Status Reason",
			dependents: [
				{ id: guid(940), componentType: 60, componentTypeLabel: "Form", name: "Account Main Form", parentName: null },
				{ id: guid(941), componentType: 26, componentTypeLabel: "View", name: "Active Accounts", parentName: null },
				{
					id: guid(942),
					componentType: 29,
					componentTypeLabel: "Process",
					name: "Require credit limit",
					parentName: null,
				},
			],
			dependentsUnavailable: null,
			flows: args.scanFlows ? [{ id: guid(943), name: "Notify owner on status change", enabled: true, isManaged: false }] : [],
			flowsScanned: args.scanFlows ? 37 : 0,
			flowsUnavailable: null,
			steps: [
				{
					id: guid(944),
					name: "Contoso: Post-operation of account",
					messageName: "Update",
					filteringAttributes: "statuscode,name",
				},
			],
			stepsUnavailable: null,
		}),
		"investigate.getTableMetadata": (args) => ({
			logicalName: args.entityLogicalName,
			schemaName: "Account",
			displayName: "Account",
			collectionDisplayName: "Accounts",
			entitySetName: "accounts",
			primaryIdAttribute: "accountid",
			primaryNameAttribute: "name",
			objectTypeCode: 1,
			ownershipType: "UserOwned",
			isManaged: true,
			isCustomEntity: false,
			isAuditEnabled: true,
			changeTrackingEnabled: true,
			isActivity: false,
			isQuickCreateEnabled: true,
			isValidForAdvancedFind: true,
			hasNotes: true,
			hasActivities: true,
			attributeCount: 174,
			keys: [
				{
					logicalName: "contoso_accountnumberkey",
					displayName: "Account Number Key",
					attributes: ["accountnumber"],
					statusLabel: "Active",
				},
			],
			relationships: [
				{
					schemaName: "account_primary_contact",
					kind: "N:1",
					relatedEntity: "contact",
					navigationProperty: "primarycontactid",
					referencingAttribute: "primarycontactid",
					intersectEntity: null,
				},
				{
					schemaName: "account_parent_account",
					kind: "1:N",
					relatedEntity: "account",
					navigationProperty: "Referencedaccount_parent_account",
					referencingAttribute: "parentaccountid",
					intersectEntity: null,
				},
				{
					schemaName: "accountleads_association",
					kind: "N:N",
					relatedEntity: "lead",
					navigationProperty: "accountleads_association",
					referencingAttribute: null,
					intersectEntity: "accountleads",
				},
			],
		}),
		"forms.getFormDiagnostics": () => ({
			formId: guid(950),
			formName: "Account",
			entityLogicalName: "account",
			libraries: [
				{ name: "contoso_/js/account.js", order: 1, webResourceId: guid(701) },
				{ name: "contoso_/js/shared.js", order: 2, webResourceId: guid(702) },
				{ name: "contoso_/js/validation.js", order: 3, webResourceId: guid(703) },
				{ name: "contoso_/js/removed.js", order: 4, webResourceId: null },
			],
			handlers: [
				{
					event: "onload",
					target: null,
					library: "contoso_/js/account.js",
					functionName: "Contoso.Account.onLoad",
					enabled: true,
					passExecutionContext: true,
					parameters: null,
					order: 1,
				},
				{
					event: "onchange",
					target: "statuscode",
					library: "contoso_/js/account.js",
					functionName: "Contoso.Account.onStatusChange",
					enabled: true,
					passExecutionContext: true,
					parameters: null,
					order: 1,
				},
				{
					event: "onsave",
					target: null,
					library: "contoso_/js/shared.js",
					functionName: "Contoso.Shared.validate",
					enabled: false,
					passExecutionContext: false,
					parameters: "42",
					order: 1,
				},
			],
			controls: [
				{
					name: "name",
					label: "Account Name",
					controlType: "standard",
					tab: "General",
					section: "Summary",
					visible: true,
					disabled: false,
					requiredLevel: "required",
					hasValue: true,
				},
				{
					name: "creditlimit",
					label: "Credit Limit",
					controlType: "standard",
					tab: "General",
					section: "Billing",
					visible: false,
					disabled: false,
					requiredLevel: "required",
					hasValue: false,
				},
				{
					name: "accountnumber",
					label: "Account Number",
					controlType: "standard",
					tab: "General",
					section: "Summary",
					visible: true,
					disabled: true,
					requiredLevel: "none",
					hasValue: true,
				},
			],
			businessRules: [{ id: guid(951), name: "Require credit limit", enabled: true, scopeLabel: "Organization" }],
			businessRulesUnavailable: null,
			formXmlUnavailable: null,
		}),
		"utilities.getFormAttributes": () => harnessFormAttributes,
		"utilities.getDirtyColumns": () => {
			const controlsOf = (logicalName) => harnessFormAttributes.find((candidate) => candidate.logicalName === logicalName)?.controls ?? [];
			const column = (logicalName, displayName, attributeType, requiredLevel, submitMode, value) => ({
				logicalName,
				displayName,
				attributeType,
				requiredLevel,
				submitMode,
				value,
				onForm: controlsOf(logicalName).length > 0,
				controls: controlsOf(logicalName),
			});
			return {
				entityLogicalName: "account",
				recordId: guid(960),
				isNew: false,
				total: 38,
				columns: [
					column("name", "Account Name", "string", "required", "dirty", "Contoso Ltd (Renamed)"),
					column("telephone1", "Main Phone", "string", "none", "dirty", "+1 425 555 0100"),
					column("new_status", "Onboarding Status", "optionset", "none", "never", "Completed (100000002)"),
					column("new_creditlimit", "Credit Limit", "money", "none", "always", "7500"),
				],
			};
		},
		"utilities.revealFormColumn": ({ logicalName, show }) => {
			const attribute = harnessFormAttributes.find((candidate) => candidate.logicalName === logicalName);
			if (!attribute) {
				return {
					logicalName,
					displayName: logicalName,
					attributeType: "",
					requiredLevel: "none",
					value: null,
					onForm: false,
					controls: [],
				};
			}
			console.log("[harness] revealFormColumn", logicalName, show);
			return {
				...attribute,
				requiredLevel: logicalName === "name" ? "required" : "none",
				value: logicalName === "name" ? "Contoso Ltd" : logicalName === "new_status" ? "In Progress (100000001)" : null,
				onForm: attribute.controls.length > 0,
				controls: attribute.controls.map((control) => ({ ...control, visible: show || control.visible })),
			};
		},
		"utilities.getRecordPayloadSource": () => ({
			entityLogicalName: "account",
			recordId: guid(960),
			values: {
				accountid: guid(960),
				name: "Contoso Ltd",
				new_creditlimit: 5000,
				"new_creditlimit@OData.Community.Display.V1.FormattedValue": "$5,000.00",
				new_status: 100000001,
				new_tags: "1,2",
				new_renewaldate: "2026-01-31",
				createdon: "2026-01-01T00:00:00Z",
				_parentaccountid_value: guid(961),
				"_parentaccountid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "account",
				_ownerid_value: guid(301),
				"_ownerid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "systemuser",
				numberofemployees: 120,
				versionnumber: 99,
			},
		}),
		"utilities.navigateToRecord": (args) => {
			pageTarget.recordId = args.recordId;
			pageTarget.viewId = null;
			console.log("[harness] utilities.navigateToRecord", args.entityLogicalName, args.recordId);
		},
		"utilities.getPageTarget": () => ({
			kind: pageTarget.viewId ? "view" : "form",
			entityLogicalName: pageTarget.entityLogicalName,
			recordId: pageTarget.recordId ?? guid(960),
			formId: pageTarget.formId ?? guid(950),
			formName: "Account",
			viewId: pageTarget.viewId,
		}),
		"utilities.restoreFormState": (args) => ({ restored: args.snapshot.controls.length }),
		"utilities.getSessionSnapshot": () => ({
			user: {
				id: guid(970),
				name: "Jane Doe",
				businessUnitId: null,
				businessUnitName: "Contoso Europe",
				roles: ["Salesperson", "Environment Maker"],
				teams: ["EMEA Marketing", "Contoso Europe"],
			},
			organization: {
				version: "9.2.26094.00185",
				isAuditEnabled: true,
				pluginTraceLogSetting: "Exception",
				isDuplicateDetectionEnabled: false,
				backgroundProcessingDisabled: true,
			},
			app: { id: guid(971), name: "Sales Hub", uniqueName: "msdynce_saleshub" },
			page: {
				kind: "form",
				entityLogicalName: "account",
				recordId: guid(960),
				formId: guid(950),
				formName: "Account",
			},
			client: {
				client: "Web",
				formFactor: "1",
				languageId: 1033,
				timeZone: "0",
				baseCurrency: "US Dollar",
			},
			warnings: [],
		}),
		"query.listTables": () => queryTableSummaries(),
		"query.getTable": ({ logicalName }) => toQueryTable(logicalName),
		"query.runQuery": ({ entitySetName, fetchXml }) => toQueryRunResult(queryRunBody(entitySetName, fetchXml)),
		"query.listViews": ({ logicalName }) => queryViewList(logicalName),
		"transport.listViews": () => transportViews.map((view) => ({ ...view })),
		"transport.getEntityMetadata": (args) => ({
			info: transportEntities.find((entity) => entity.logicalName === args.logicalName) ?? transportEntities[0],
			attributes: transportAttributes.map((attribute) => ({ ...attribute })),
		}),
		"transport.retrievePage": (args) =>
			args.nextLink ? { rows: transportRows.slice(100), nextLink: null } : { rows: transportRows.slice(0, 100), nextLink: transportPageLink },
		"global.getSolutions": () => [
			{ id: "fd140aaf-4df4-11dd-bd17-0019b9312238", name: "Default Solution", uniqueName: "Default", publisherPrefix: "new" },
			{ id: "s2", name: "Contoso Core", uniqueName: "ContosoCore", publisherPrefix: "contoso" },
			{ id: "s3", name: "Contoso Field Service", uniqueName: "ContosoFieldService", publisherPrefix: "cfs" },
		],
		"settings.getEnvironmentDetails": () => ({
			environmentName: "org12345",
			environmentId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
			environmentType: "Commercial",
			modelDrivenAppUrl: "https://org12345.crm.dynamics.com/",
			powerPagesUrl: "https://org12345.powerappsportals.com/",
			geographicalRegion: "NA",
			organizationId: "99999999-9999-4999-8999-999999999999",
			tenantId: "77777777-7777-4777-8777-777777777777",
			blockedAttachments: "exe;bat;com",
			baseCurrency: "US Dollar",
		}),
		"utilities.refreshCommandBar": () => undefined,
		"utilities.generateFetchXml": () => [
			{
				name: "View as displayed: Active Accounts",
				fetchXml:
					'<fetch><entity name="account"><attribute name="accountid" /><attribute name="name" /><attribute name="telephone1" /><attribute name="revenue" /><attribute name="ownerid" /><link-entity name="contact" from="parentcustomerid" to="accountid"><attribute name="fullname" /></link-entity></entity></fetch>',
			},
			{
				name: "Current Record (account)",
				fetchXml:
					'<fetch><entity name="account"><attribute name="accountid" /><filter type="and"><condition attribute="accountid" operator="eq" value="abc" /></filter></entity></fetch>',
			},
			{
				name: "Contacts (contact_customer_accounts)",
				fetchXml: "<fetch version='1.0'><entity name='contact'><attribute name='fullname' /><order attribute='fullname' /></entity></fetch>",
			},
			{
				name: "Active Accounts in Accounting or named Contoso",
				fetchXml: harnessNestedFetchXml.replace(/\n\s*/g, ""),
			},
		],
		"utilities.generateUrls": () => ({
			appUrl: "https://org12345.crm.dynamics.com/main.aspx?appid=1",
			urls: [
				{
					name: "Current Record/View",
					url: "https://org12345.crm.dynamics.com/main.aspx?appid=1&pagetype=entityrecord&etn=account&id=abc",
				},
				{
					name: "Primary Contact (contact)",
					url: "https://org12345.crm.dynamics.com/main.aspx?appid=1&pagetype=entityrecord&etn=contact&id=def",
				},
			],
		}),
		"utilities.getWebApiUrl": () => "https://org12345.crm.dynamics.com/api/data/v9.2/",
		"utilities.toggleControlLogicalNames": () => ({ mode: "logical" }),
		"utilities.enableAdminMode": () => {
			const controls = [
				{ name: "name", label: "Account Name", visible: true, disabled: false, requiredLevel: "required" },
				{ name: "creditlimit", label: "Credit Limit", visible: false, disabled: false, requiredLevel: "required" },
				{ name: "accountnumber", label: "Account Number", visible: true, disabled: true, requiredLevel: "none" },
				{ name: "websiteurl", label: "Website", visible: true, disabled: false, requiredLevel: "none" },
				{ name: "ownerid", label: "Owner", visible: true, disabled: true, requiredLevel: "required" },
				{ name: "eyfrcc_shortname", label: "Short Name", visible: false, disabled: true, requiredLevel: "required" },
				{ name: "industrycode", label: "Industry", visible: true, disabled: false, requiredLevel: "recommended" },
			];
			return {
				total: controls.length,
				hidden: controls.filter((control) => !control.visible),
				disabled: controls.filter((control) => control.disabled),
				required: controls.filter((control) => control.requiredLevel === "required"),
				snapshot: { entityLogicalName: "account", formId: "form-1", controls },
			};
		},
		"utilities.getControlDetails": () => ({ entityName: "account", controlType: "form/edit", id: "form-1" }),
		"formPresets.captureFormValues": () => ({
			name: "Contoso",
			telephone1: "555-0100",
			revenue: 1000,
			primarycontactid: [{ id: "x", entityType: "contact", name: "Jane" }],
		}),
		"formPresets.applyFormValues": (args) => ({
			applied: Object.keys(args.fields).length - 1,
			skipped: [Object.keys(args.fields)[0]],
		}),
		"webapi.getRecordValues": () => {
			const recordId = pageTarget.recordId ?? guid(960);
			const values =
				recordId === guid(960)
					? { ...harnessRecord.values }
					: { ...harnessRecord.values, accountid: recordId, name: "Northwind Traders", telephone1: "555-0199", versionnumber: 12 };
			return { entityName: pageTarget.entityLogicalName, recordId, values };
		},
		"webapi.getFormState": () => ({ recordId: pageTarget.recordId ?? guid(960), isDirty: harnessRecord.dirty }),
		"webapi.saveRecord": (args) => applyHarnessSave(args.payload),
		"webapi.refreshForm": () => {
			harnessRecord.dirty = false;
			console.log("[harness] webapi.refreshForm");
		},
		"forms.getForms": () => [
			{
				id: "form-1",
				name: "Account",
				type: 2,
				typeLabel: "Main",
				isManaged: false,
				isCustomizable: true,
				isActive: true,
			},
			{
				id: "form-2",
				name: "Account for Interactive experience",
				type: 12,
				typeLabel: "Main Interactive",
				isManaged: true,
				isCustomizable: true,
				isActive: true,
			},
			{
				id: "form-3",
				name: "Account Quick Create",
				type: 7,
				typeLabel: "Quick Create",
				isManaged: true,
				isCustomizable: false,
				isActive: false,
			},
		],
		"forms.getFormXml": (args) =>
			`<form><tabs><tab name="SUMMARY_TAB" id="{form-${args.formId}}" IsUserDefined="0" expanded="true"><labels><label description="Summary" languagecode="1033" /></labels><columns><column width="100%"><sections><section name="ACCOUNT_INFORMATION" showlabel="true" columns="11"><labels><label description="ACCOUNT INFORMATION" languagecode="1033" /></labels><rows><row><cell id="{c1}"><labels><label description="Account Name" languagecode="1033" /></labels><control id="name" classid="{4273EDBD-AC1D-40d3-9FB2-095C621B552D}" datafieldname="name" disabled="false" /></cell></row><row><cell id="{c2}"><labels><label description="Phone" languagecode="1033" /></labels><control id="telephone1" classid="{4273EDBD-AC1D-40d3-9FB2-095C621B552D}" datafieldname="telephone1" disabled="false" /></cell></row></rows></section></sections></column></columns></tab></tabs><header id="{h1}" celllabelposition="Top" columns="111" labelwidth="115" /></form>`,
		"forms.updateFormXml": () => undefined,
		"traces.query": (query) =>
			traceSamples
				.filter(
					(log) =>
						(!query.exceptionsOnly || log.exceptionDetails) &&
						(!query.correlationId || log.correlationId === query.correlationId.toLowerCase()) &&
						(!query.typeName || log.typeName.toLowerCase().includes(query.typeName.toLowerCase())) &&
						(!query.messageName || log.messageName.toLowerCase().includes(query.messageName.toLowerCase())) &&
						(!query.primaryEntity || log.primaryEntity.toLowerCase().includes(query.primaryEntity.toLowerCase()))
				)
				.slice(0, query.top),
		"traces.delete": (args) => ({ deleted: args.ids.length }),
		"traces.getSetting": () => 2,
		"traces.setSetting": () => undefined,
		"webapi.getEntityInfo": (args) =>
			entityInfos[args.logicalName] ?? {
				logicalName: args.logicalName,
				displayName: args.logicalName,
				entitySetName: `${args.logicalName}s`,
				primaryIdAttribute: `${args.logicalName}id`,
				primaryNameAttribute: "name",
			},
		"webapi.searchRecords": (args) => searchRecords(args.entityLogicalName, args.query, args.top),
		"webapi.executeFetchXml": () =>
			Array.from({ length: 120 }, (_, i) => ({
				"@odata.etag": 'W/"1"',
				accountid: `id-${i}`,
				name: `Account ${i}`,
				telephone1: `555-01${String(i).padStart(2, "0")}`,
				revenue: i * 100,
				"revenue@OData.Community.Display.V1.FormattedValue": `$${i * 100}.00`,
				_ownerid_value: "u1",
				"_ownerid_value@OData.Community.Display.V1.FormattedValue": i % 3 === 0 ? "Jane Doe" : "John Smith",
				statecode: i % 2,
				"statecode@OData.Community.Display.V1.FormattedValue": i % 2 === 0 ? "Active" : "Inactive",
			})),
		"schema.findAttributeAcrossTables": (args) => {
			const name = (args.logicalName || "").toLowerCase();
			if (!name.startsWith("new_")) {
				return [];
			}
			return [
				{
					tableLogicalName: "account",
					tableDisplayName: "Account",
					columnLogicalName: name,
					attributeType: "String",
					label: "Region",
					description: "Sales region",
					requiredLevel: "None",
					isManaged: false,
					isCustomizable: true,
					metadataId: guid(801),
				},
				{
					tableLogicalName: "contact",
					tableDisplayName: "Contact",
					columnLogicalName: name,
					attributeType: "String",
					label: "Area",
					description: "",
					requiredLevel: "Recommended",
					isManaged: false,
					isCustomizable: true,
					metadataId: guid(802),
				},
				{
					tableLogicalName: "incident",
					tableDisplayName: "Case",
					columnLogicalName: name,
					attributeType: "String",
					label: "Region",
					description: "Sales region",
					requiredLevel: "None",
					isManaged: true,
					isCustomizable: true,
					metadataId: guid(803),
				},
				{
					tableLogicalName: "lead",
					tableDisplayName: "Lead",
					columnLogicalName: name,
					attributeType: "Memo",
					label: "Region notes",
					description: "",
					requiredLevel: "None",
					isManaged: true,
					isCustomizable: false,
					metadataId: guid(804),
				},
			];
		},
		"schema.readAttributeDetails": (args) => ({
			maxLength: args.attributeType === "Memo" ? 2000 : 100,
			minValue: null,
			maxValue: null,
			precision: null,
		}),
		"schema.updateAttribute": (args) => {
			if (args.tableLogicalName === "contact") {
				throw new Error("The Contact table is locked by another publisher");
			}
			console.log("[harness] schema.updateAttribute", args.tableLogicalName, args.columnLogicalName);
		},
		"schema.listPolymorphicLookups": (args) =>
			args.tableLogicalName === "account"
				? [
						{
							columnLogicalName: "contoso_relatedto",
							label: "Related To",
							tableLogicalName: "account",
							targets: [
								{ tableLogicalName: "contact", relationshipSchemaName: "contact_account_contoso_RelatedTo", relationshipId: guid(901) },
								{ tableLogicalName: "lead", relationshipSchemaName: "lead_account_contoso_RelatedTo", relationshipId: guid(902) },
							],
						},
						{
							columnLogicalName: "contoso_regardingid",
							label: "Regarding",
							tableLogicalName: "account",
							targets: [
								"account",
								"appointment",
								"campaign",
								"competitor",
								"contact",
								"contract",
								"email",
								"incident",
								"invoice",
								"lead",
								"opportunity",
								"phonecall",
								"product",
								"quote",
								"salesorder",
								"systemuser",
								"task",
								"team",
							].map((table, index) => ({
								tableLogicalName: table,
								relationshipSchemaName: `${table}_account_contoso_RegardingId`,
								relationshipId: guid(920 + index),
							})),
						},
					]
				: [],
		"schema.createPolymorphicLookup": (args) =>
			console.log("[harness] schema.createPolymorphicLookup", args.columnSchemaName, args.targetTableLogicalNames.join(", ")),
		"schema.addPolymorphicTarget": (args) => console.log("[harness] schema.addPolymorphicTarget", args.targetTableLogicalName),
		"schema.removePolymorphicTarget": (args) => console.log("[harness] schema.removePolymorphicTarget", args.relationshipId),
		"schema.publishTables": (args) => console.log("[harness] schema.publishTables", args.logicalNames.join(", ")),
		"security.getCurrentUser": () => ({ userId: "u1", userName: "Jane Doe", roleIds: ["r1", "r3"] }),
		"security.getSecurityRoles": () => roles,
		"security.getBusinessUnits": () => [
			{ id: "bu1", name: "Contoso" },
			{ id: "bu2", name: "Contoso Europe" },
			{ id: "bu3", name: "Contoso Asia" },
		],
		"security.getRolePrivileges": (args) => rolePrivilegeFixtures(args.roleIds),
		"security.addPrivilegesRole": (args) => {
			if (args.roleId === "r3") {
				throw new Error("System Administrator privileges cannot be changed");
			}
			console.log("[harness] security.addPrivilegesRole", args.roleId, args.privileges.length);
		},
		"security.searchSystemUsers": (args) => [
			{ id: "u1", fullName: "Jane Doe", azureAdObjectId: guid(501), domainName: "jane@contoso.com", isDisabled: false },
			{ id: "u2", fullName: `John ${args.query}`, azureAdObjectId: null, domainName: "john@contoso.com", isDisabled: true },
			...Array.from({ length: 10 }, (_, index) => ({
				id: `u${index + 3}`,
				fullName: `Contoso User ${index + 3}`,
				azureAdObjectId: guid(510 + index),
				domainName: `user${index + 3}@contoso.com`,
				isDisabled: false,
			})),
		],
		"security.listSystemUsers": () => [
			{ id: "u1", fullName: "Jane Doe", azureAdObjectId: guid(501), domainName: "jane@contoso.com", isDisabled: false },
			{ id: "u2", fullName: "John Smith", azureAdObjectId: null, domainName: "john@contoso.com", isDisabled: false },
			...Array.from({ length: 40 }, (_, index) => ({
				id: `u${index + 3}`,
				fullName: `${["Alice", "Bob", "Carol", "Dan"][index % 4]} ${["Adams", "Brown", "Clark", "Diaz"][Math.floor(index / 4) % 4]} ${index + 3}`,
				azureAdObjectId: guid(510 + index),
				domainName: `user${index + 3}@contoso.com`,
				isDisabled: false,
			})),
		],
		"security.getUserSecurityRoles": (args) =>
			args.systemUserId === "u1" ? roles.filter((r) => ["r1", "r3"].includes(r.id)) : roles.filter((r) => r.id === "r1"),
		"security.getSystemUserRoles": (args) => {
			const held = (ids, viaTeam) => roles.filter((r) => ids.includes(r.id)).map((r) => ({ ...r, viaTeam }));
			const fieldSales = held(["r7"], "Field Sales");
			if (args.systemUserId === "u1") {
				return [...held(["r1", "r3", "r5"], null), ...fieldSales];
			}
			if (args.systemUserId === "u3") {
				return [...fieldSales, ...held(["r8"], "Technicians")];
			}
			return [];
		},
		"security.applySecurityRoleChanges": () => undefined,
		"environmentVariables.getDefinitions": () => environmentVariables.map((variable) => ({ ...variable })),
		"environmentVariables.setValue": (args) => {
			const variable = environmentVariables.find((candidate) => candidate.id === args.definitionId);
			if (variable) {
				variable.currentValue = args.value;
				variable.valueId = variable.valueId ?? guid(870);
			}
			return { valueId: variable?.valueId ?? guid(870) };
		},
		"environmentVariables.clearValue": (args) => {
			const variable = environmentVariables.find((candidate) => candidate.valueId === args.valueId);
			if (variable) {
				variable.currentValue = null;
				variable.valueId = null;
			}
			return undefined;
		},
		"pluginSteps.getSteps": () => pluginSteps.map(toLegacyStep),
		"pluginSteps.get": (args) => {
			const step = pluginSteps.find((candidate) => candidate.id === args.id);
			return step ? toLegacyStep(step) : null;
		},
		"pluginSteps.setState": (args) => {
			args.ids.forEach((id) => {
				const step = pluginSteps.find((candidate) => candidate.id === id);
				if (step) {
					step.enabled = args.enabled;
				}
			});
			return { updated: args.ids.length, failed: [] };
		},
		"pluginPackages.list": () => composePackages(),
		"pluginPackages.get": (args) => composePackages().find((pkg) => pkg.id === args.id) ?? null,
		"pluginPackages.update": (args) => {
			const pkg = pluginPackages.find((candidate) => candidate.id === args.id);
			if (pkg) {
				recordUpload(pkg, args.content.length);
			}
			return { id: args.id };
		},
		"pluginPackages.getLayers": (args) => {
			const pkg = pluginPackages.find((candidate) => candidate.id === args.id);
			return {
				componentId: args.id,
				solutionComponentName: "PluginPackage",
				componentName: pkg ? pkg.name : null,
				layers: pkg ? pkg.layers.map((layer) => ({ ...layer })) : [],
				hasUnmanagedLayer: pkg ? pkg.layers.some((layer) => !layer.isManaged) : false,
				unavailable: null,
			};
		},
		"pluginRegistration.getRegistration": () => composeRegistration(),
		"pluginRegistration.getStep": (args) => {
			const step = pluginSteps.find((candidate) => candidate.id === args.id);
			return step ? { ...toRegistrationStep(step), secureConfiguration: toSecureConfiguration(step) } : null;
		},
		"pluginRegistration.getLayers": (args) => {
			const component = registrationLayers(args.id, args.componentName);
			const layers = component ? component.layers.map((layer) => ({ ...layer })) : [];
			return {
				componentId: args.id,
				solutionComponentName: args.componentName,
				componentName: component ? component.name : null,
				layers,
				hasUnmanagedLayer: layers.some((layer) => !layer.isManaged),
				unavailable: null,
			};
		},
		"pluginRegistration.listMessages": () => listStepMessages(),
		"pluginRegistration.listMessagesForTable": (args) => listMessagesForTable(String(args.table).trim().toLowerCase()),
		"pluginRegistration.listTablesForMessage": (args) => listTablesForMessage(String(args.messageId).toLowerCase()),
		"pluginRegistration.createStep": (args) => {
			const body = stepCreateBody(args);
			logWrite("POST", "sdkmessageprocessingsteps", body);
			const created = createSeededStep(body, solutionHeaderFor(args.solution));
			orThrow(created.refusal);
			return { id: created.step.id };
		},
		"pluginRegistration.updateStep": (args) => {
			const body = stepPatchBody(args.changes);
			logWrite("PATCH", `sdkmessageprocessingsteps(${args.id})`, body);
			orThrow(patchSeededStep(args.id, body));
		},
		"pluginRegistration.deleteStep": (args) => {
			logWrite("DELETE", `sdkmessageprocessingsteps(${args.id})`);
			const secureConfigurationId = seededStep(args.id)?.secureConfiguration?.id;
			orThrow(deleteSeededStep(args.id));
			if (secureConfigurationId) {
				logWrite("DELETE", `sdkmessageprocessingstepsecureconfigs(${secureConfigurationId})`);
			}
			const refusal = secureConfigurationId ? deleteSecureConfigurationRow(secureConfigurationId) : null;
			return { secureConfigurationFailure: refusal ? refusal.message : null };
		},
		"pluginRegistration.registerPackage": (args) => {
			const body = { name: args.name, uniquename: args.name, version: args.version, content: args.content };
			logPackageCreate("pluginpackages?$select=pluginpackageid", body);
			const created = createSeededPackage(body, solutionHeaderFor(args.solution));
			orThrow(created.refusal);
			return { id: created.package.id };
		},
		"pluginRegistration.updatePackage": (args) => updateSeededBuild("package", args),
		"pluginRegistration.updateAssembly": (args) => updateSeededBuild("assembly", args),
		"pluginRegistration.deletePackage": (args) => unregisterSeededParent("package", "pluginpackages", args.id),
		"pluginRegistration.deleteAssembly": (args) => unregisterSeededParent("assembly", "pluginassemblies", args.id),
		"pluginRegistration.deletePluginType": (args) => unregisterSeededParent("pluginType", "plugintypes", args.id),
		"pluginRegistration.createSecureConfiguration": (args) => {
			if (args.stepId === null) {
				logWrite("POST", "sdkmessageprocessingstepsecureconfigs", { secureconfig: args.value });
				return { id: createSecureConfigurationRow(args.value).id };
			}
			const step = seededStep(args.stepId);
			if (!step) {
				orThrow(stepNotFound(args.stepId));
			}
			const row = createSecureConfigurationRow(args.value);
			const body = { [SECURE_CONFIGURATION_BIND]: `/sdkmessageprocessingstepsecureconfigs(${row.id})` };
			logWrite("POST", "sdkmessageprocessingstepsecureconfigs", { secureconfig: args.value });
			logWrite("PATCH", `sdkmessageprocessingsteps(${args.stepId})`, body);
			const refusal = patchSeededStep(args.stepId, body);
			if (refusal) {
				deleteSecureConfigurationRow(row.id);
			}
			orThrow(refusal);
			return { id: row.id };
		},
		"pluginRegistration.updateSecureConfiguration": (args) => {
			logWrite("PATCH", `sdkmessageprocessingstepsecureconfigs(${args.id})`, { secureconfig: args.value });
			orThrow(writeSecureConfigurationRow(args.id, args.value));
		},
		"pluginRegistration.deleteSecureConfiguration": (args) => {
			if (args.stepId !== null) {
				const body = { [SECURE_CONFIGURATION_BIND]: null };
				logWrite("PATCH", `sdkmessageprocessingsteps(${args.stepId})`, body);
				orThrow(patchSeededStep(args.stepId, body));
			}
			logWrite("DELETE", `sdkmessageprocessingstepsecureconfigs(${args.id})`);
			orThrow(deleteSecureConfigurationRow(args.id));
		},
		"pluginRegistration.createImage": (args) => {
			const body = imageCreateBody(args);
			logWrite("POST", "sdkmessageprocessingstepimages", body);
			const created = createSeededImage(body, solutionHeaderFor(args.solution));
			orThrow(created.refusal);
			return { id: created.image.id };
		},
		"pluginRegistration.updateImage": (args) => {
			const body = imagePatchBody(args.changes);
			logWrite("PATCH", `sdkmessageprocessingstepimages(${args.id})`, body);
			orThrow(patchSeededImage(args.id, body));
		},
		"pluginRegistration.deleteImage": (args) => {
			logWrite("DELETE", `sdkmessageprocessingstepimages(${args.id})`);
			orThrow(deleteSeededImage(args.id));
		},
		"pluginRegistration.listSolutions": () => {
			orThrow(SOLUTIONS_REFUSAL);
			return listRegistrationSolutions();
		},
		"pluginRegistration.getStepSolutions": (args) => listStepSolutions(String(args.id).toLowerCase()),
		"pluginRegistration.addStepToSolution": (args) => {
			const body = addStepToSolutionBody(args);
			logWrite("POST", "AddSolutionComponent", body);
			orThrow(addSeededStepToSolution(body));
		},
		"pluginRegistration.setStepState": (args) => {
			const failed = [];
			args.ids.forEach((id) => {
				console.log("[harness] PATCH", `sdkmessageprocessingsteps(${id})`, JSON.stringify(STEP_STATE_BODIES[args.enabled ? "enabled" : "disabled"]));
				const refusal = setSeededStepState(id, args.enabled);
				if (refusal) {
					failed.push({ id, message: refusal.message });
				}
			});
			return { updated: args.ids.length - failed.length, failed };
		},
	};

	const traceTypes = ["Contoso.Plugins.AccountPreCreate", "Contoso.Plugins.ContactPostUpdate", "Contoso.Workflows.SendNotification"];
	const traceMessages = ["Create", "Update", "Retrieve", "Delete"];
	const traceEntities = ["account", "contact", "opportunity"];
	const traceSamples = Array.from({ length: 60 }, (_, i) => {
		const correlation = guid(1000 + Math.floor(i / 3));
		const target = guid(5000 + i);
		const failed = i % 7 === 0;
		const started = new Date(Date.now() - i * 90000);
		return {
			id: guid(2000 + i),
			createdOn: started.toISOString(),
			typeName: traceTypes[i % 3],
			messageName: traceMessages[i % 4],
			primaryEntity: traceEntities[i % 3],
			operationType: i % 3 === 2 ? 2 : 1,
			mode: i % 5 === 0 ? 1 : 0,
			depth: (i % 3) + 1,
			correlationId: correlation,
			requestId: guid(3000 + i),
			pluginStepId: guid(4000 + (i % 6)),
			executionStart: started.toISOString(),
			executionDurationMs: 40 + ((i * 37) % 900),
			constructorDurationMs: 2 + (i % 9),
			exceptionDetails: failed
				? `Unhandled exception: System.InvalidOperationException: Record ${target} is locked by ${guid(501)}\n   at ${traceTypes[i % 3]}.Execute(IServiceProvider serviceProvider)`
				: null,
			messageBlock: `Entering ${traceTypes[i % 3]}\nTarget: ${traceEntities[i % 3]} ${target}\nCorrelation ${correlation}\nInitiating user ${guid(501)}\nDone in ${40 + ((i * 37) % 900)} ms`,
			configuration: i % 2 ? "mode=verbose" : null,
			secureConfiguration: null,
		};
	});

	const seededPrincipals = {
		[guid(900)]: {
			id: guid(900),
			name: "Contoso app registration",
			tenantId: guid(901),
			clientId: guid(902),
			clientSecret: "harness-secret",
			notes: "Seeded by the harness",
		},
	};
	const seededEnvironments = {
		"env-dev": {
			id: "env-dev",
			name: "Contoso Dev",
			environmentType: "Commercial",
			modelDrivenAppUrl: "https://contoso-dev.crm.dynamics.com/",
			powerPagesUrl: "https://contoso-dev.powerappsportals.com/",
			environmentId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
			notes: "",
			servicePrincipalId: guid(900),
			alert: null,
		},
		"env-test": {
			id: "env-test",
			name: "Contoso Test",
			environmentType: "Commercial",
			modelDrivenAppUrl: "https://contoso-test.crm.dynamics.com/",
			powerPagesUrl: "",
			environmentId: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
			notes: "Seeded by the harness: some accounts are missing, some differ, and four exist only here",
			servicePrincipalId: guid(900),
			alert: null,
		},
		"env-staging": {
			id: "env-staging",
			name: "Contoso Staging",
			environmentType: "Commercial",
			modelDrivenAppUrl: "https://contoso-staging.crm.dynamics.com/",
			powerPagesUrl: "",
			environmentId: "cccccccc-dddd-4eee-8fff-000000000000",
			notes: "Seeded by the harness: account has no new_regions Column",
			servicePrincipalId: guid(900),
			alert: null,
		},
		"env-uat": {
			id: "env-uat",
			name: "Contoso UAT",
			environmentType: "GCC",
			modelDrivenAppUrl: "https://contoso-uat.crm9.dynamics.com/",
			powerPagesUrl: "",
			environmentId: "ffffffff-1111-4222-8333-444444444444",
			notes: "",
			servicePrincipalId: null,
			alert: null,
		},
	};
	const local = makeArea(
		{
			"Settings.extension": legacy["Settings.extension"],
			formPresets: {
				"model-driven-app": {
					"33333333-3333-4333-8333-333333333333": {
						id: "33333333-3333-4333-8333-333333333333",
						name: "Contact defaults",
						fields: { firstname: "Test", lastname: "User", donotemail: true },
					},
				},
				portal: {},
			},
			formPresets$: { v: 1 },
			codeTemplates: {
				"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa": {
					id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
					name: "Contoso model",
					kind: "table",
					language: "csharp",
					filenamePattern: "{{table.identifier}}.cs",
					settings: [
						{ key: "namespace", label: "Namespace", default: "Contoso.Models" },
						{ key: "prefix", label: "Publisher prefixes to strip", default: "new" },
					],
					text: [
						"namespace {{settings.namespace}};",
						"",
						"public sealed class {{table.identifier}} : ContosoEntity",
						"{",
						"{{#columns}}",
						"    public {{type}} {{identifier}} { get; set; }",
						"{{/columns}}",
						"}",
						"",
					].join("\n"),
					builtIn: false,
					updatedAt: "2026-09-07T00:00:00.000Z",
				},
			},
			codeTemplates$: { v: 1 },
			codeTemplateDefaults: { table: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
			recentAreas: ["utilities.admin", "schema.columns", "investigate.access", "utilities.developer"],
			schemaVersion: 4,
			environments: seededEnvironments,
			environments$: { v: 3 },
			servicePrincipals: seededPrincipals,
			servicePrincipals$: { v: 1 },
			...(new URLSearchParams(location.search).get("registrationConfirm") === "off"
				? { settings: { pluginStepsRequireToggleConfirmation: false }, settings$: { v: 1 } }
				: {}),
			...(new URLSearchParams(location.search).get("registrationSolution")
				? {
						registrationSolutions: {
							"https://org12345.crm.dynamics.com": new URLSearchParams(location.search).get("registrationSolution"),
							"https://contoso-dev.crm.dynamics.com": new URLSearchParams(location.search).get("registrationSolution"),
						},
						registrationSolutions$: { v: 1 },
					}
				: {}),
		},
		"local"
	);
	const session = makeArea(
		{
			traceViewerLaunch: {
				tabId: 1,
				orgOrigin: "https://org12345.crm.dynamics.com",
				environmentName: "org12345",
				launchedAt: new Date().toISOString(),
			},
			transporterLaunch: {
				tabId: 1,
				orgOrigin: "https://org12345.crm.dynamics.com",
				environmentName: "org12345",
				launchedAt: new Date().toISOString(),
			},
			schemaToolsLaunch: {
				tool: new URLSearchParams(location.search).get("schemaTool") === "polymorphic" ? "polymorphic" : "columns",
				tabId: 1,
				environmentId: null,
				launchedAt: new Date().toISOString(),
			},
			securityToolsLaunch: {
				tool: new URLSearchParams(location.search).get("securityTool") === "privileges" ? "privileges" : "compare",
				tabId: 1,
				environmentId: null,
				launchedAt: new Date().toISOString(),
			},
			pluginRegistrationLaunch: {
				tabId: 1,
				environmentId: new URLSearchParams(location.search).get("registrationConnection") === "environment" ? "env-dev" : null,
				stepId: null,
				launchedAt: new Date().toISOString(),
			},
			queryBuilderLaunch: takeQueryBuilderLaunch() ?? {
				tabId: 1,
				environmentId: new URLSearchParams(location.search).get("queryConnection") === "environment" ? "env-dev" : null,
				fetchXml:
					new URLSearchParams(location.search).get("queryFetchXml") === "tree"
						? [
								'<fetch version="1.0" mapping="logical" top="50">',
								'  <entity name="account">',
								'    <attribute name="name" />',
								"    <!-- Accounts worth a call this quarter -->",
								'    <filter type="and">',
								'      <condition attribute="statecode" operator="eq" value="0" />',
								'      <filter type="or">',
								'        <condition attribute="industrycode" operator="in">',
								"          <value>1</value>",
								"          <value>3</value>",
								"        </condition>",
								'        <condition attribute="name" operator="like" value="%Contoso%" />',
								"      </filter>",
								"    </filter>",
								'    <attribute name="accountnumber" />',
								'    <order attribute="name" descending="true" />',
								'    <link-entity name="contact" from="contactid" to="primarycontactid" link-type="outer" alias="pc">',
								'      <attribute name="fullname" />',
								'      <attribute name="emailaddress1" />',
								"    </link-entity>",
								'    <order attribute="accountnumber" />',
								'    <!-- <attribute name="revenue" /> -->',
								'    <custom-hint level="2" />',
								"  </entity>",
								"</fetch>",
							].join("\n")
						: new URLSearchParams(location.search).get("queryFetchXml") === "account"
							? [
									'<fetch version="1.0" mapping="logical">',
									'  <entity name="account">',
									'    <attribute name="name" />',
									'    <attribute name="accountnumber" />',
									'    <attribute name="revenue" />',
									'    <attribute name="industrycode" />',
									'    <attribute name="primarycontactid" />',
									'    <order attribute="name" />',
									"  </entity>",
									"</fetch>",
								].join("\n")
							: new URLSearchParams(location.search).get("queryFetchXml") === "nested"
								? harnessNestedFetchXml
								: new URLSearchParams(location.search).get("queryFetchXml") === "batch"
									? harnessBatchFetchXml()
									: new URLSearchParams(location.search).get("queryFetchXml") === "aggregate"
										? '<fetch version="1.0" mapping="logical" aggregate="true"><entity name="account"><attribute name="accountid" alias="accounts" aggregate="count" /></entity></fetch>'
										: new URLSearchParams(location.search).get("queryFetchXml") === "regions"
											? [
													'<fetch version="1.0" mapping="logical">',
													'  <entity name="account">',
													'    <attribute name="name" />',
													'    <attribute name="accountnumber" />',
													'    <attribute name="revenue" />',
													'    <attribute name="new_regions" />',
													'    <order attribute="name" />',
													"  </entity>",
													"</fetch>",
												].join("\n")
											: null,
				launchedAt: new Date().toISOString(),
			},
		},
		"session"
	);
	const backgroundHandlers = {
		"impersonation.start": async ({ tabId, orgOrigin, user, roles: capturedRoles }) => {
			const header = user.azureAdObjectId ? "CallerObjectId" : "MSCRMCallerID";
			const state = { tabId, orgOrigin, user, roles: capturedRoles, header, startedAt: new Date().toISOString() };
			const current = (await session.get("impersonation")).impersonation ?? {};
			await session.set({ impersonation: { ...current, [tabId]: state } });
			return state;
		},
		"impersonation.stop": async ({ tabId }) => {
			const current = { ...((await session.get("impersonation")).impersonation ?? {}) };
			delete current[tabId];
			await session.set({ impersonation: current });
		},
		"impersonation.getState": async ({ tabId }) => (await session.get("impersonation")).impersonation?.[tabId] ?? null,
		"auth.ensureTokenOriginRule": async () => undefined,
	};
	window.chrome = {
		runtime: {
			id: "harness",
			getURL: (path) => new URL(path, location.href).toString(),
			lastError: undefined,
			onMessage: { addListener() {}, removeListener() {} },
			sendMessage: async (message) => {
				console.log("[harness] runtime.sendMessage", message);
				const handler = backgroundHandlers[message?.name];
				if (!handler) {
					return {
						ok: false,
						error: { name: "UnknownCommand", message: `harness: no background handler for ${message?.name}` },
					};
				}
				try {
					return { ok: true, value: await handler(message.args) };
				} catch (error) {
					return { ok: false, error: { name: "Error", message: String(error) } };
				}
			},
		},
		storage: { local, session, sync: makeArea({}), onChanged: local.onChanged },
		tabs: {
			query: async () =>
				[
					{
						id: 1,
						title: "Contoso Ltd - Account: Sales Hub",
						url: "https://org12345.crm.dynamics.com/main.aspx?appid=1&pagetype=entityrecord&etn=account&id=abc",
					},
					{ id: 3, title: "Active Accounts: Sales Hub", url: "https://org12345.crm.dynamics.com/main.aspx?appid=1&pagetype=entitylist&etn=account" },
				].filter((tab) => !closedTabs.has(tab.id)),
			create: async ({ url }) => {
				if (url.includes("query-builder.html")) {
					const launch = (await session.get("queryBuilderLaunch")).queryBuilderLaunch;
					if (launch) {
						sessionStorage.setItem("harness:queryBuilderLaunch", JSON.stringify(launch));
					}
				}
				const harnessUrl = url
					.replace("query-builder.html", "harness-query-builder.html")
					.replace("plugin-registration.html", "harness-plugin-registration.html")
					.replace("results-viewer.html", "harness-results.html")
					.replace("plugin-traces.html", "harness-traces.html")
					.replace("data-transporter.html", "harness-transporter.html");
				console.log("[harness] tabs.create", url, "->", harnessUrl);
				window.open(harnessUrl, "_blank");
				return { id: 2 };
			},
			reload: async (tabId) => console.log("[harness] tabs.reload", tabId),
			get: async (tabId) => {
				if (closedTabs.has(tabId)) {
					throw new Error(`harness: tab ${tabId} is not open`);
				}
				return {
					id: tabId,
					windowId: 1,
					title: tabId === 9 ? "Power Apps" : tabId === 3 ? "Active Accounts: Sales Hub" : "Contoso Ltd - Account: Sales Hub",
					url:
						tabId === 9
							? "https://make.powerapps.com/environments/contoso"
							: tabId === 3
								? "https://org12345.crm.dynamics.com/main.aspx?appid=1&pagetype=entitylist&etn=account"
								: "https://org12345.crm.dynamics.com/main.aspx?appid=1&pagetype=entityrecord&etn=account&id=abc",
				};
			},
			update: async (tabId, properties) => {
				if (closedTabs.has(tabId)) {
					throw new Error(`harness: tab ${tabId} is not open`);
				}
				console.log("[harness] tabs.update", tabId, properties);
				return { id: tabId };
			},
			onRemoved: {
				addListener: (listener) => tabListeners.removed.push(listener),
				removeListener: (listener) => {
					tabListeners.removed = tabListeners.removed.filter((l) => l !== listener);
				},
			},
			onUpdated: {
				addListener: (listener) => tabListeners.updated.push(listener),
				removeListener: (listener) => {
					tabListeners.updated = tabListeners.updated.filter((l) => l !== listener);
				},
			},
			onActivated: {
				addListener: (listener) => tabListeners.activated.push(listener),
				removeListener: (listener) => {
					tabListeners.activated = tabListeners.activated.filter((l) => l !== listener);
				},
			},
		},
		sidePanel: {
			setOptions: async (options) => {
				Object.assign(sidePanelOptions, options);
				console.log("[harness] sidePanel.setOptions", options);
			},
			getOptions: async () => ({ ...sidePanelOptions }),
			setPanelBehavior: async (behavior) => {
				Object.assign(sidePanelOptions, behavior);
				console.log("[harness] sidePanel.setPanelBehavior", behavior);
			},
			open: async (options) => console.log("[harness] sidePanel.open", options),
		},
		webNavigation: {
			onHistoryStateUpdated: {
				addListener: (listener) => tabListeners.history.push(listener),
				removeListener: (listener) => {
					tabListeners.history = tabListeners.history.filter((l) => l !== listener);
				},
			},
		},
		windows: {
			getCurrent: async () => ({ id: 1, state: "normal", width: window.outerWidth, height: window.outerHeight }),
			create: async ({ url, width, height }) => {
				const harnessUrl = url.replace("popup.html", "harness");
				console.log("[harness] windows.create", url, "->", harnessUrl);
				window.open(harnessUrl, "_blank", `popup,width=${width},height=${height}`);
				return { id: 7 };
			},
			update: async (windowId, properties) => {
				if (windowId !== 1) {
					throw new Error(`harness: window ${windowId} is not open`);
				}
				console.log("[harness] windows.update", windowId, properties);
				return { id: windowId };
			},
		},
		permissions: {
			contains: async ({ origins = [] }) => origins.every((origin) => grantedOrigins.has(origin)),
			request: async ({ origins = [] }) => {
				console.log("[harness] permissions.request", origins);
				origins.forEach((origin) => grantedOrigins.add(origin));
				permissionListeners.added.forEach((listener) => listener({ origins }));
				return true;
			},
			onAdded: {
				addListener: (listener) => permissionListeners.added.push(listener),
				removeListener: (listener) => {
					permissionListeners.added = permissionListeners.added.filter((l) => l !== listener);
				},
			},
			onRemoved: { addListener() {}, removeListener() {} },
		},
		scripting: {
			executeScript: async (injection) => {
				if (injection.files) {
					return [{ frameId: 0 }];
				}
				const [name, args] = injection.args;
				const handler = responses[name];
				await new Promise((r) => setTimeout(r, 150));
				if (!handler) {
					return [
						{
							frameId: 0,
							result: { ok: false, error: { name: "UnknownCommand", message: `harness: no handler for ${name}` } },
						},
					];
				}
				try {
					return [{ frameId: 0, result: { ok: true, value: handler(args) } }];
				} catch (error) {
					const commandError =
						error instanceof Error ? { name: error.name || "Error", message: error.message } : { name: "Error", message: String(error) };
					return [{ frameId: 0, result: { ok: false, error: commandError } }];
				}
			},
		},
	};
	window.__harness = {
		setRecordValues: (changes) => {
			Object.assign(harnessRecord.values, changes);
			console.log("[harness] record values changed on the server", JSON.stringify(changes));
		},
		navigate: (recordId = guid(Math.floor(Math.random() * 900) + 1), tabId = 1) => {
			pageTarget.recordId = recordId;
			pageTarget.viewId = null;
			console.log("[harness] webNavigation.onHistoryStateUpdated", tabId, recordId);
			tabListeners.history.forEach((listener) =>
				listener({ tabId, frameId: 0, url: `https://org12345.crm.dynamics.com/main.aspx?etn=account&id=${recordId}` })
			);
			return recordId;
		},
		openView: (viewId = guid(880), tabId = 1) => {
			pageTarget.recordId = null;
			pageTarget.viewId = viewId;
			console.log("[harness] webNavigation.onHistoryStateUpdated", tabId, "view", viewId);
			tabListeners.history.forEach((listener) =>
				listener({ tabId, frameId: 0, url: `https://org12345.crm.dynamics.com/main.aspx?etn=account&viewid=${viewId}` })
			);
			return viewId;
		},
		closeTab: (tabId = 1) => {
			closedTabs.add(tabId);
			console.log("[harness] tabs.onRemoved", tabId);
			tabListeners.removed.forEach((listener) => listener(tabId, { windowId: 1, isWindowClosing: false }));
		},
		reopenTab: (tabId = 1) => {
			closedTabs.delete(tabId);
			console.log("[harness] tab", tabId, "reopened");
		},
		activateTab: (tabId = 3) => {
			console.log("[harness] tabs.onActivated", tabId);
			tabListeners.activated.forEach((listener) => listener({ tabId, windowId: 1 }));
		},
		activateOtherSite: () => {
			console.log("[harness] tabs.onActivated 9 (non-Dynamics)");
			tabListeners.activated.forEach((listener) => listener({ tabId: 9, windowId: 1 }));
		},
		reload: (tabId = 1) => {
			console.log("[harness] tabs.onUpdated complete", tabId);
			tabListeners.updated.forEach((listener) =>
				listener(tabId, { status: "complete" }, { id: tabId, url: "https://org12345.crm.dynamics.com/main.aspx" })
			);
		},
	};
})();
