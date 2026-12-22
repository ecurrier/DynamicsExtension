import { Button, Field, makeStyles, Spinner, Text, Textarea, tokens } from "@fluentui/react-components";
import { useState } from "react";

import { type SecureConfigurationDraft } from "@/shared/types";

import { type LoadedSecureConfiguration } from "./lib";

const LABEL = "Secure configuration";

const UNCHANGED: SecureConfigurationDraft = { kind: "unchanged" };

const useStyles = makeStyles({
	text: {
		fontFamily: tokens.fontFamilyMonospace,
		fontSize: tokens.fontSizeBase200,
	},
	state: {
		display: "flex",
		flexDirection: "column",
		alignItems: "flex-start",
		rowGap: tokens.spacingVerticalS,
		paddingTop: tokens.spacingVerticalXXS,
	},
	buttons: {
		display: "flex",
		columnGap: tokens.spacingHorizontalS,
	},
	replacement: {
		display: "flex",
		flexDirection: "column",
		alignItems: "flex-start",
		rowGap: tokens.spacingVerticalXS,
	},
	fill: {
		width: "100%",
	},
});

interface SecureConfigurationFieldProps {
	loaded: LoadedSecureConfiguration;
	draft: SecureConfigurationDraft;
	hint?: string;
	onChange: (draft: SecureConfigurationDraft) => void;
}

export const SecureConfigurationField = ({ loaded, draft, hint, onChange }: SecureConfigurationFieldProps) => {
	const styles = useStyles();
	const [kept, setKept] = useState(false);
	const replace = (value: string) => onChange({ kind: "replace", value });
	const keep = (autoFocus: boolean) => (
		<Button
			size="small"
			autoFocus={autoFocus}
			onClick={() => {
				setKept(true);
				onChange(UNCHANGED);
			}}>
			Keep the current value
		</Button>
	);

	if (loaded.state === "loading") {
		return (
			<Field label={LABEL}>
				<div className={styles.state}>
					<Spinner size="tiny" label="Reading the secure configuration..." labelPosition="after" />
				</div>
			</Field>
		);
	}
	if (loaded.state === "failed") {
		return (
			<Field label={LABEL} validationState="error" validationMessage={`The secure configuration could not be read. ${loaded.message}`}>
				<div />
			</Field>
		);
	}
	if (loaded.state === "unreadable" && draft.kind === "unchanged") {
		return (
			<Field label={LABEL}>
				<div className={styles.state}>
					<Text>A secure configuration is set. Only a system administrator can read it.</Text>
					<div className={styles.buttons}>
						<Button size="small" autoFocus={kept} onClick={() => replace("")}>
							Replace
						</Button>
						<Button size="small" onClick={() => onChange({ kind: "clear" })}>
							Clear
						</Button>
					</div>
				</div>
			</Field>
		);
	}
	if (loaded.state === "unreadable" && draft.kind === "clear") {
		return (
			<Field label={LABEL}>
				<div className={styles.state}>
					<Text>Save removes the secure configuration from the step.</Text>
					{keep(true)}
				</div>
			</Field>
		);
	}
	if (loaded.state === "unreadable") {
		return (
			<Field label={LABEL} hint="Save replaces the secure configuration that is set with this text.">
				<div className={styles.replacement}>
					<Textarea
						autoFocus
						className={styles.fill}
						textarea={{ className: styles.text }}
						resize="vertical"
						rows={3}
						value={draft.kind === "replace" ? draft.value : ""}
						onChange={(_, data) => replace(data.value)}
					/>
					{keep(false)}
				</div>
			</Field>
		);
	}
	const stored = loaded.state === "readable" ? loaded.value : "";
	const shown = draft.kind === "replace" ? draft.value : draft.kind === "clear" ? "" : stored;
	return (
		<Field label={LABEL} hint={hint}>
			<Textarea textarea={{ className: styles.text }} resize="vertical" rows={3} value={shown} onChange={(_, data) => replace(data.value)} />
		</Field>
	);
};
