// @vitest-environment happy-dom
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type PickerOption } from "./filterOptions";
import { MultiSelectPicker } from "./MultiSelectPicker";

const COLUMNS: PickerOption[] = [
	{ value: "creditlimit", label: "creditlimit", description: "Credit Limit" },
	{ value: "creditonhold", label: "creditonhold", description: "Credit Hold" },
	{ value: "name", label: "name", description: "Account Name" },
	{ value: "ownerid", label: "ownerid", description: "Owner" },
];

let host: HTMLElement;
let root: Root;

const render = (initial: string[] = []) => {
	const onChange = vi.fn<(selected: string[]) => void>();
	const Harness = () => {
		const [selected, setSelected] = useState(initial);
		return createElement(MultiSelectPicker, {
			label: "Filtering columns",
			options: COLUMNS,
			selected,
			onChange: (next: string[]) => {
				onChange(next);
				setSelected(next);
			},
		});
	};
	act(() => {
		root.render(createElement(FluentProvider, { theme: webLightTheme }, createElement(Harness)));
	});
	return onChange;
};

const input = (): HTMLInputElement => {
	const element = host.querySelector<HTMLInputElement>('input[role="combobox"]');
	if (!element) {
		throw new Error("The picker did not render its input");
	}
	return element;
};

const OPTION = '[role="menuitemcheckbox"]';

const optionTexts = (): string[] => [...document.querySelectorAll(OPTION)].map((option) => option.textContent ?? "");

const selectedTexts = (): string[] => [...document.querySelectorAll(`${OPTION}[aria-checked="true"]`)].map((option) => option.textContent ?? "");

const type = (text: string) => {
	const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
	act(() => {
		setValue?.call(input(), text);
		input().dispatchEvent(new Event("input", { bubbles: true }));
	});
};

const press = (key: string) => {
	act(() => {
		input().dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
	});
};

const open = () => {
	act(() => {
		input().focus();
	});
	press("ArrowDown");
};

const click = (text: string) => {
	const option = [...document.querySelectorAll<HTMLElement>(OPTION)].find((candidate) => candidate.textContent === text);
	if (!option) {
		throw new Error(`No option reads ${text}`);
	}
	act(() => {
		option.click();
	});
};

beforeEach(() => {
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
});

afterEach(() => {
	act(() => {
		root.unmount();
	});
	host.remove();
});

describe("MultiSelectPicker", () => {
	it("filters the list as the user types", () => {
		render();
		open();
		expect(optionTexts()).toEqual(["creditlimit", "creditonhold", "name", "ownerid"]);
		type("credit");
		expect(optionTexts()).toEqual(["creditlimit", "creditonhold"]);
		type("owner");
		expect(optionTexts()).toEqual(["ownerid"]);
	});

	it("clears the typed text when a value is chosen, and keeps the list open with the focus in the input", () => {
		const onChange = render();
		open();
		type("creditl");
		click("creditlimit");
		expect(onChange).toHaveBeenLastCalledWith(["creditlimit"]);
		expect(input().value).toBe("");
		expect(input().getAttribute("aria-expanded")).toBe("true");
		expect(document.activeElement).toBe(input());
		expect(optionTexts()).toEqual(["creditlimit", "creditonhold", "name", "ownerid"]);
		expect(selectedTexts()).toEqual(["creditlimit"]);
	});

	it("takes a second value typed straight after the first", () => {
		const onChange = render();
		open();
		type("creditl");
		click("creditlimit");
		type("na");
		expect(optionTexts()).toEqual(["name"]);
		click("name");
		expect(onChange).toHaveBeenLastCalledWith(["creditlimit", "name"]);
		expect(input().value).toBe("");
		expect(selectedTexts()).toEqual(["creditlimit", "name"]);
	});

	it("clears the typed text when a value is chosen with the keyboard", () => {
		const onChange = render();
		open();
		type("owner");
		press("ArrowDown");
		press("Enter");
		expect(onChange).toHaveBeenLastCalledWith(["ownerid"]);
		expect(input().value).toBe("");
		expect(input().getAttribute("aria-expanded")).toBe("true");
	});

	it("clears the typed text when a value is removed from the list", () => {
		const onChange = render(["name", "ownerid"]);
		open();
		type("na");
		click("name");
		expect(onChange).toHaveBeenLastCalledWith(["ownerid"]);
		expect(input().value).toBe("");
		expect(selectedTexts()).toEqual(["ownerid"]);
	});

	it("names the selected values, and says that a press removes one", () => {
		render(["name"]);
		const group = host.querySelector('[aria-label="Filtering columns, selected"]');
		expect(group?.querySelector("button")?.textContent).toBe("name");
		expect(group?.querySelector('button [role="img"]')?.getAttribute("aria-label")).toBe("Remove");
	});

	it("keeps the typed text while nothing is chosen", () => {
		render();
		open();
		type("credit");
		expect(input().value).toBe("credit");
	});
});
