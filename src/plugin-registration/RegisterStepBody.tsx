import { Button, DialogActions, DialogBody, DialogContent, DialogTitle, DialogTrigger } from "@fluentui/react-components";
import { Dismiss24Regular } from "@fluentui/react-icons";
import { useEffect, useMemo, useRef, useState } from "react";

import { canRegisterStep, NO_STEP_BINDING, stepDraftProblems, stepRegisterPlan } from "@/shared/lib/pluginRegistration";
import { type Registration, type StepDraftChange, type StepRegisterPlan, type StepSecureConfiguration } from "@/shared/types";

import { useStepBinding } from "./hooks";
import { firstEmptyStepField, focusStepField, REGISTER_TITLE, type RegisterModal, registerModalSubtitle, SECURE_CONFIGURATION_NOT_COPIED } from "./lib";
import { useStepDialogStyles } from "./stepDialogStyles";
import { StepFailureBar } from "./StepFailureBar";
import { StepForm } from "./StepForm";
import { StepImages } from "./StepImages";
import { usePluginRegistration } from "./store";

const NO_SECURE_CONFIGURATION: StepSecureConfiguration = { state: "none" };

interface RegisterStepBodyProps {
	modal: RegisterModal;
	registration: Registration;
	entered: boolean;
	onRegister: (plan: StepRegisterPlan) => void;
}

export const RegisterStepBody = ({ modal, registration, entered, onRegister }: RegisterStepBodyProps) => {
	const styles = useStepDialogStyles();
	const connection = usePluginRegistration((state) => state.connection);
	const changeRegisterDraft = usePluginRegistration((state) => state.changeRegisterDraft);
	const { visit, draft, sourceStepId, busy, failure } = modal;
	const change = (next: StepDraftChange) => changeRegisterDraft(visit, next);
	const binding = useStepBinding(connection, NO_STEP_BINDING, draft);
	const problems = useMemo(() => stepDraftProblems({ draft, binding }), [draft, binding]);
	const plan = useMemo(() => stepRegisterPlan({ draft, binding }), [draft, binding]);
	const canRegister = !busy && plan !== null && canRegisterStep({ draft, binding, problems });
	const subtitle = registerModalSubtitle(sourceStepId === null ? undefined : registration.steps.find((step) => step.id === sourceStepId));
	const body = useRef<HTMLDivElement>(null);
	const [firstField] = useState(() => firstEmptyStepField(draft));

	useEffect(() => {
		if (entered) {
			focusStepField(body.current, firstField);
		}
	}, [entered, firstField]);

	return (
		<DialogBody ref={body}>
			<DialogTitle
				action={
					<DialogTrigger action="close">
						<Button appearance="subtle" aria-label="Close" icon={<Dismiss24Regular />} disabled={busy} />
					</DialogTrigger>
				}>
				{REGISTER_TITLE}
				{subtitle ? (
					<span className={styles.subtitle} title={subtitle}>
						{subtitle}
					</span>
				) : null}
			</DialogTitle>
			<DialogContent className={styles.content}>
				{failure ? <StepFailureBar failure={failure} /> : null}
				<div className={styles.scroller}>
					<StepForm
						draft={draft}
						onChange={change}
						connection={connection}
						registration={registration}
						stepId={null}
						problems={problems}
						secureConfiguration={NO_SECURE_CONFIGURATION}
						hasSecureConfiguration={false}
						secureConfigurationHint={modal.secureConfigurationLeftOut ? SECURE_CONFIGURATION_NOT_COPIED : undefined}
						moreOptionsProblem={failure?.inMoreOptions === true}
						disabled={busy}
						images={<StepImages draft={draft} onChange={change} connection={connection} problems={problems.images} />}
					/>
				</div>
			</DialogContent>
			<DialogActions position="end">
				<DialogTrigger action="close">
					<Button appearance="secondary" disabled={busy}>
						Cancel
					</Button>
				</DialogTrigger>
				<Button appearance="primary" disabled={!canRegister} onClick={() => (plan ? onRegister(plan) : undefined)}>
					{busy ? "Registering..." : REGISTER_TITLE}
				</Button>
			</DialogActions>
		</DialogBody>
	);
};
