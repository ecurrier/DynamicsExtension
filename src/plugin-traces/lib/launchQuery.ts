import { DEFAULT_TRACE_QUERY, type TraceQuery, type TraceViewerLaunch } from "@/shared/types";

export const launchTraceQuery = ({ filter }: Pick<TraceViewerLaunch, "filter">): TraceQuery => {
	switch (filter?.kind) {
		case "step":
			return { ...DEFAULT_TRACE_QUERY, pluginStepId: filter.id };
		case "pluginType":
			return { ...DEFAULT_TRACE_QUERY, typeName: filter.typeName };
		default:
			return DEFAULT_TRACE_QUERY;
	}
};

export const launchedStepLabel = ({ filter }: Pick<TraceViewerLaunch, "filter">, pluginStepId: string | null): string | undefined =>
	filter?.kind === "step" && filter.id === pluginStepId ? filter.label : undefined;
