import {
	Button,
	Dialog,
	DialogActions,
	DialogBody,
	DialogContent,
	DialogSurface,
	DialogTitle,
	DialogTrigger,
	makeStyles,
	MessageBar,
	MessageBarBody,
	MessageBarTitle,
	Text,
	tokens,
} from "@fluentui/react-components";
import { Delete20Regular, Dismiss24Regular } from "@fluentui/react-icons";
import { useMemo, useState } from "react";

import { hasStepDraftProblems, stepBindingChanged, stepDraftProblems, stepSavePlan } from "@/shared/lib/pluginRegistration";
import { type Registration, type StepDraftChange, type StepSaveWrite } from "@/shared/types";

import { type PluginRegistrationGateway, type RegistrationSolutionChoice, useStepBinding, useStepLayers } from "./hooks";
import { loadedSecureConfiguration, managedStepNotice, STEP_MISSING, type StepModal, stepModalSubtitle, stepModalTitle } from "./lib";
import { StepForm } from "./StepForm";
import { StepImages } from "./StepImages";
import { StepSolutions } from "./StepSolutions";
import { usePluginRegistration } from "./store";

const useStyles = makeStyles({
	surface: {
		width: "620px",
		maxWidth: "calc(100vw - 32px)",
	},
	subtitle: {
		display: "block",
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase300,
		fontWeight: tokens.fontWeightRegular,
		lineHeight: tokens.lineHeightBase300,
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
	},
	content: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalM,
		minHeight: 0,
		overflowY: "hidden",
		paddingTop: tokens.spacingVerticalXS,
	},
	scroller: {
		display: "flex",
		flexDirection: "column",
		flexGrow: 1,
		rowGap: tokens.spacingVerticalM,
		minHeight: 0,
		overflowY: "auto",
		margin: `calc(${tokens.strokeWidthThick} * -1)`,
		padding: tokens.strokeWidthThick,
	},
	bar: {
		flexShrink: 0,
	},
	platform: {
		display: "block",
		marginTop: tokens.spacingVerticalXS,
		overflowWrap: "anywhere",
	},
	quiet: {
		color: tokens.colorNeutralForeground3,
	},
});

interface StepDialogBodyProps {
	modal: StepModal;
	gateway: PluginRegistrationGateway;
	registration: Registration;
	solution: RegistrationSolutionChoice;
	onSave: (writes: readonly StepSaveWrite[]) => void;
	onDelete: () => void;
}

const StepDialogBody = ({ modal, gateway, registration, solution, onSave, onDelete }: StepDialogBodyProps) => {
	const styles = useStyles();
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

	return (
		<DialogBody>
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
				{failure ? (
					<MessageBar intent="error" layout="multiline" className={styles.bar}>
						<MessageBarBody>
							<MessageBarTitle>{failure.title}</MessageBarTitle>
							{failure.summary}
							<span className={styles.platform}>{failure.message}</span>
						</MessageBarBody>
					</MessageBar>
				) : null}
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

interface StepDialogProps {
	gateway: PluginRegistrationGateway;
	registration: Registration | undefined;
	solution: RegistrationSolutionChoice;
	onSave: (writes: readonly StepSaveWrite[]) => void;
	onDelete: () => void;
	onClosed: (stepId: string) => void;
}

export const StepDialog = ({ gateway, registration, solution, onSave, onDelete, onClosed }: StepDialogProps) => {
	const styles = useStyles();
	const modal = usePluginRegistration((state) => state.stepModal);
	const closeStepModal = usePluginRegistration((state) => state.closeStepModal);
	const [shown, setShown] = useState(modal);
	if (modal !== null && modal !== shown) {
		setShown(modal);
	}
	return (
		<Dialog
			open={modal !== null}
			surfaceMotion={{
				onMotionFinish: (_, data) => {
					if (data.direction === "exit" && shown && modal === null) {
						onClosed(shown.stepId);
					}
				},
			}}
			onOpenChange={(_, data) => {
				if (!data.open && modal?.busy === null) {
					closeStepModal(modal.visit);
				}
			}}>
			<DialogSurface className={styles.surface}>
				{shown && registration ? (
					<StepDialogBody
						key={shown.visit}
						modal={shown}
						gateway={gateway}
						registration={registration}
						solution={solution}
						onSave={onSave}
						onDelete={onDelete}
					/>
				) : null}
			</DialogSurface>
		</Dialog>
	);
};
