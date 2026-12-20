import { Combobox, Field, makeStyles, mergeClasses, Option, Tag, TagGroup, Text, tokens } from "@fluentui/react-components";
import { useMemo, useState } from "react";

import { filterOptions, optionLabel, type PickerOption } from "./filterOptions";

const useStyles = makeStyles({
	root: { display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 },
	empty: { color: tokens.colorNeutralForeground3, padding: "4px 0" },
	compact: { minWidth: 0, width: "100%" },
	compactInput: { minWidth: 0, width: "100%" },
	compactTags: { flexWrap: "wrap", rowGap: tokens.spacingVerticalXXS, minWidth: 0 },
});

export type MultiSelectPickerAppearance = "field" | "compact";

interface MultiSelectPickerProps {
	label: string;
	options: PickerOption[];
	selected: string[];
	onChange: (selected: string[]) => void;
	placeholder?: string;
	disabled?: boolean;
	hint?: string;
	listClassName?: string;
	inputClassName?: string;
	appearance?: MultiSelectPickerAppearance;
	defaultOpen?: boolean;
}

export const MultiSelectPicker = ({
	label,
	options,
	selected,
	onChange,
	placeholder = "Search...",
	disabled = false,
	hint,
	listClassName,
	inputClassName,
	appearance = "field",
	defaultOpen = false,
}: MultiSelectPickerProps) => {
	const styles = useStyles();
	const [query, setQuery] = useState("");
	const visible = useMemo(() => filterOptions(options, query), [options, query]);
	const compact = appearance === "compact";
	const tags =
		selected.length > 0 ? (
			<TagGroup
				className={compact ? styles.compactTags : undefined}
				aria-label={`${label}, selected`}
				onDismiss={(_, data) => onChange(selected.filter((value) => value !== data.value))}>
				{selected.map((value) => (
					<Tag key={value} value={value} dismissible dismissIcon={{ role: "img", "aria-label": "Remove" }} size="small">
						{optionLabel(options, value)}
					</Tag>
				))}
			</TagGroup>
		) : null;

	return (
		<Field label={compact ? undefined : label} hint={hint}>
			<div className={styles.root}>
				{compact ? null : tags}
				<Combobox
					multiselect
					disabled={disabled}
					placeholder={placeholder}
					aria-label={compact ? label : undefined}
					className={compact ? styles.compact : undefined}
					input={{ className: mergeClasses(compact && styles.compactInput, inputClassName) }}
					defaultOpen={defaultOpen}
					autoFocus={defaultOpen}
					listbox={{ className: listClassName }}
					value={query}
					selectedOptions={selected}
					onChange={(event) => setQuery(event.target.value)}
					onOptionSelect={(_, data) => {
						setQuery("");
						onChange(data.selectedOptions);
					}}>
					{visible.length === 0 ? (
						<Text size={200} className={styles.empty}>
							Nothing matches that.
						</Text>
					) : (
						visible.map((option) => (
							<Option key={option.value} value={option.value} text={option.label}>
								{option.label}
							</Option>
						))
					)}
				</Combobox>
				{compact ? tags : null}
			</div>
		</Field>
	);
};
