import {
	Button,
	Dialog,
	DialogActions,
	DialogBody,
	DialogContent,
	DialogSurface,
	DialogTitle,
	DialogTrigger,
	MessageBar,
	MessageBarBody,
	MessageBarTitle,
	Spinner,
	Text,
} from "@fluentui/react-components";
import { ArrowUpload20Regular, Dismiss24Regular, FolderOpen20Regular } from "@fluentui/react-icons";
import { useEffect, useRef, useState } from "react";

import { type PickedFile } from "@/shared/lib";
import { REGISTRATION_COMPONENT_NAMES } from "@/shared/types";

import { BuiltFileZone } from "./BuiltFileZone";
import { type PluginRegistrationGateway, useBuiltFile, useRegistrationLayers, useRememberedHandle } from "./hooks";
import { ASSEMBLY_UPDATE_NOTE, fileNameNote, managedTargetNotice, UPDATE_PHASE_TEXTS, UPDATE_TEXT, updateLabel, type UpdateModal, updateSubtitle } from "./lib";
import { useStepDialogStyles } from "./stepDialogStyles";
import { StepFailureBar } from "./StepFailureBar";
import { usePluginRegistration } from "./store";

interface UpdateDialogBodyProps {
	modal: UpdateModal;
	gateway: PluginRegistrationGateway;
	entered: boolean;
	onUpdate: (picked: PickedFile) => void;
}

const UpdateDialogBody = ({ modal, gateway, entered, onUpdate }: UpdateDialogBodyProps) => {
	const styles = useStepDialogStyles();
	const patchUpdateModal = usePluginRegistration((state) => state.patchUpdateModal);
	const { visit, target, file, busy, failure } = modal;
	const idle = busy === null;
	const builtFile = useBuiltFile(target.kind, { initial: file, onPicked: () => patchUpdateModal(visit, { failure: null }) });
	const { picked, choose } = builtFile;
	const remembered = useRememberedHandle(target);
	const layers = useRegistrationLayers(gateway, target.isManaged ? { id: target.id, componentName: REGISTRATION_COMPONENT_NAMES[target.kind] } : null);
	const managed = target.isManaged ? managedTargetNotice(target.kind, layers.data) : null;
	const note = picked ? fileNameNote(picked.file.name, target) : null;
	const reuseButton = useRef<HTMLButtonElement>(null);
	const chooseButton = useRef<HTMLButtonElement>(null);
	const updateButton = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (entered) {
			(picked ? updateButton.current : (reuseButton.current ?? chooseButton.current))?.focus();
		}
	}, [entered, picked]);

	return (
		<DialogBody>
			<DialogTitle
				action={
					<DialogTrigger action="close">
						<Button appearance="subtle" aria-label="Close" icon={<Dismiss24Regular />} disabled={!idle} />
					</DialogTrigger>
				}>
				{updateLabel(target)}
				<span className={styles.subtitle}>{updateSubtitle(target)}</span>
			</DialogTitle>
			<DialogContent className={styles.content}>
				{failure ? <StepFailureBar failure={failure} /> : null}
				<div className={styles.scroller}>
					{managed ? (
						<MessageBar intent="warning" layout="multiline" className={styles.bar}>
							<MessageBarBody>
								<MessageBarTitle>{managed.title}</MessageBarTitle>
								{managed.text}
							</MessageBarBody>
						</MessageBar>
					) : null}
					{layers.data?.unavailable ? (
						<Text size={200} className={styles.quiet}>
							Solution layers could not be checked: {layers.data.unavailable}
						</Text>
					) : null}
					<BuiltFileZone builtFile={builtFile} remembered={remembered} disabled={!idle} reuseRef={reuseButton} />
					{note ? (
						<MessageBar intent="info" layout="multiline" className={styles.bar}>
							<MessageBarBody>{note}</MessageBarBody>
						</MessageBar>
					) : null}
					{target.kind === "assembly" ? (
						<Text size={200} className={styles.quiet}>
							{ASSEMBLY_UPDATE_NOTE}
						</Text>
					) : null}
					{busy ? <Spinner size="small" label={UPDATE_PHASE_TEXTS[busy]} labelPosition="after" role="status" /> : null}
				</div>
			</DialogContent>
			<DialogActions position="start">
				<Button ref={chooseButton} appearance="subtle" icon={<FolderOpen20Regular />} disabled={!idle} onClick={choose}>
					{picked ? "Choose another file" : "Choose file"}
				</Button>
			</DialogActions>
			<DialogActions position="end">
				<DialogTrigger action="close">
					<Button appearance="secondary" disabled={!idle}>
						Cancel
					</Button>
				</DialogTrigger>
				<Button
					ref={updateButton}
					appearance="primary"
					icon={<ArrowUpload20Regular />}
					disabled={!picked || !gateway.ready}
					disabledFocusable={!idle}
					onClick={() => (picked && idle ? onUpdate(picked) : undefined)}>
					{UPDATE_TEXT}
				</Button>
			</DialogActions>
		</DialogBody>
	);
};

interface UpdateDialogProps {
	gateway: PluginRegistrationGateway;
	onUpdate: (picked: PickedFile) => void;
	onClosed: () => void;
}

export const UpdateDialog = ({ gateway, onUpdate, onClosed }: UpdateDialogProps) => {
	const styles = useStepDialogStyles();
	const modal = usePluginRegistration((state) => state.updateModal);
	const closeUpdateModal = usePluginRegistration((state) => state.closeUpdateModal);
	const [shown, setShown] = useState<UpdateModal | null>(null);
	const [entered, setEntered] = useState(false);
	if (modal !== null && modal !== shown) {
		setShown(modal);
	}
	return (
		<Dialog
			open={modal !== null}
			surfaceMotion={{
				onMotionFinish: (_, data) => {
					setEntered(data.direction === "enter");
					if (data.direction === "exit") {
						onClosed();
					}
				},
			}}
			onOpenChange={(_, data) => {
				if (!data.open && modal?.busy === null) {
					closeUpdateModal(modal.visit);
				}
			}}>
			<DialogSurface className={styles.surface}>
				{shown ? <UpdateDialogBody key={shown.visit} modal={shown} gateway={gateway} entered={entered} onUpdate={onUpdate} /> : null}
			</DialogSurface>
		</Dialog>
	);
};
