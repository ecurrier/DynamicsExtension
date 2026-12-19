export const STEP_ROW_ATTRIBUTE = "data-registration-step";

const TREE_ITEMS = '[role="tree"] [role="treeitem"]';

const canTakeFocus = (element: Element | null): element is HTMLElement =>
	element instanceof HTMLElement && element.isConnected && element.matches('[role="treeitem"]');

export const focusStepRow = (stepId: string, opener: Element | null): void => {
	const target = canTakeFocus(opener)
		? opener
		: (document.querySelector<HTMLElement>(`[${STEP_ROW_ATTRIBUTE}="${stepId}"]`) ??
			document.querySelector<HTMLElement>(`${TREE_ITEMS}[tabindex="0"]`) ??
			document.querySelector<HTMLElement>(TREE_ITEMS));
	target?.focus();
};
