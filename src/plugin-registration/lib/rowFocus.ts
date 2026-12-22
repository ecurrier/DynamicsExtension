import { tokens, treeItemLayoutClassNames } from "@fluentui/react-components";

export const STEP_ROW_ATTRIBUTE = "data-registration-step";

export const GROUP_ROW_ATTRIBUTE = "data-registration-group";

const TREE = '[role="tree"]';

const TREE_ITEMS = `${TREE} [role="treeitem"]`;

const REVEAL_FRAMES = 120;

const HIGHLIGHT_MILLISECONDS = 2400;

const HIGHLIGHT: Keyframe[] = [
	{ backgroundColor: tokens.colorBrandBackground2 },
	{ backgroundColor: tokens.colorBrandBackground2, offset: 0.4 },
	{ backgroundColor: "transparent" },
];

const canTakeFocus = (element: Element | null): element is HTMLElement =>
	element instanceof HTMLElement && element.isConnected && element.closest(TREE) !== null;

const stepRow = (stepId: string): HTMLElement | null => document.querySelector<HTMLElement>(`[${STEP_ROW_ATTRIBUTE}="${stepId}"]`);

export const focusStepRow = (stepId: string | null, opener: Element | null): void => {
	const target = canTakeFocus(opener)
		? opener
		: ((stepId === null ? null : stepRow(stepId)) ??
			document.querySelector<HTMLElement>(`${TREE_ITEMS}[tabindex="0"]`) ??
			document.querySelector<HTMLElement>(TREE_ITEMS));
	target?.focus();
};

const groupRow = (groupKey: string): HTMLElement | null => document.querySelector<HTMLElement>(`[${GROUP_ROW_ATTRIBUTE}="${CSS.escape(groupKey)}"]`);

export const focusGroupRow = (groupKey: string): void => {
	if (!canTakeFocus(document.activeElement)) {
		focusStepRow(null, groupRow(groupKey));
	}
};

export const returnFocusTo = (opener: Element | null): void => {
	if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) {
		opener.focus();
		return;
	}
	focusStepRow(null, null);
};

const whenRowShown = (findRow: () => HTMLElement | null, onShown: (row: HTMLElement) => void): (() => void) => {
	let frame = 0;
	let left = REVEAL_FRAMES;
	const look = () => {
		const row = findRow();
		if (row) {
			onShown(row);
			return;
		}
		left -= 1;
		if (left > 0) {
			frame = requestAnimationFrame(look);
		}
	};
	frame = requestAnimationFrame(look);
	return () => cancelAnimationFrame(frame);
};

export const whenStepRowShown = (stepId: string, onShown: (row: HTMLElement) => void): (() => void) => whenRowShown(() => stepRow(stepId), onShown);

export const whenGroupRowShown = (groupKey: string, onShown: (row: HTMLElement) => void): (() => void) => whenRowShown(() => groupRow(groupKey), onShown);

export const showRow = (row: HTMLElement): void => {
	const layout = row.querySelector<HTMLElement>(`.${treeItemLayoutClassNames.root}`) ?? row;
	row.focus({ preventScroll: true });
	layout.scrollIntoView({ block: "center" });
	layout.animate(HIGHLIGHT, { duration: HIGHLIGHT_MILLISECONDS, easing: "ease-out" });
};

export const focusStepField = (container: Element | null, label: string | null): void => {
	const dialog = container?.closest<HTMLElement>('[role="dialog"]') ?? null;
	if (!dialog) {
		return;
	}
	const field = label === null ? null : dialog.querySelector<HTMLElement>(`input[aria-label="${label}"]`);
	if (field) {
		field.focus();
		return;
	}
	const held = document.activeElement;
	if (held !== dialog && dialog.contains(held)) {
		return;
	}
	dialog.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
	if (!dialog.contains(document.activeElement)) {
		dialog.focus();
	}
};
