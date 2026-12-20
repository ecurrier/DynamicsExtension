import { Button, makeStyles, MessageBar, MessageBarBody, MessageBarTitle, Spinner, Text, tokens } from "@fluentui/react-components";
import { Add20Regular } from "@fluentui/react-icons";

import { EmptyState, type ExplainerStep, PageRequirementGate, StepExplainer } from "@/shared/components";
import { describeError } from "@/shared/lib";

import { useRegistrationActions } from "./actions";
import { type PluginRegistrationGateway, type useRegistration } from "./hooks";
import { isEmptyRegistration, REGISTER_PACKAGE_TEXT, type TableNames } from "./lib";
import { RegistrationList } from "./RegistrationList";

const REGISTRATION_STEPS: ExplainerStep[] = [
	{ title: "Register a Package", text: "A Package holds the Assemblies and Plug-in Types of one build." },
	{ title: "Register Plug-in Steps", text: "A Plug-in Step runs a Plug-in Type on a message of a Table." },
	{ title: "Read the Registration", text: "This list shows each Package, Assembly, Plug-in Type, Plug-in Step and Image." },
];

const useStyles = makeStyles({
	empty: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalXL,
		padding: tokens.spacingHorizontalXL,
		backgroundColor: tokens.colorNeutralBackground1,
		border: `1px solid ${tokens.colorNeutralStroke2}`,
		borderRadius: tokens.borderRadiusLarge,
	},
	action: {
		alignSelf: "flex-start",
	},
	loading: {
		padding: tokens.spacingVerticalXXL,
	},
});

interface RegistrationContentProps {
	gateway: PluginRegistrationGateway;
	registration: ReturnType<typeof useRegistration>;
	tableNames: TableNames;
}

const RegistrationContent = ({ gateway, registration, tableNames }: RegistrationContentProps) => {
	const styles = useStyles();
	const { openRegisterPackage } = useRegistrationActions();
	if (registration.isError) {
		return (
			<MessageBar intent="error" layout="multiline">
				<MessageBarBody>
					<MessageBarTitle>Cannot read the Registration</MessageBarTitle>
					{describeError(registration.error)}
				</MessageBarBody>
			</MessageBar>
		);
	}
	if (!registration.data) {
		return gateway.ready ? <Spinner className={styles.loading} label="Loading the Registration..." /> : null;
	}
	if (isEmptyRegistration(registration.data)) {
		return (
			<section className={styles.empty} aria-label="How Plug-in Registration works">
				<Text weight="semibold" size={400}>
					Nothing is registered in this Environment
				</Text>
				<StepExplainer steps={REGISTRATION_STEPS} />
				<Button appearance="primary" className={styles.action} icon={<Add20Regular />} onClick={openRegisterPackage}>
					{REGISTER_PACKAGE_TEXT}
				</Button>
			</section>
		);
	}
	return <RegistrationList registration={registration.data} tableNames={tableNames} />;
};

interface RegistrationBodyProps extends RegistrationContentProps {
	environmentMissing: boolean;
}

export const RegistrationBody = ({ environmentMissing, ...props }: RegistrationBodyProps) => {
	if (props.gateway.mode === "page") {
		return (
			<PageRequirementGate requires="model-driven-app">
				<RegistrationContent {...props} />
			</PageRequirementGate>
		);
	}
	if (environmentMissing) {
		return (
			<EmptyState title="The selected Environment does not exist" intent="warning">
				Select a different Connection.
			</EmptyState>
		);
	}
	return <RegistrationContent {...props} />;
};
