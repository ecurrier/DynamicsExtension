// @vitest-environment happy-dom
import { Field, FluentProvider, webLightTheme } from "@fluentui/react-components";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type SearchPickerOption } from "@/shared/lib";

import { SearchPicker, type SearchPickerProps } from "./SearchPicker";

const MESSAGES: SearchPickerOption[] = [
	{ value: "m-create", text: "Create" },
	{ value: "m-score", text: "contoso_CalculateCreditScore", secondary: "Custom API" },
	{ value: "m-delete", text: "Delete" },
	{ value: "m-update", text: "Update" },
	{ value: "m-multiple", text: "UpdateMultiple" },
];

const MANY: SearchPickerOption[] = Array.from({ length: 180 }, (_, index) => ({ value: `m${index}`, text: `Message${String(index).padStart(3, "0")}` }));

let host: HTMLElement;
let root: Root;

const render = (props: Partial<SearchPickerProps> = {}) => {
	const onPick = vi.fn<(value: string) => void>();
	act(() => {
		root.render(
			createElement(
				FluentProvider,
				{ theme: webLightTheme },
				createElement(SearchPicker, { label: "Message", value: null, options: MESSAGES, onPick, ...props })
			)
		);
	});
	return onPick;
};

const input = (): HTMLInputElement => {
	const element = host.querySelector<HTMLInputElement>('input[role="combobox"]');
	if (!element) {
		throw new Error("The picker did not render its input");
	}
	return element;
};

const control = (): HTMLElement => {
	const element = input().parentElement;
	if (!element) {
		throw new Error("The picker's input has no control around it");
	}
	return element;
};

const listbox = (): HTMLElement => {
	const element = document.querySelector<HTMLElement>('[role="listbox"]');
	if (!element) {
		throw new Error("The picker did not render its list");
	}
	return element;
};

const optionTexts = (): string[] => [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent ?? "");

const open = () => {
	act(() => {
		input().focus();
	});
};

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

const click = (text: string) => {
	const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((candidate) => candidate.textContent?.startsWith(text));
	if (!option) {
		throw new Error(`No option starts with ${text}`);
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

describe("SearchPicker as a form field", () => {
	it("is a medium, outlined control with a chevron that fills its field", () => {
		render({ value: "m-update" });
		const style = getComputedStyle(control());
		expect(input().getAttribute("aria-label")).toBe("Message");
		expect(input().value).toBe("Update");
		expect(control().querySelector("svg")).not.toBeNull();
		expect(control().style.width).toBe("");
		expect([style.width, style.minWidth, style.height]).toEqual(["100%", "0", "32px"]);
		expect([style.borderTopWidth, style.borderTopStyle, style.borderRadius]).toEqual(["1px", "solid", "4px"]);
		expect(getComputedStyle(input()).fontSize).toBe("14px");
		expect(input().title).toBe("");
	});

	it("gives its list the width of the field unless the list is sized by its content", () => {
		render();
		open();
		expect([getComputedStyle(listbox()).minWidth, getComputedStyle(listbox()).maxWidth]).toEqual(["220px", ""]);
		render({ listWidth: "content" });
		expect([getComputedStyle(listbox()).minWidth, getComputedStyle(listbox()).maxWidth]).toEqual(["220px", "420px"]);
	});

	it("opens on focus with every option and marks the current one", () => {
		render({ value: "m-update" });
		expect(input().getAttribute("aria-expanded")).toBe("false");
		open();
		expect(input().getAttribute("aria-expanded")).toBe("true");
		expect(input().value).toBe("");
		expect(input().placeholder).toBe("Update");
		expect(optionTexts()).toEqual(["Create", "contoso_CalculateCreditScoreCustom API", "Delete", "Update", "UpdateMultiple"]);
		const selected = [...document.querySelectorAll('[role="option"][aria-selected="true"]')].map((option) => option.textContent);
		expect(selected).toEqual(["Update"]);
	});

	it("filters as the user types, ranks names that start with the text first, and highlights the match", () => {
		render();
		open();
		type("upd");
		expect(optionTexts()).toEqual(["Update", "UpdateMultiple"]);
		expect([...document.querySelectorAll("mark")].map((mark) => mark.textContent)).toEqual(["Upd", "Upd"]);
		type("custom");
		expect(optionTexts()).toEqual(["contoso_CalculateCreditScoreCustom API"]);
		type("d");
		expect(optionTexts()).toEqual(["Delete", "contoso_CalculateCreditScoreCustom API", "Update", "UpdateMultiple"]);
		type("nothing");
		expect(optionTexts()).toEqual(["No matches"]);
	});

	it("picks with a click and closes", () => {
		const onPick = render();
		open();
		type("del");
		click("Delete");
		expect(onPick).toHaveBeenCalledExactlyOnceWith("m-delete");
		expect(input().getAttribute("aria-expanded")).toBe("false");
	});

	it("picks with the arrow keys and Enter", () => {
		const onPick = render();
		open();
		type("update");
		press("ArrowDown");
		press("Enter");
		expect(onPick).toHaveBeenCalledExactlyOnceWith("m-multiple");
	});

	it("restores the current value when the user leaves with Escape", () => {
		const onPick = render({ value: "m-create" });
		open();
		type("upd");
		press("Escape");
		expect(onPick).not.toHaveBeenCalled();
		expect(input().getAttribute("aria-expanded")).toBe("false");
		expect(input().value).toBe("Create");
	});

	it("does not pick the value that is already chosen", () => {
		const onPick = render({ value: "m-create" });
		open();
		click("Create");
		expect(onPick).not.toHaveBeenCalled();
	});

	it("renders at most fifty options and says how many more there are", () => {
		render({ options: MANY });
		open();
		const texts = optionTexts();
		expect(texts).toHaveLength(51);
		expect(texts.at(-1)).toBe("130 more. Type more to find them.");
		type("message17");
		expect(optionTexts()).toEqual([
			"Message170",
			"Message171",
			"Message172",
			"Message173",
			"Message174",
			"Message175",
			"Message176",
			"Message177",
			"Message178",
			"Message179",
		]);
	});

	it("shows the placeholder, or the given text for a value that is not among the options", () => {
		render({ placeholder: "Type to find a message" });
		expect(input().value).toBe("");
		expect(input().placeholder).toBe("Type to find a message");
		render({ value: "m-gone", text: "RetiredMessage" });
		expect(input().value).toBe("RetiredMessage");
	});

	it("is the control of a Fluent Field around it, which gives it the required mark and the error", () => {
		const picker = createElement(SearchPicker, { label: "Message", value: null, options: MESSAGES, onPick: () => undefined });
		act(() => {
			root.render(
				createElement(
					FluentProvider,
					{ theme: webLightTheme },
					createElement(Field, { label: "Message", required: true, validationMessage: "Select a message." }, picker)
				)
			);
		});
		const label = host.querySelector("label");
		expect(label?.textContent).toContain("Message");
		expect(label?.htmlFor).toBe(input().id);
		expect(input().getAttribute("aria-label")).toBe("Message");
		expect(input().required).toBe(true);
		expect(input().getAttribute("aria-invalid")).toBe("true");
		expect(getComputedStyle(control()).width).toBe("100%");
	});

	it("can be disabled", () => {
		render({ disabled: true });
		expect(input().disabled).toBe(true);
	});
});

describe("SearchPicker inline", () => {
	it("is a small, underlined control as wide as the fit says, with the whole text as a tooltip when it is cut", () => {
		const fit = vi.fn((text: string) => ({ width: text.length * 10, clipped: text.length > 6 }));
		render({ appearance: "inline", value: "m-update", fit });
		expect(fit).toHaveBeenLastCalledWith("Update");
		expect(control().style.width).toBe("60px");
		expect(input().title).toBe("");
		render({ appearance: "inline", value: "m-multiple", fit });
		expect(control().style.width).toBe("140px");
		expect(input().title).toBe("UpdateMultiple");
	});

	it("fits the placeholder when nothing is chosen", () => {
		const fit = vi.fn(() => ({ width: 90, clipped: false }));
		render({ appearance: "inline", fit, placeholder: "(select a Table)" });
		expect(fit).toHaveBeenLastCalledWith("(select a Table)");
	});

	it("is small and underlined, with a list sized by its content", () => {
		render({ appearance: "inline", value: "m-update" });
		const style = getComputedStyle(control());
		expect([style.height, style.minWidth, style.flexShrink, style.borderRadius]).toEqual(["24px", "unset", "0", "0px"]);
		expect(style.borderTopWidth).toBe("");
		expect(getComputedStyle(input()).fontSize).toBe("12px");
		open();
		expect(getComputedStyle(listbox()).maxWidth).toBe("420px");
	});

	it("uses the monospace font when asked", () => {
		render({ appearance: "inline", value: "m-update" });
		const plain = getComputedStyle(input()).fontFamily;
		render({ appearance: "inline", value: "m-update", monospace: true });
		expect(getComputedStyle(input()).fontFamily).not.toBe(plain);
	});
});
