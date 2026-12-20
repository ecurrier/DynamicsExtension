import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef } from "react";

import { useAppToast } from "@/shared/components";
import { describeError, encodeBase64, isTimeoutError, type PickedFile } from "@/shared/lib";
import { type Registration } from "@/shared/types";

import { type PluginRegistrationGateway } from "./usePluginRegistrationGateway";
import { useRegistrationOrigin } from "./useRegistrationOrigin";
import { handleKeyOf, rememberFile } from "./useRememberedFile";
import { useRevealGroup } from "./useReveal";
import { type UpdateHandover } from "./useUpdate";
import {
	describeRegisteredPackage,
	type PackageRegistration,
	packageRejected,
	packageToast,
	packageUnanswered,
	returnFocusTo,
	unreadableFile,
	type UpdateTarget,
} from "../lib";
import { usePluginRegistrationStoreApi } from "../store";

export const useRegisterPackage = (gateway: PluginRegistrationGateway, openUpdate: (target: UpdateTarget, handover: UpdateHandover) => void) => {
	const queryClient = useQueryClient();
	const toast = useAppToast();
	const store = usePluginRegistrationStoreApi();
	const origin = useRegistrationOrigin(gateway);
	const revealGroup = useRevealGroup(gateway);
	const opener = useRef<Element | null>(null);
	const registered = useRef<string | null>(null);

	const openRegisterPackage = useCallback(() => {
		opener.current = document.activeElement;
		store.getState().openRegisterPackageModal();
	}, [store]);

	const updateInstead = useCallback((target: UpdateTarget, file: PickedFile) => openUpdate(target, { file, opener: opener.current }), [openUpdate]);

	const readAgain = useCallback(async (): Promise<Registration | undefined> => {
		const queryKey = gateway.key("getRegistration");
		await queryClient.invalidateQueries({ queryKey });
		const state = queryClient.getQueryState<Registration>(queryKey);
		return state?.status === "success" ? state.data : undefined;
	}, [gateway, queryClient]);

	const runRegisterPackage = useCallback(
		async ({ file, handle }: PickedFile, { name, version, solution }: PackageRegistration) => {
			const modal = store.getState().registerPackageModal;
			if (!modal || modal.busy) {
				return;
			}
			const { visit } = modal;
			const { patchRegisterPackageModal, closeRegisterPackageModal } = store.getState();
			patchRegisterPackageModal(visit, { busy: "encoding", failure: null });
			let content: string;
			try {
				content = encodeBase64(new Uint8Array(await file.arrayBuffer()));
			} catch (error) {
				patchRegisterPackageModal(visit, { busy: null, failure: unreadableFile(describeError(error)) });
				return;
			}
			patchRegisterPackageModal(visit, { busy: "uploading" });
			let id: string;
			try {
				({ id } = await gateway.ops.registerPackage({ name, version, content, solution }));
			} catch (error) {
				const message = describeError(error);
				patchRegisterPackageModal(visit, { busy: null, failure: isTimeoutError(error) ? packageUnanswered(message) : packageRejected(message) });
				return;
			}
			patchRegisterPackageModal(visit, { busy: "reading" });
			await rememberFile({ queryClient, handleKey: handleKeyOf(origin, { kind: "package", id }), handle });
			toast.success(packageToast(name), describeRegisteredPackage(await readAgain(), id));
			if (store.getState().registerPackageModal?.visit === visit) {
				registered.current = id;
				closeRegisterPackageModal(visit);
			}
		},
		[gateway, origin, queryClient, readAgain, store, toast]
	);

	const returnFromRegisterPackage = useCallback(() => {
		const id = registered.current;
		registered.current = null;
		if (store.getState().updateModal === null && (id === null || !revealGroup({ kind: "package", id }))) {
			returnFocusTo(opener.current);
		}
		opener.current = null;
	}, [revealGroup, store]);

	return useMemo(
		() => ({
			openRegisterPackage,
			updateInstead,
			runRegisterPackage: (picked: PickedFile, plan: PackageRegistration) => void runRegisterPackage(picked, plan),
			returnFromRegisterPackage,
		}),
		[openRegisterPackage, updateInstead, runRegisterPackage, returnFromRegisterPackage]
	);
};
