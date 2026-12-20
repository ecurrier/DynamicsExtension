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
	Text,
	Tooltip,
} from "@fluentui/react-components";
import { Copy20Regular, Delete20Regular, Dismiss24Regular } from "@fluentui/react-icons";
import { useEffect, useMemo, useRef, useState } from "react";

import { hasStepDraftProblems, stepBindingChanged, stepDraftProblems, stepSavePlan } from "@/shared/lib/pluginRegistration";
import { type Registration, type StepDraftChange, type StepRegisterPlan, type StepSaveWrite } from "@/shared/types";

import { type PluginRegistrationGateway, type RegistrationSolutionChoice, useStepBinding, useStepLayers } from "./hooks";
import {
	DUPLICATE_BLOCKED,
	focusStepField,
	loadedSecureConfiguration,
	managedStepNotice,
	type RegisterModal,
	STEP_MISSING,
	type StepModal,
	stepModalSubtitle,
	stepModalTitle,
} from "./lib";
import { RegisterStepBody } from "./RegisterStepBody";
import { useStepDialogStyles } from "./stepDialogStyles";
import { StepFailureBar } from "./StepFailureBar";
import { StepForm } from "./StepForm";
import { StepImages } from "./StepImages";
import { StepSolutions } from "./StepSolutions";
import { usePluginRegistration } from "./store";

interface StepDialogBodyProps {
	modal: StepModal;
	gateway: PluginRegistrationGateway;
	registration: Registration;
	solution: RegistrationSolutionChoice;
	onSave: (writes: readonly StepSaveWrite[]) => void;
	onDelete: () => void;
	onDuplicate: () => void;
}

const StepDialogBody = ({ modal, gateway, registration, solution, onSave, onDelete, onDuplicate }: StepDialogBodyProps) => {
	const styles = useStepDialogStyles();
	const [duplicateTip, setDuplicateTip] = useState(false);
	const connection = usePluginRegistration((state) => state.connection);
	const changeStepDraft = usePluginRegistration((state) => state.changeStepDraft);
	const { visit, original, draft, busy, failure, missing } = modal;
	const change = (next: StepDraftChange) => changeStepDraft(visit, next);
	const binding = useStepBinding(connection, original, draft);
	const layers = useStepLayers(gateway, original.isManaged ? original.id : null);
	const secureConfiguration = loadedSecureConfiguration(modal.secureConfiguration);
	const problems = useMemo(() => stepDraftProblems({ draft, binding, original }), [draft, binding, original]);
	const writes = useMemo(() => stepSavePlan({ original, draft, binding, secureConfiguration }), [original, draft, binding, secureConfiguration]);
	const changed = writes.length > 0 || stepBindingChanged(original, draft);
	const canSave = changed && busy === null && !missing && binding.state !== "pending" && !hasStepDraftProblems(problems);
	const managed = original.isManaged && !modal.wrote ? managedStepNotice(layers.data) : null;
	const body = useRef<HTMLDivElement>(null);

	const idle = busy === null;

	useEffect(() => focusStepField(body.current, null), [idle]);

	return (
		<DialogBody ref={body}>
			<DialogTitle
				action={
					<DialogTrigger action="close">
						<Button appearance="subtle" aria-label="Close" icon={<Dismiss24Regular />} disabled={busy !== null} />
					</DialogTrigger>
				}>
				{stepModalTitle(original)}
				<span className={styles.subtitle} title={original.pluginTypeName}>
					{stepModalSubtitle(original)}
				</span>
			</DialogTitle>
			<DialogContent className={styles.content}>
				{failure ? <StepFailureBar failure={failure} /> : null}
				{missing ? (
					<MessageBar intent="error" layout="multiline" className={styles.bar}>
						<MessageBarBody>
							<MessageBarTitle>{STEP_MISSING.title}</MessageBarTitle>
							{STEP_MISSING.text}
						</MessageBarBody>
					</MessageBar>
				) : null}
				<div className={styles.scroller}>
					{managed ? (
						<MessageBar intent="warning" layout="multiline" className={styles.bar}>
							<MessageBarBody>
								<MessageBarTitle>{managed.title}</MessageBarTitle>
								{managed.text}
							</MessageBarBody>
						</MessageBar>
					) : null}
					{original.isManaged && layers.data?.unavailable ? (
						<Text size={200} className={styles.quiet}>
							Solution layers could not be checked: {layers.data.unavailable}
						</Text>
					) : null}
					<StepForm
						draft={draft}
						onChange={change}
						connection={connection}
						registration={registration}
						stepId={original.id}
						problems={problems}
						secureConfiguration={modal.secureConfiguration}
						hasSecureConfiguration={original.hasSecureConfiguration}
						moreOptionsProblem={failure?.inMoreOptions === true}
						disabled={busy !== null || missing}
						images={<StepImages draft={draft} onChange={change} connection={connection} problems={problems.images} />}
					/>
					{missing ? null : (
						<StepSolutions gateway={gateway} stepId={original.id} chosen={solution.ready ? solution.solution : null} disabled={busy !== null} />
					)}
				</div>
			</DialogContent>
			<DialogActions position="start">
				<Button appearance="subtle" icon={<Delete20Regular />} disabled={busy !== null || missing} onClick={onDelete}>
					{busy === "deleting" ? "Deleting..." : "Delete"}
				</Button>
				<Tooltip
					content={DUPLICATE_BLOCKED}
					relationship="description"
					withArrow
					visible={changed && duplicateTip}
					onVisibleChange={(_, data) => setDuplicateTip(data.visible)}>
					<Button
						appearance="subtle"
						icon={<Copy20Regular />}
						disabled={busy !== null || missing}
						disabledFocusable={changed}
						onClick={changed ? undefined : onDuplicate}>
						Duplicate
					</Button>
				</Tooltip>
			</DialogActions>
			<DialogActions position="end">
				<DialogTrigger action="close">
					<Button appearance="secondary" disabled={busy !== null}>
						Cancel
					</Button>
				</DialogTrigger>
				<Button appearance="primary" disabled={!canSave} onClick={() => onSave(writes)}>
					{busy === "saving" ? "Saving..." : "Save"}
				</Button>
			</DialogActions>
		</DialogBody>
	);
};

type ShownModal = { kind: "edit"; modal: StepModal } | { kind: "register"; modal: RegisterModal };

interface StepDialogProps {
	gateway: PluginRegistrationGateway;
	registration: Registration | undefined;
	solution: RegistrationSolutionChoice;
	onSave: (writes: readonly StepSaveWrite[]) => void;
	onDelete: () => void;
	onDuplicate: () => void;
	onRegister: (plan: StepRegisterPlan) => void;
	onClosed: (stepId: string | null) => void;
}

export const StepDialog = ({ gateway, registration, solution, onSave, onDelete, onDuplicate, onRegister, onClosed }: StepDialogProps) => {
	const styles = useStepDialogStyles();
	const modal = usePluginRegistration((state) => state.stepModal);
	const registerModal = usePluginRegistration((state) => state.registerModal);
	const closeStepModal = usePluginRegistration((state) => state.closeStepModal);
	const closeRegisterModal = usePluginRegistration((state) => state.closeRegisterModal);
	const [shown, setShown] = useState<ShownModal | null>(null);
	const [shownRegistration, setShownRegistration] = useState(registration);
	const [entered, setEntered] = useState(false);
	const current = registerModal ?? modal;
	if (current !== null && current !== shown?.modal) {
		setShown(registerModal ? { kind: "register", modal: registerModal } : modal ? { kind: "edit", modal } : null);
	}
	if (current !== null && registration !== shownRegistration) {
		setShownRegistration(registration);
	}
	return (
		<Dialog
			open={current !== null}
			surfaceMotion={{
				onMotionFinish: (_, data) => {
					setEntered(data.direction === "enter");
					if (data.direction === "exit" && shown && current === null) {
						onClosed(shown.kind === "edit" ? shown.modal.stepId : shown.modal.sourceStepId);
					}
				},
			}}
			onOpenChange={(_, data) => {
				if (data.open) {
					return;
				}
				if (registerModal) {
					if (!registerModal.busy) {
						closeRegisterModal(registerModal.visit);
					}
				} else if (modal?.busy === null) {
					closeStepModal(modal.visit);
				}
			}}>
			<DialogSurface className={styles.surface}>
				{shown?.kind === "edit" && shownRegistration ? (
					<StepDialogBody
						key={shown.modal.visit}
						modal={shown.modal}
						gateway={gateway}
						registration={shownRegistration}
						solution={solution}
						onSave={onSave}
						onDelete={onDelete}
						onDuplicate={onDuplicate}
					/>
				) : null}
				{shown?.kind === "register" && shownRegistration ? (
					<RegisterStepBody key={shown.modal.visit} modal={shown.modal} registration={shownRegistration} entered={entered} onRegister={onRegister} />
				) : null}
			</DialogSurface>
		</Dialog>
	);
};
