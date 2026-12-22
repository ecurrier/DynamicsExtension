import { type ConnectionTarget } from "@/shared/connections";
import { type RegistrationGroup, type RegistrationStep, type TraceLaunchFilter } from "@/shared/types";

import { stepRunLabel } from "./stepState";

export const OPEN_TRACES_TEXT = "Open traces";

export const TRACES_NEED_PAGE = "The Trace Viewer reads traces through the current page. Change the Connection to Current page.";

export const TRACES_NEED_SAVE = "Save or cancel your changes before you open the traces of this step.";

export const tracesBlocked = ({ connection, changed = false }: { connection: ConnectionTarget; changed?: boolean }): string | null => {
	if (connection.kind === "environment") {
		return TRACES_NEED_PAGE;
	}
	return changed ? TRACES_NEED_SAVE : null;
};

export const traceFilterOfStep = (step: Pick<RegistrationStep, "id" | "pluginTypeName" | "message" | "table">): TraceLaunchFilter => ({
	kind: "step",
	id: step.id,
	label: stepRunLabel(step),
});

export const traceFilterOfGroup = (group: RegistrationGroup): TraceLaunchFilter | null =>
	group.kind === "pluginType" ? { kind: "pluginType", typeName: group.pluginType.typeName } : null;
