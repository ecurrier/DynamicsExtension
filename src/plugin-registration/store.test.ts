import { describe, expect, it } from "vitest";

import { PAGE_CONNECTION } from "@/shared/connections";
import { duplicateStepDraft, newStepDraft, stepDraftOf } from "@/shared/lib/pluginRegistration";
import { STEP_STAGE, type StepSaveWrite } from "@/shared/types";
import { registrationImage, registrationStep } from "@/test/registration";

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

	describe("the step modal", () => {
		const step = registrationStep("s1", { name: "Contoso.Plugins.ValidateCredit: Create of account" });

		it("opens on a step with a draft of it, and counts each visit", () => {
			const store = create();
			const first = store.getState().openStepModal(step);
			expect(store.getState().stepModal).toMatchObject({ visit: first, stepId: "s1", original: step, draft: stepDraftOf(step), busy: null });
			store.getState().closeStepModal();
			expect(store.getState().stepModal).toBeNull();
			expect(store.getState().openStepModal(step)).toBe(first + 1);
		});

		it("changes the draft with a patch or a function of the draft, and leaves the step alone", () => {
			const store = create();
			const visit = store.getState().openStepModal(step);
			store.getState().changeStepDraft(visit, { stage: STEP_STAGE.PostOperation });
			store.getState().changeStepDraft(visit, (draft) => ({ executionOrder: (draft.executionOrder ?? 0) + 1 }));
			expect(store.getState().stepModal?.draft).toMatchObject({ stage: STEP_STAGE.PostOperation, executionOrder: 2 });
			expect(store.getState().stepModal?.original).toBe(step);
		});

		it("ignores what arrives for a visit that is over", () => {
			const store = create();
			const earlier = store.getState().openStepModal(step);
			const visit = store.getState().openStepModal(registrationStep("s2"));
			store.getState().changeStepDraft(earlier, { stage: STEP_STAGE.PostOperation });
			store.getState().patchStepModal(earlier, { busy: "saving" });
			store.getState().loadStepDetails(earlier, null);
			store.getState().closeStepModal(earlier);
			expect(store.getState().stepModal).toMatchObject({ visit, stepId: "s2", busy: null, missing: false });
			expect(store.getState().stepModal?.draft.stage).toBe(STEP_STAGE.PreOperation);
		});

		it("takes the step as it was read and marks one that is gone", () => {
			const store = create();
			const visit = store.getState().openStepModal(step);
			store.getState().loadStepDetails(visit, { ...step, executionOrder: 3, assembly: null, secureConfiguration: { state: "unreadable", id: "c1" } });
			expect(store.getState().stepModal).toMatchObject({ secureConfiguration: { state: "unreadable", id: "c1" }, missing: false });
			expect(store.getState().stepModal?.draft.executionOrder).toBe(3);
			store.getState().loadStepDetails(visit, null);
			expect(store.getState().stepModal?.missing).toBe(true);
		});

		it("keeps the Images a save wrote before it failed, for the visit that is open", () => {
			const store = create();
			const added = registrationImage("new-image:1", { messagePropertyName: "" });
			const visit = store.getState().openStepModal(registrationStep("s1", { message: "Update" }));
			store.getState().changeStepDraft(visit, { images: [added] });
			const saved: StepSaveWrite[] = [
				{
					kind: "createImage",
					imageId: added.id,
					stepId: "s1",
					type: "PreImage",
					entityAlias: "PreImage",
					columns: ["name"],
					messagePropertyName: "Target",
				},
			];
			store.getState().keepSavedImages(visit + 1, { saved, created: new Map([[added.id, "i9"]]) });
			expect(store.getState().stepModal?.original.images).toEqual([]);
			store.getState().keepSavedImages(visit, { saved, created: new Map([[added.id, "i9"]]) });
			const created = registrationImage("i9");
			expect(store.getState().stepModal?.original.images).toEqual([created]);
			expect(store.getState().stepModal?.draft.images).toEqual([created]);
		});

		it("holds what a save is doing and how it failed", () => {
			const store = create();
			const visit = store.getState().openStepModal(step);
			const failure = { title: "The save failed", summary: "Nothing was saved.", message: "No.", inMoreOptions: false };
			store.getState().patchStepModal(visit, { busy: "saving" });
			expect(store.getState().stepModal?.busy).toBe("saving");
			store.getState().patchStepModal(visit, { busy: null, failure, wrote: true });
			expect(store.getState().stepModal).toMatchObject({ busy: null, failure, wrote: true });
		});

		it("closes without saving on another Connection", () => {
			const store = create();
			const visit = store.getState().openStepModal(step);
			store.getState().changeStepDraft(visit, { stage: STEP_STAGE.PostOperation });
			store.getState().setConnection(ENVIRONMENT);
			expect(store.getState().stepModal).toBeNull();
		});
	});
});

describe("the Plug-in Registration store, showing the groups above a step", () => {
	it("expands the groups and keeps what was expanded", () => {
		const store = create();
		store.getState().setOpen("assembly:a2", true);
		store.getState().showGroups({ groupKeys: ["package:p1", "pluginType:t1"], widen: false });
		expect([...store.getState().expanded]).toEqual(["assembly:a2", "package:p1", "pluginType:t1"]);
	});

	it("opens a group again that was closed during a search, and keeps the search", () => {
		const store = create();
		const filters = { hideManaged: true, onlyDisabled: false, onlyWithWarning: false };
		store.getState().setSearch("credit");
		store.getState().setFilters(filters);
		store.getState().setOpen("package:p1", false);
		store.getState().setOpen("package:p2", false);
		store.getState().showGroups({ groupKeys: ["package:p1", "pluginType:t1"], widen: false });
		expect([...store.getState().closedWhileNarrowed]).toEqual(["package:p2"]);
		expect(store.getState()).toMatchObject({ search: "credit", filters });
	});

	it("drops the search and the filters when they hide the step", () => {
		const store = create();
		store.getState().setSearch("credit");
		store.getState().setFilters({ hideManaged: false, onlyDisabled: true, onlyWithWarning: false });
		store.getState().setOpen("package:p2", false);
		store.getState().showGroups({ groupKeys: ["package:p1", "pluginType:t1"], widen: true });
		expect(store.getState()).toMatchObject({ search: "", filters: { hideManaged: false, onlyDisabled: false, onlyWithWarning: false } });
		expect([...store.getState().closedWhileNarrowed]).toEqual([]);
		expect([...store.getState().expanded]).toEqual(["package:p1", "pluginType:t1"]);
	});

	it("arrives By Assembly and leaves the remembered grouping alone", () => {
		const store = createPluginRegistrationStore({ connection: PAGE_CONNECTION, grouping: "table", arrivingStepId: "s1" });
		expect(store.getState()).toMatchObject({ grouping: "table", rememberedGrouping: "table", arrivingStepId: "s1" });
		store.getState().endArrival({ found: true });
		expect(store.getState()).toMatchObject({ grouping: "assembly", rememberedGrouping: "table", arrivingStepId: null });
		store.getState().setGrouping("message");
		expect(store.getState()).toMatchObject({ grouping: "message", rememberedGrouping: "message" });
	});

	it("keeps the grouping when the step to arrive at is not there", () => {
		const store = createPluginRegistrationStore({ connection: PAGE_CONNECTION, grouping: "table", arrivingStepId: "s1" });
		store.getState().endArrival({ found: false });
		expect(store.getState()).toMatchObject({ grouping: "table", rememberedGrouping: "table", arrivingStepId: null });
	});

	it("forgets the step to arrive at on another Connection", () => {
		const store = createPluginRegistrationStore({ connection: PAGE_CONNECTION, grouping: "table", arrivingStepId: "s1" });
		store.getState().setConnection(ENVIRONMENT);
		expect(store.getState().arrivingStepId).toBeNull();
	});

	it("changes the grouping only for a group, which has its row in one grouping alone", () => {
		const store = create();
		store.getState().setGrouping("table");
		store.getState().showGroups({ groupKeys: ["table:account"], widen: false });
		expect(store.getState().grouping).toBe("table");
		store.getState().showGroups({ groupKeys: ["package:p1"], widen: false, grouping: "assembly", groupKey: "package:p1" });
		expect(store.getState()).toMatchObject({ grouping: "assembly", rememberedGrouping: "assembly" });
		expect([...store.getState().expanded]).toEqual(["table:account", "package:p1"]);
	});
});

describe("the Plug-in Registration store, the register modal", () => {
	const step = registrationStep("s1", { name: "Contoso.Plugins.ValidateCredit: Create of account", hasSecureConfiguration: true });
	const draft = newStepDraft({ message: "Update", table: "account" });

	it("opens on a draft, counts the visit with the step modal's, and closes the step modal", () => {
		const store = create();
		const edit = store.getState().openStepModal(step);
		const visit = store.getState().openRegisterModal({ draft: duplicateStepDraft(step), sourceStepId: "s1", secureConfigurationLeftOut: true });
		expect(visit).toBe(edit + 1);
		expect(store.getState().stepModal).toBeNull();
		expect(store.getState().registerModal).toMatchObject({ visit, sourceStepId: "s1", secureConfigurationLeftOut: true, busy: false, failure: null });
		expect(store.getState().openStepModal(step)).toBe(visit + 1);
		expect(store.getState().registerModal).toBeNull();
	});

	it("changes the draft, holds what a registration is doing, and ignores a visit that is over", () => {
		const store = create();
		const earlier = store.getState().openRegisterModal({ draft });
		const visit = store.getState().openRegisterModal({ draft });
		const failure = { title: "The step was not registered", summary: "Nothing was registered.", message: "No.", inMoreOptions: false };
		store.getState().changeRegisterDraft(earlier, { stage: STEP_STAGE.PostOperation });
		store.getState().patchRegisterModal(earlier, { busy: true });
		store.getState().closeRegisterModal(earlier);
		expect(store.getState().registerModal).toMatchObject({ visit, busy: false, draft });
		store.getState().changeRegisterDraft(visit, { stage: STEP_STAGE.PostOperation });
		store.getState().changeRegisterDraft(visit, (current) => ({ executionOrder: (current.executionOrder ?? 0) + 1 }));
		store.getState().patchRegisterModal(visit, { busy: true });
		store.getState().patchRegisterModal(visit, { busy: false, failure });
		expect(store.getState().registerModal).toMatchObject({ busy: false, failure, draft: { stage: STEP_STAGE.PostOperation, executionOrder: 2 } });
	});

	it("discards the draft on close and on another Connection", () => {
		const store = create();
		store.getState().openRegisterModal({ draft });
		store.getState().closeRegisterModal();
		expect(store.getState().registerModal).toBeNull();
		store.getState().openRegisterModal({ draft });
		store.getState().setConnection(ENVIRONMENT);
		expect(store.getState().registerModal).toBeNull();
	});

	it("carries on in the step modal of the new step when an Image was refused, and only for the visit that is open", () => {
		const store = create();
		const added = registrationImage("new-image:1", { messagePropertyName: "" });
		const visit = store
			.getState()
			.openRegisterModal({ draft: { ...draft, pluginTypeId: "t1", pluginTypeName: "Contoso.Plugins.ValidateCredit", images: [added] } });
		const refused: StepSaveWrite = {
			kind: "createImage",
			imageId: added.id,
			stepId: "s9",
			type: "PreImage",
			entityAlias: "PreImage",
			columns: ["name"],
			messagePropertyName: "Target",
		};
		const outcome = {
			state: "registeredInPart" as const,
			stepId: "s9",
			hasSecureConfiguration: false,
			createdImages: new Map<string, string>(),
			images: { saved: [], failed: refused, message: "Images are refused.", notRun: [] },
		};
		expect(store.getState().continueInStepModal(visit + 1, outcome)).toBeNull();
		expect(store.getState().stepModal).toBeNull();
		const edit = store.getState().continueInStepModal(visit, outcome);
		expect(edit).toBe(visit + 1);
		expect(store.getState().registerModal).toBeNull();
		expect(store.getState().stepModal).toMatchObject({
			visit: edit,
			stepId: "s9",
			busy: "saving",
			wrote: true,
			original: { id: "s9", message: "Update", table: "account", images: [] },
			failure: { title: "Not everything was registered", summary: "The step was registered. The Image PreImage was not registered." },
		});
		expect(store.getState().stepModal?.draft.images).toEqual([{ ...added, messagePropertyName: "Target" }]);
	});
});

describe("the Update modal and the unregister run in the store", () => {
	const target = { kind: "package" as const, id: "p1", name: "Contoso.Plugins", uniqueName: "", version: "1.4.0", isManaged: false, modifiedOn: null };
	const run = { plan: { title: "Unregister", action: "Unregister", items: [] }, summary: "", confirmLabel: "Unregister" };

	it("opens on the target, and ignores the writes of a visit that is over", () => {
		const store = create();
		const earlier = store.getState().openUpdateModal(target);
		const visit = store.getState().openUpdateModal(target);
		store.getState().patchUpdateModal(earlier, { busy: "uploading" });
		store.getState().closeUpdateModal(earlier);
		expect(store.getState().updateModal).toEqual({ visit, target, file: null, busy: null, failure: null });
		store.getState().patchUpdateModal(visit, { busy: "encoding" });
		expect(store.getState().updateModal?.busy).toBe("encoding");
		store.getState().closeUpdateModal(visit);
		expect(store.getState().updateModal).toBeNull();
	});

	it("closes both on another Connection and keeps the list's expansion otherwise", () => {
		const store = create();
		store.getState().setOpen("package:p1", true);
		store.getState().openUpdateModal(target);
		store.getState().openUnregisterRun(run);
		store.getState().closeUpdateModal();
		expect([...store.getState().expanded]).toEqual(["package:p1"]);
		store.getState().openUpdateModal(target);
		store.getState().setConnection(ENVIRONMENT);
		expect(store.getState()).toMatchObject({ updateModal: null, unregisterRun: null });
	});
});

describe("the Register Package modal in the store", () => {
	const target = { kind: "package" as const, id: "p1", name: "Contoso.Plugins", uniqueName: "", version: "1.4.0", isManaged: false, modifiedOn: null };

	it("holds what the registration is doing, and ignores a visit that is over", () => {
		const store = create();
		const earlier = store.getState().openRegisterPackageModal();
		const visit = store.getState().openRegisterPackageModal();
		store.getState().patchRegisterPackageModal(earlier, { busy: "uploading" });
		store.getState().closeRegisterPackageModal(earlier);
		expect(store.getState().registerPackageModal).toEqual({ visit, busy: null, failure: null });
		store.getState().patchRegisterPackageModal(visit, { busy: "uploading" });
		expect(store.getState().registerPackageModal?.busy).toBe("uploading");
		store.getState().closeRegisterPackageModal(visit);
		expect(store.getState().registerPackageModal).toBeNull();
	});

	it("gives way to the Update modal, which takes the file along", () => {
		const store = create();
		const file = { file: new File(["PK"], "Contoso.Plugins.1.5.0.nupkg"), handle: null };
		store.getState().openRegisterPackageModal();
		const visit = store.getState().openUpdateModal(target, file);
		expect(store.getState()).toMatchObject({ registerPackageModal: null, updateModal: { visit, target } });
		expect(store.getState().updateModal?.file).toBe(file);
	});

	it("closes on another Connection", () => {
		const store = create();
		store.getState().openRegisterPackageModal();
		store.getState().setConnection(ENVIRONMENT);
		expect(store.getState().registerPackageModal).toBeNull();
	});
});
