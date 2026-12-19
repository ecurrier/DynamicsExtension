import { Button, Field, Input, makeStyles, mergeClasses, Text, tokens } from "@fluentui/react-components";
import { Add16Regular, Dismiss16Regular } from "@fluentui/react-icons";
import { useMemo, useRef, useState } from "react";

import { MultiSelectPicker, SearchPicker } from "@/shared/components";
import { type ConnectionTarget } from "@/shared/connections";
import {
	type ImageEdit,
	type ImageProblem,
	type ImageProblems,
	imageTypesFor,
	newStepImage,
	withImageEdit,
	withNewImage,
	withoutImage,
} from "@/shared/lib/pluginRegistration";
import { type ImageType, type QueryColumn, type RegistrationImage, type StepDraft, type StepDraftChange } from "@/shared/types";

import { useTableColumns } from "./hooks";
import {
	addImageLabel,
	columnOptions,
	imageColumnsPlaceholder,
	imagesStatusText,
	imageTypeFromPicker,
	imageTypeOptions,
	imageTypeText,
	removeImageLabel,
} from "./lib";

const NARROW_FORM = "@container (max-width: 460px)";

const ROW_COLUMNS = "120px 140px minmax(0, 1fr) 32px";

const useStyles = makeStyles({
	root: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalXS,
		minWidth: 0,
	},
	head: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		columnGap: tokens.spacingHorizontalS,
		minHeight: "24px",
	},
	quiet: {
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase200,
	},
	spacer: {
		flexGrow: 1,
	},
	rows: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalS,
		minWidth: 0,
	},
	row: {
		display: "grid",
		gridTemplateColumns: ROW_COLUMNS,
		columnGap: tokens.spacingHorizontalS,
		rowGap: tokens.spacingVerticalXS,
		alignItems: "start",
		minWidth: 0,
		[NARROW_FORM]: {
			gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) 32px",
		},
	},
	labels: {
		marginTop: tokens.spacingVerticalXXS,
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase200,
		[NARROW_FORM]: {
			display: "none",
		},
	},
	fill: {
		width: "100%",
		minWidth: 0,
	},
	columns: {
		minWidth: 0,
		[NARROW_FORM]: {
			gridColumnStart: 1,
			gridColumnEnd: 3,
		},
	},
	remove: {
		[NARROW_FORM]: {
			gridColumnStart: 3,
			gridRowStart: 1,
		},
	},
	allColumns: {
		"::placeholder": {
			color: tokens.colorStatusWarningForeground1,
		},
	},
	columnList: {
		maxHeight: "280px",
	},
	problem: {
		gridColumnStart: 1,
		gridColumnEnd: -1,
		color: tokens.colorPaletteRedForeground1,
		fontSize: tokens.fontSizeBase200,
		lineHeight: tokens.lineHeightBase200,
	},
});

interface ImageRowProps {
	image: RegistrationImage;
	draft: StepDraft;
	columns: readonly QueryColumn[] | undefined;
	problem: ImageProblem | undefined;
	opensColumns: boolean;
	onEdit: (edit: ImageEdit) => void;
	onRemove: () => void;
}

const ImageRow = ({ image, draft, columns, problem, opensColumns, onEdit, onRemove }: ImageRowProps) => {
	const styles = useStyles();
	const columnChoices = useMemo(() => columnOptions(columns, image.columns), [columns, image.columns]);

	const pickType = (value: string) => {
		const type = imageTypeFromPicker(value);
		if (type) {
			onEdit({ type });
		}
	};

	return (
		<div role="group" aria-label={`Image ${image.entityAlias}`} className={styles.row}>
			<Field validationState={problem?.type ? "error" : "none"}>
				<SearchPicker
					label="Image type"
					value={image.type}
					text={imageTypeText(image.type)}
					options={imageTypeOptions(draft, image.type)}
					onPick={pickType}
				/>
			</Field>
			<Field validationState={problem?.entityAlias ? "error" : "none"}>
				<Input
					className={styles.fill}
					aria-label="Entity alias"
					spellCheck={false}
					value={image.entityAlias}
					onChange={(_, data) => onEdit({ entityAlias: data.value })}
				/>
			</Field>
			<div className={styles.columns}>
				<MultiSelectPicker
					appearance="compact"
					label="Columns"
					options={columnChoices}
					selected={image.columns}
					placeholder={imageColumnsPlaceholder(image)}
					inputClassName={image.columns.length === 0 ? styles.allColumns : undefined}
					listClassName={styles.columnList}
					disabled={draft.table === null}
					defaultOpen={opensColumns && draft.table !== null}
					onChange={(selected) => onEdit({ columns: selected })}
				/>
			</div>
			<Button className={styles.remove} appearance="subtle" icon={<Dismiss16Regular />} aria-label={removeImageLabel(image)} onClick={onRemove} />
			{problem?.type ? (
				<Text role="alert" className={styles.problem}>
					{problem.type}
				</Text>
			) : null}
			{problem?.entityAlias ? (
				<Text role="alert" className={styles.problem}>
					{problem.entityAlias}
				</Text>
			) : null}
		</div>
	);
};

interface StepImagesProps {
	draft: StepDraft;
	onChange: (change: StepDraftChange) => void;
	connection: ConnectionTarget;
	problems: ImageProblems | undefined;
}

export const StepImages = ({ draft, onChange, connection, problems }: StepImagesProps) => {
	const styles = useStyles();
	const columns = useTableColumns(connection, draft.table);
	const [added, setAdded] = useState<string | null>(null);
	const section = useRef<HTMLElement>(null);
	const status = imagesStatusText(draft);

	const add = (type: ImageType) => {
		const image = newStepImage({ type, message: draft.message, images: draft.images });
		setAdded(image.id);
		onChange(withNewImage(image));
	};

	const remove = (id: string) => {
		section.current?.focus();
		onChange(withoutImage(id));
	};

	return (
		<section ref={section} tabIndex={-1} className={styles.root} aria-label="Images">
			<div className={styles.head}>
				<Text weight="semibold">Images</Text>
				{status ? <span className={styles.quiet}>{status}</span> : null}
				<span className={styles.spacer} />
				{imageTypesFor(draft.message, draft.stage).map((type) => (
					<Button key={type} size="small" appearance="subtle" icon={<Add16Regular />} aria-label={addImageLabel(type)} onClick={() => add(type)}>
						{imageTypeText(type)}
					</Button>
				))}
			</div>
			{draft.images.length > 0 ? (
				<div className={styles.rows}>
					<div className={mergeClasses(styles.row, styles.labels)} aria-hidden="true">
						<span>Image type</span>
						<span>Entity alias</span>
						<span>Columns</span>
					</div>
					{draft.images.map((image) => (
						<ImageRow
							key={image.id}
							image={image}
							draft={draft}
							columns={columns.data}
							problem={problems?.[image.id]}
							opensColumns={image.id === added}
							onEdit={(edit) => onChange(withImageEdit(image.id, edit))}
							onRemove={() => remove(image.id)}
						/>
					))}
				</div>
			) : null}
		</section>
	);
};
