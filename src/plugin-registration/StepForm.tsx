import {
	Accordion,
	AccordionHeader,
	AccordionItem,
	AccordionPanel,
	Field,
	Input,
	makeStyles,
	MessageBar,
	MessageBarBody,
	Switch,
	Textarea,
	tokens,
} from "@fluentui/react-components";
import { type ReactNode, useMemo, useState } from "react";

import { MultiSelectPicker, SearchPicker } from "@/shared/components";
import { type ConnectionTarget } from "@/shared/connections";
import {
	derivedStepName,
	holdsTableColumns,
	showsFilteringColumns,
	type StepDraftProblems,
	toExecutionOrder,
	withStepMessage,
	withStepMode,
	withStepPluginType,
	withStepStage,
	withStepTable,
} from "@/shared/lib/pluginRegistration";
import { type Registration, STEP_MODE, type StepDraft, type StepDraftChange } from "@/shared/types";

import { useStepFormSources } from "./hooks";
import {
	draftWarningTexts,
	type LoadedSecureConfiguration,
	MODE_OPTIONS,
	modeText,
	moreOptionsCaption,
	moreOptionsSet,
	NO_TABLE_TEXT,
	pluginTypeOptions,
	secureConfigurationShownAsSet,
	STAGE_OPTIONS,
	stageText,
	tableFromPicker,
	tablePickerValue,
} from "./lib";
import { RunAsUserField } from "./RunAsUserField";
import { SecureConfigurationField } from "./SecureConfigurationField";

const NARROW_FORM = "@container (max-width: 460px)";

const MORE_OPTIONS = "more";

const useStyles = makeStyles({
	root: {
		containerType: "inline-size",
		minWidth: 0,
		margin: 0,
		padding: 0,
		border: "none",
	},
	form: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalM,
		minWidth: 0,
	},
	two: {
		display: "grid",
		gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
		columnGap: tokens.spacingHorizontalM,
		rowGap: tokens.spacingVerticalM,
		alignItems: "start",
		[NARROW_FORM]: {
			gridTemplateColumns: "minmax(0, 1fr)",
		},
	},
	three: {
		display: "grid",
		gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) 124px",
		columnGap: tokens.spacingHorizontalM,
		rowGap: tokens.spacingVerticalM,
		alignItems: "start",
		[NARROW_FORM]: {
			gridTemplateColumns: "minmax(0, 1fr)",
		},
	},
	fill: {
		width: "100%",
		minWidth: 0,
	},
	bar: {
		flexShrink: 0,
	},
	warnings: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalXS,
		margin: 0,
		paddingLeft: 0,
		listStyleType: "none",
	},
	more: {
		borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
		paddingTop: tokens.spacingVerticalXS,
	},
	moreButton: {
		paddingLeft: 0,
		paddingRight: 0,
	},
	moreTitle: {
		fontWeight: tokens.fontWeightSemibold,
	},
	moreCaption: {
		marginLeft: tokens.spacingHorizontalS,
		color: tokens.colorNeutralForeground3,
	},
	morePanel: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalM,
		margin: 0,
		paddingTop: tokens.spacingVerticalS,
		paddingBottom: tokens.spacingVerticalXS,
	},
	switch: {
		alignSelf: "flex-start",
		marginLeft: `calc(${tokens.spacingHorizontalS} * -1)`,
	},
	columnList: {
		maxHeight: "280px",
	},
	configuration: {
		fontFamily: tokens.fontFamilyMonospace,
		fontSize: tokens.fontSizeBase200,
	},
});

export interface StepFormProps {
	draft: StepDraft;
	onChange: (change: StepDraftChange) => void;
	connection: ConnectionTarget;
	registration: Registration;
	stepId: string | null;
	problems: StepDraftProblems;
	secureConfiguration: LoadedSecureConfiguration;
	hasSecureConfiguration: boolean;
	secureConfigurationHint?: string;
	moreOptionsProblem?: boolean;
	disabled?: boolean;
	images?: ReactNode;
}

export const StepForm = ({
	draft,
	onChange,
	connection,
	registration,
	stepId,
	problems,
	secureConfiguration,
	hasSecureConfiguration,
	secureConfigurationHint,
	moreOptionsProblem = false,
	disabled = false,
	images,
}: StepFormProps) => {
	const styles = useStyles();
	const sources = useStepFormSources(connection, draft);
	const [moreOpened, setMoreOpened] = useState(false);
	const pluginTypeChoices = useMemo(() => pluginTypeOptions(registration), [registration]);
	const warnings = draftWarningTexts({ stepId, draft, registration });
	const moreProblem = moreOptionsProblem || problems.name !== undefined || problems.description !== undefined || secureConfiguration.state === "failed";
	const moreOpen = moreOpened || moreProblem;
	const moreSet = moreOptionsSet({ draft, secureConfigurationSet: secureConfigurationShownAsSet(secureConfiguration, draft, hasSecureConfiguration) });

	const pickPluginType = (id: string) => {
		const pluginType = registration.pluginTypes.find((candidate) => candidate.id === id);
		if (pluginType) {
			onChange(withStepPluginType(pluginType));
		}
	};

	const pickMessage = (id: string) => {
		const message = sources.messages.find((candidate) => candidate.id === id);
		if (message) {
			onChange(withStepMessage(message));
		}
	};

	const pickTable = (value: string) => {
		const table = tableFromPicker(value);
		onChange(withStepTable(table));
		if (table !== null && holdsTableColumns(draft)) {
			void sources
				.columnsOfTable(table)
				.then(onChange)
				.catch(() => undefined);
		}
	};

	return (
		<fieldset className={styles.root} disabled={disabled}>
			<div className={styles.form}>
				{warnings.length > 0 ? (
					<MessageBar intent="warning" layout="multiline" className={styles.bar}>
						<MessageBarBody>
							<ul className={styles.warnings}>
								{warnings.map((text) => (
									<li key={text}>{text}</li>
								))}
							</ul>
						</MessageBarBody>
					</MessageBar>
				) : null}
				<Field label="Plug-in Type" required>
					<SearchPicker
						label="Plug-in Type"
						value={draft.pluginTypeId === "" ? null : draft.pluginTypeId}
						text={draft.pluginTypeName}
						options={pluginTypeChoices}
						placeholder="Type to find a Plug-in Type"
						onPick={pickPluginType}
					/>
				</Field>
				<div className={styles.two}>
					<Field label="Message" required>
						<SearchPicker
							label="Message"
							value={sources.messageValue}
							text={draft.message}
							options={sources.messageChoices}
							placeholder="Type to find a message"
							onPick={pickMessage}
						/>
					</Field>
					<Field label="Primary table" validationState={problems.table ? "error" : "none"} validationMessage={problems.table}>
						<SearchPicker
							label="Primary table"
							value={tablePickerValue(draft.table)}
							text={draft.table ?? NO_TABLE_TEXT}
							options={sources.tableChoices}
							placeholder={NO_TABLE_TEXT}
							onPick={pickTable}
						/>
					</Field>
				</div>
				{showsFilteringColumns(draft) ? (
					<MultiSelectPicker
						label="Filtering columns"
						options={sources.columnChoices}
						selected={draft.filteringColumns}
						placeholder="Type to find a Column"
						listClassName={styles.columnList}
						disabled={draft.table === null}
						hint={draft.table === null ? "Select a Primary table to choose Columns." : undefined}
						onChange={(filteringColumns) => onChange({ filteringColumns })}
					/>
				) : null}
				<div className={styles.three}>
					<Field label="Stage">
						<SearchPicker
							label="Stage"
							value={String(draft.stage)}
							text={stageText(draft.stage)}
							options={STAGE_OPTIONS}
							onPick={(value) => onChange((current) => withStepStage(current, Number(value)))}
						/>
					</Field>
					<Field label="Execution mode">
						<SearchPicker
							label="Execution mode"
							value={String(draft.mode)}
							text={modeText(draft.mode)}
							options={MODE_OPTIONS}
							onPick={(value) => onChange((current) => withStepMode(current, Number(value)))}
						/>
					</Field>
					<Field label="Execution order" validationState={problems.executionOrder ? "error" : "none"} validationMessage={problems.executionOrder}>
						<Input
							className={styles.fill}
							type="number"
							min={1}
							value={draft.executionOrder === null ? "" : String(draft.executionOrder)}
							onChange={(_, data) => onChange({ executionOrder: toExecutionOrder(data.value) })}
						/>
					</Field>
				</div>
				{images}
				<Accordion
					className={styles.more}
					collapsible
					openItems={moreOpen ? [MORE_OPTIONS] : []}
					onToggle={(_, data) => setMoreOpened(data.openItems.includes(MORE_OPTIONS))}>
					<AccordionItem value={MORE_OPTIONS}>
						<AccordionHeader button={{ className: styles.moreButton }}>
							<span className={styles.moreTitle}>More options</span>
							<span className={styles.moreCaption}>{moreOptionsCaption(moreSet)}</span>
						</AccordionHeader>
						<AccordionPanel className={styles.morePanel}>
							<Field label="Step name" validationState={problems.name ? "error" : "none"} validationMessage={problems.name}>
								<Input placeholder={derivedStepName(draft)} value={draft.name} onChange={(_, data) => onChange({ name: data.value })} />
							</Field>
							<RunAsUserField connection={connection} value={draft.runAsUser} onChange={(runAsUser) => onChange({ runAsUser })} />
							<Field label="Description" validationState={problems.description ? "error" : "none"} validationMessage={problems.description}>
								<Input value={draft.description} onChange={(_, data) => onChange({ description: data.value })} />
							</Field>
							{draft.mode === STEP_MODE.Asynchronous ? (
								<Switch
									className={styles.switch}
									label="Delete AsyncOperation if StatusCode = Successful"
									checked={draft.asyncAutoDelete}
									onChange={(_, data) => onChange({ asyncAutoDelete: data.checked })}
								/>
							) : null}
							<Field label="Unsecure configuration">
								<Textarea
									textarea={{ className: styles.configuration }}
									resize="vertical"
									rows={3}
									value={draft.unsecureConfiguration}
									onChange={(_, data) => onChange({ unsecureConfiguration: data.value })}
								/>
							</Field>
							<SecureConfigurationField
								loaded={secureConfiguration}
								draft={draft.secureConfiguration}
								hint={secureConfigurationHint}
								onChange={(next) => onChange({ secureConfiguration: next })}
							/>
						</AccordionPanel>
					</AccordionItem>
				</Accordion>
			</div>
		</fieldset>
	);
};
