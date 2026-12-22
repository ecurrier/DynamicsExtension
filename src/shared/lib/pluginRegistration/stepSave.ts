import {
	type RegistrationStep,
	type SecureConfigurationDraft,
	type StepDraft,
	type StepSaveOutcome,
	type StepSaveWrite,
	type StepSecureConfiguration,
} from "@/shared/types";

import { hasStepChanges, type StepBinding, stepChanges } from "./stepDraft";
import { imageWrites } from "./stepImages";
import { describeError } from "../errors";

type SecureConfigurationWrite = Extract<StepSaveWrite, { kind: "createSecureConfiguration" | "updateSecureConfiguration" | "deleteSecureConfiguration" }>;

const STEP_PART = "the step";
const SECURE_CONFIGURATION_PART = "the secure configuration";
const NOTHING_SAVED = "Nothing was saved.";

export const secureConfigurationWrite = ({
	stepId,
	loaded,
	draft,
}: {
	stepId: string;
	loaded: StepSecureConfiguration | null;
	draft: SecureConfigurationDraft;
}): SecureConfigurationWrite | null => {
	if (loaded === null || draft.kind === "unchanged") {
		return null;
	}
	if (loaded.state === "none") {
		return draft.kind === "replace" && draft.value !== "" ? { kind: "createSecureConfiguration", stepId, value: draft.value } : null;
	}
	if (draft.kind === "clear") {
		return { kind: "deleteSecureConfiguration", stepId, id: loaded.id };
	}
	if (loaded.state === "readable") {
		if (draft.value === loaded.value) {
			return null;
		}
		return draft.value === ""
			? { kind: "deleteSecureConfiguration", stepId, id: loaded.id }
			: { kind: "updateSecureConfiguration", id: loaded.id, value: draft.value };
	}
	return draft.value === "" ? null : { kind: "updateSecureConfiguration", id: loaded.id, value: draft.value };
};

export const hasSecureConfigurationAfter = ({
	known,
	loaded,
	draft,
}: {
	known: boolean;
	loaded: StepSecureConfiguration | null;
	draft: SecureConfigurationDraft;
}): boolean => {
	const write = secureConfigurationWrite({ stepId: "", loaded, draft });
	if (!write) {
		return loaded === null ? known : loaded.state !== "none";
	}
	return write.kind !== "deleteSecureConfiguration";
};

export const stepSavePlan = ({
	original,
	draft,
	binding,
	secureConfiguration,
}: {
	original: RegistrationStep;
	draft: StepDraft;
	binding: StepBinding;
	secureConfiguration: StepSecureConfiguration | null;
}): StepSaveWrite[] => {
	const changes = stepChanges({ original, draft, binding });
	const secure = secureConfigurationWrite({ stepId: original.id, loaded: secureConfiguration, draft: draft.secureConfiguration });
	return [
		...(hasStepChanges(changes) ? [{ kind: "updateStep" as const, id: original.id, changes }] : []),
		...imageWrites({ original, draft }),
		...(secure ? [secure] : []),
	];
};

export const runStepSave = async (writes: readonly StepSaveWrite[], execute: (write: StepSaveWrite) => Promise<unknown>): Promise<StepSaveOutcome> => {
	const saved: StepSaveWrite[] = [];
	for (const [index, write] of writes.entries()) {
		try {
			await execute(write);
			saved.push(write);
		} catch (error) {
			return { saved, failed: write, message: describeError(error), notRun: writes.slice(index + 1) };
		}
	}
	return { saved, failed: null, message: null, notRun: [] };
};

export const isSecureConfigurationWrite = (write: StepSaveWrite): write is SecureConfigurationWrite =>
	write.kind === "createSecureConfiguration" || write.kind === "updateSecureConfiguration" || write.kind === "deleteSecureConfiguration";

export const stepSavePart = (write: StepSaveWrite): string => {
	switch (write.kind) {
		case "updateStep":
			return STEP_PART;
		case "createImage":
		case "updateImage":
			return `the Image ${write.entityAlias}`;
		case "deleteImage":
			return `the removal of the Image ${write.entityAlias}`;
		default:
			return SECURE_CONFIGURATION_PART;
	}
};

export const stepSaveParts = (writes: readonly StepSaveWrite[]): string[] => [...new Set(writes.map(stepSavePart))];

const listed = (parts: readonly string[]): string => {
	const last = parts[parts.length - 1] ?? "";
	return parts.length < 2 ? last : `${parts.slice(0, -1).join(", ")} and ${last}`;
};

export const partsSentence = (parts: readonly string[], ending: string): string => {
	const text = `${listed(parts)} ${parts.length === 1 ? "was" : "were"} ${ending}.`;
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

export const stepSaveSummary = (outcome: StepSaveOutcome): string | null => {
	if (!outcome.failed) {
		return null;
	}
	if (outcome.saved.length === 0) {
		return NOTHING_SAVED;
	}
	const saved = stepSaveParts(outcome.saved);
	const notSaved = stepSaveParts([outcome.failed, ...outcome.notRun]).filter((part) => !saved.includes(part));
	return notSaved.length === 0 ? partsSentence(saved, "saved in part") : `${partsSentence(saved, "saved")} ${partsSentence(notSaved, "not saved")}`;
};
