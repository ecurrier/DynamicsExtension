import { SearchPicker, type SearchPickerProps } from "@/shared/components";

import { type ControlKind, CONTROL_SIZES } from "../lib";
import { useInPane } from "./EditingContext";
import { fittedControl } from "./measureText";

export interface QuerySearchPickerProps extends Pick<SearchPickerProps, "label" | "value" | "options" | "text" | "placeholder" | "disabled" | "onPick"> {
	kind: ControlKind;
}

export const QuerySearchPicker = ({ kind, ...picker }: QuerySearchPickerProps) => {
	const inPane = useInPane();
	return (
		<SearchPicker
			{...picker}
			appearance={inPane ? "field" : "inline"}
			listWidth="content"
			monospace={CONTROL_SIZES[kind].monospace}
			fit={(text) => fittedControl(kind, text, "picker")}
		/>
	);
};
