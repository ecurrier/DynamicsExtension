import { Button, makeStyles, mergeClasses, MessageBar, MessageBarBody, Text, tokens } from "@fluentui/react-components";
import { History20Regular } from "@fluentui/react-icons";
import { type DragEvent, type Ref, useState } from "react";

import { builtFileExtension } from "@/shared/lib/pluginRegistration";

import { type BuiltFile } from "./hooks";
import { fileFacts } from "./lib";

const useStyles = makeStyles({
	zone: {
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		rowGap: tokens.spacingVerticalS,
		flexShrink: 0,
		padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalL}`,
		border: `1px dashed ${tokens.colorNeutralStroke1}`,
		borderRadius: tokens.borderRadiusMedium,
		backgroundColor: tokens.colorNeutralBackground2,
		textAlign: "center",
	},
	dropping: {
		border: `1px dashed ${tokens.colorBrandStroke1}`,
		backgroundColor: tokens.colorBrandBackground2,
	},
	name: {
		fontFamily: tokens.fontFamilyMonospace,
		overflowWrap: "anywhere",
	},
	quiet: {
		color: tokens.colorNeutralForeground3,
	},
	bar: {
		flexShrink: 0,
	},
});

interface BuiltFileZoneProps {
	builtFile: BuiltFile;
	remembered?: FileSystemFileHandle | null;
	disabled: boolean;
	reuseRef?: Ref<HTMLButtonElement>;
}

const hasFiles = (transfer: DataTransfer): boolean => Array.from(transfer.types).includes("Files");

export const BuiltFileZone = ({ builtFile, remembered = null, disabled, reuseRef }: BuiltFileZoneProps) => {
	const styles = useStyles();
	const [dropping, setDropping] = useState(false);
	const { kind, picked, problem, drop, reuse } = builtFile;
	const offersReuse = remembered !== null && picked?.handle !== remembered;

	const onDragOver = (event: DragEvent<HTMLDivElement>) => {
		if (!hasFiles(event.dataTransfer)) {
			return;
		}
		event.preventDefault();
		event.dataTransfer.dropEffect = disabled ? "none" : "copy";
		setDropping(!disabled);
	};

	const onDrop = (event: DragEvent<HTMLDivElement>) => {
		setDropping(false);
		if (!hasFiles(event.dataTransfer)) {
			return;
		}
		event.preventDefault();
		if (!disabled) {
			drop(event.dataTransfer);
		}
	};

	return (
		<>
			<div
				className={mergeClasses(styles.zone, dropping && styles.dropping)}
				onDragOver={onDragOver}
				onDragLeave={() => setDropping(false)}
				onDrop={onDrop}>
				{picked ? (
					<>
						<Text className={styles.name}>{picked.file.name}</Text>
						<Text size={200} className={styles.quiet}>
							{fileFacts(picked.file)}
						</Text>
					</>
				) : null}
				{offersReuse ? (
					<Button
						ref={reuseRef}
						appearance={picked ? "secondary" : "primary"}
						icon={<History20Regular />}
						disabled={disabled}
						onClick={() => reuse(remembered)}>
						{`Update again from ${remembered.name}`}
					</Button>
				) : null}
				{picked ? null : (
					<Text
						className={
							offersReuse ? styles.quiet : undefined
						}>{`${offersReuse ? "Or drop" : "Drop"} a ${builtFileExtension(kind)} file here`}</Text>
				)}
			</div>
			{problem ? (
				<MessageBar intent="error" layout="multiline" className={styles.bar}>
					<MessageBarBody>{problem}</MessageBarBody>
				</MessageBar>
			) : null}
		</>
	);
};
