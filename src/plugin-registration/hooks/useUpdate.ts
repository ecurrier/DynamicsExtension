import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";

import { useAppToast } from "@/shared/components";
import { describeError, encodeBase64, type PickedFile } from "@/shared/lib";
import { REGISTRATION_COMPONENT_NAMES, type Registration } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { useRegistrationOrigin } from "./useRegistrationOrigin";
import { handleKeyOf, rememberFile } from "./useRememberedFile";
import { describeUpdate, refreshedTarget, returnFocusTo, unreadableFile, updateRejected, type UpdateTarget, updateToast } from "../lib";
import { usePluginRegistrationStoreApi } from "../store";

export interface UpdateHandover {
	file: PickedFile;
	opener: Element | null;
}

export const useUpdate = (gateway: PluginRegistrationGateway) => {
	const queryClient = useQueryClient();
	const toast = useAppToast();
	const store = usePluginRegistrationStoreApi();
	const origin = useRegistrationOrigin(gateway);
	const opener = useRef<Element | null>(null);

	const openUpdate = useCallback(
		(target: UpdateTarget, handover?: UpdateHandover) => {
			opener.current = handover ? handover.opener : document.activeElement;
			store.getState().openUpdateModal(target, handover?.file);
		},
		[store]
	);

	const upload = useCallback(
		({ kind, id }: UpdateTarget, content: string): Promise<void> =>
			kind === "package" ? gateway.ops.updatePackage({ id, content }) : gateway.ops.updateAssembly({ id, content }),
		[gateway]
	);

	const readAgain = useCallback(
		async (target: UpdateTarget): Promise<UpdateTarget | null> => {
			const queryKey = gateway.key("getRegistration");
			const layers = gateway.key("getLayers", { id: target.id, componentName: REGISTRATION_COMPONENT_NAMES[target.kind] });
			void queryClient.invalidateQueries({ queryKey: layers });
			await queryClient.invalidateQueries({ queryKey });
			const state = queryClient.getQueryState<Registration>(queryKey);
			return state?.status === "success" && state.data ? refreshedTarget(state.data, target) : null;
		},
		[gateway, queryClient]
	);

	const runUpdate = useCallback(
		async ({ file, handle }: PickedFile) => {
			const modal = store.getState().updateModal;
			if (!modal || modal.busy) {
				return;
			}
			const { visit, target } = modal;
			const { patchUpdateModal, closeUpdateModal } = store.getState();
			patchUpdateModal(visit, { busy: "encoding", failure: null });
			let content: string;
			try {
				content = encodeBase64(new Uint8Array(await file.arrayBuffer()));
			} catch (error) {
				patchUpdateModal(visit, { busy: null, failure: unreadableFile(describeError(error)) });
				return;
			}
			patchUpdateModal(visit, { busy: "uploading" });
			try {
				await upload(target, content);
			} catch (error) {
				patchUpdateModal(visit, { busy: null, failure: updateRejected(describeError(error)) });
				return;
			}
			patchUpdateModal(visit, { busy: "reading" });
			await rememberFile({ queryClient, handleKey: handleKeyOf(origin, target), handle });
			const refreshed = await readAgain(target);
			toast.success(updateToast(target), describeUpdate(target, refreshed));
			closeUpdateModal(visit);
		},
		[origin, queryClient, readAgain, store, toast, upload]
	);

	const returnFromUpdate = useCallback(() => {
		returnFocusTo(opener.current);
		opener.current = null;
	}, []);

	return useMemo(
		() => ({ openUpdate, runUpdate: (picked: PickedFile) => void runUpdate(picked), returnFromUpdate }),
		[openUpdate, runUpdate, returnFromUpdate]
	);
};
