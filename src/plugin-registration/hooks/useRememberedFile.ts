import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { fileHandleKey, getFileHandle, readFileWithoutAsking, setFileHandle } from "@/shared/lib";
import { isNewBuild } from "@/shared/lib/pluginRegistration";

import { usePluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { useRegistrationOrigin } from "./useRegistrationOrigin";
import { type UpdateTarget } from "../lib";
import { usePluginRegistration } from "../store";

const FILE_HANDLE = "fileHandle";

const REMEMBERED_BUILD = "rememberedBuild";

type RememberedTarget = Pick<UpdateTarget, "kind" | "id">;

export const handleKeyOf = (origin: string | null, { kind, id }: RememberedTarget): string | null => (origin === null ? null : fileHandleKey(origin, id, kind));

export const refreshRememberedFile = (queryClient: QueryClient, handleKey: string | null): Promise<unknown> =>
	Promise.all([
		queryClient.invalidateQueries({ queryKey: [FILE_HANDLE, handleKey] }),
		queryClient.invalidateQueries({ queryKey: [REMEMBERED_BUILD, handleKey] }),
	]);

export const rememberFile = async ({
	queryClient,
	handleKey,
	handle,
}: {
	queryClient: QueryClient;
	handleKey: string | null;
	handle: FileSystemFileHandle | null;
}): Promise<void> => {
	if (handle && handleKey !== null) {
		await setFileHandle(handleKey, handle);
	}
	void refreshRememberedFile(queryClient, handleKey);
};

const useHandleKey = (target: RememberedTarget): string | null => {
	const gateway = usePluginRegistrationGateway(usePluginRegistration((state) => state.connection));
	return handleKeyOf(useRegistrationOrigin(gateway), target);
};

const rememberedBuildTime = async (handleKey: string): Promise<number | null> => {
	const handle = await getFileHandle(handleKey);
	const file = handle ? await readFileWithoutAsking(handle) : null;
	return file?.lastModified ?? null;
};

export const useRememberedHandle = (target: RememberedTarget): FileSystemFileHandle | null => {
	const handleKey = useHandleKey(target);
	const handle = useQuery({
		queryKey: [FILE_HANDLE, handleKey],
		queryFn: () => getFileHandle(handleKey ?? ""),
		enabled: handleKey !== null,
		staleTime: 0,
		gcTime: 0,
	});
	return handle.data ?? null;
};

export const useNewBuild = (target: UpdateTarget): boolean => {
	const handleKey = useHandleKey(target);
	const build = useQuery({
		queryKey: [REMEMBERED_BUILD, handleKey],
		queryFn: () => rememberedBuildTime(handleKey ?? ""),
		enabled: handleKey !== null,
		staleTime: Infinity,
		retry: false,
	});
	return isNewBuild({ builtAt: build.data ?? null, modifiedOn: target.modifiedOn });
};

export const useNewBuildRefresh = (): void => {
	const queryClient = useQueryClient();
	useEffect(() => {
		const refresh = () => void queryClient.invalidateQueries({ queryKey: [REMEMBERED_BUILD] });
		window.addEventListener("focus", refresh);
		return () => window.removeEventListener("focus", refresh);
	}, [queryClient]);
};
