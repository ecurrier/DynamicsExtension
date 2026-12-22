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
	MessageBarActions,
	MessageBarBody,
	Spinner,
	Text,
} from "@fluentui/react-components";
import { ArrowUpload20Regular, Dismiss24Regular, FolderOpen20Regular } from "@fluentui/react-icons";
import { useEffect, useRef, useState } from "react";

import { describeError, type PickedFile } from "@/shared/lib";
import { ownPublisherPrefix } from "@/shared/lib/pluginRegistration";
import { type Registration } from "@/shared/types";

import { BuiltFileZone } from "./BuiltFileZone";
import { type PluginRegistrationGateway, type RegistrationSolutionChoice, useBuiltFile, usePackageIdentity } from "./hooks";
import {
	NO_PACKAGE_SOLUTION,
	PACKAGE_NOTE,
	PACKAGE_SOLUTION_NEEDED,
	type PackageRegistration,
	packageSolutionOptions,
	REGISTER_PACKAGE_TEXT,
	registeredAlreadyText,
	type RegisterPackageModal,
	reviewPackage,
	SOLUTIONS_NOT_READ,
	unreadablePackage,
	UPDATE_PHASE_TEXTS,
	updateLabel,
	type UpdateTarget,
} from "./lib";
import { PackageFacts } from "./PackageFacts";
import { useStepDialogStyles } from "./stepDialogStyles";
import { StepFailureBar } from "./StepFailureBar";
import { usePluginRegistration } from "./store";

interface RegisterPackageDialogProps {
	gateway: PluginRegistrationGateway;
	registration: Registration | undefined;
	solution: RegistrationSolutionChoice;
	onRegister: (picked: PickedFile, plan: PackageRegistration) => void;
	onUpdateInstead: (target: UpdateTarget, picked: PickedFile) => void;
	onClosed: () => void;
}

interface RegisterPackageBodyProps extends Omit<RegisterPackageDialogProps, "onClosed"> {
	modal: RegisterPackageModal;
	entered: boolean;
}

const RegisterPackageBody = ({ modal, entered, gateway, registration, solution, onRegister, onUpdateInstead }: RegisterPackageBodyProps) => {
	const styles = useStepDialogStyles();
	const patchRegisterPackageModal = usePluginRegistration((state) => state.patchRegisterPackageModal);
	const { visit, busy, failure } = modal;
	const idle = busy === null;
	const builtFile = useBuiltFile("package", { onPicked: () => patchRegisterPackageModal(visit, { failure: null }) });
	const { picked, choose } = builtFile;
	const { data: identity, error: unreadable } = usePackageIdentity(picked?.file ?? null);
	const needsSolution = solution.ready && ownPublisherPrefix(solution.solution) === null;
	const [choosesSolution, setChoosesSolution] = useState(needsSolution);
	if (needsSolution && !choosesSolution) {
		setChoosesSolution(true);
	}
	const review = identity ? reviewPackage({ identity, solution: solution.ready ? solution.solution : null, registration }) : null;
	const registered = idle ? (review?.registered ?? null) : null;
	const plan = review?.plan ?? null;
	const chooseButton = useRef<HTMLButtonElement>(null);
	const updateButton = useRef<HTMLButtonElement>(null);
	const registerButton = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (entered) {
			(updateButton.current ?? (registerButton.current?.disabled === false ? registerButton.current : chooseButton.current))?.focus();
		}
	}, [entered, identity]);

	return (
		<DialogBody>
			<DialogTitle
				action={
					<DialogTrigger action="close">
						<Button appearance="subtle" aria-label="Close" icon={<Dismiss24Regular />} disabled={!idle} />
					</DialogTrigger>
				}>
				{REGISTER_PACKAGE_TEXT}
			</DialogTitle>
			<DialogContent className={styles.content}>
				{failure ? <StepFailureBar failure={failure} /> : null}
				<div className={styles.scroller}>
					<BuiltFileZone builtFile={builtFile} disabled={!idle} />
					{unreadable ? <StepFailureBar failure={unreadablePackage(describeError(unreadable))} /> : null}
					{picked && !unreadable ? (
						<>
							<PackageFacts
								identity={identity}
								name={review?.name ?? null}
								solution={solution}
								choosesSolution={choosesSolution}
								disabled={!idle}
							/>
							{needsSolution ? (
								<Text>{packageSolutionOptions(solution.solutions).length > 0 ? PACKAGE_SOLUTION_NEEDED : NO_PACKAGE_SOLUTION}</Text>
							) : null}
							{solution.error ? <StepFailureBar failure={{ title: SOLUTIONS_NOT_READ, summary: null, message: solution.error }} /> : null}
							{review?.problem ? (
								<MessageBar intent="error" layout="multiline" className={styles.bar}>
									<MessageBarBody>{review.problem}</MessageBarBody>
								</MessageBar>
							) : null}
							{registered ? (
								<MessageBar intent="info" className={styles.bar}>
									<MessageBarBody>{registeredAlreadyText(review?.name ?? registered.name, registered)}</MessageBarBody>
									<MessageBarActions>
										<Button ref={updateButton} onClick={() => onUpdateInstead(registered, picked)}>
											{updateLabel(registered)}
										</Button>
									</MessageBarActions>
								</MessageBar>
							) : null}
							{plan && idle ? (
								<Text size={200} className={styles.quiet}>
									{PACKAGE_NOTE}
								</Text>
							) : null}
						</>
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
					ref={registerButton}
					appearance="primary"
					icon={<ArrowUpload20Regular />}
					disabled={idle && (!plan || !gateway.ready)}
					disabledFocusable={!idle}
					onClick={() => (picked && plan && idle ? onRegister(picked, plan) : undefined)}>
					{REGISTER_PACKAGE_TEXT}
				</Button>
			</DialogActions>
		</DialogBody>
	);
};

export const RegisterPackageDialog = ({ onClosed, ...props }: RegisterPackageDialogProps) => {
	const styles = useStepDialogStyles();
	const modal = usePluginRegistration((state) => state.registerPackageModal);
	const closeRegisterPackageModal = usePluginRegistration((state) => state.closeRegisterPackageModal);
	const [shown, setShown] = useState<RegisterPackageModal | null>(null);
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
					closeRegisterPackageModal(modal.visit);
				}
			}}>
			<DialogSurface className={styles.surface}>
				{shown ? <RegisterPackageBody key={shown.visit} modal={shown} entered={entered} {...props} /> : null}
			</DialogSurface>
		</Dialog>
	);
};
