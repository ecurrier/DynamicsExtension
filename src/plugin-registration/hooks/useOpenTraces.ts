import { useCallback } from "react";

import { useAsyncAction } from "@/shared/hooks";
import { type TraceLaunchFilter } from "@/shared/types";
import { useAreaLauncher } from "@/workspaces";

export const useOpenTraces = () => {
	const { openTraces } = useAreaLauncher();
	const { run } = useAsyncAction("Cannot open the Trace Viewer");
	return useCallback((filter: TraceLaunchFilter) => void run(() => openTraces(filter)), [openTraces, run]);
};
