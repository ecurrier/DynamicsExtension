// @vitest-environment happy-dom
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DialogProvider, useConfirm } from "./DialogProvider";

let host: HTMLElement;
let root: Root;

const Asker = ({ onAnswer }: { onAnswer: (answer: boolean) => void }) => {
	const confirm = useConfirm();
	return createElement("button", { id: "asker", onClick: () => void confirm({ content: "Enable it?", confirmLabel: "Enable" }).then(onAnswer) }, "Ask");
};

const asker = (): HTMLElement => {
	const element = host.querySelector<HTMLElement>("#asker");
	if (!element) {
		throw new Error("The button that asks is not in the page");
	}
	return element;
};

const dialogButton = (text: string): HTMLElement | undefined =>
	[...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find((button) => button.textContent === text);

const answerWith = async (text: string): Promise<void> => {
	act(() => {
		asker().focus();
		asker().click();
	});
	await vi.waitFor(() => expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull());
	await act(async () => {
		dialogButton(text)?.click();
		await Promise.resolve();
	});
	await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
};

beforeEach(() => {
	(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	vi.spyOn(Element.prototype, "animate").mockReturnValue(null as unknown as Animation);
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
});

afterEach(() => {
	act(() => {
		root.unmount();
	});
	host.remove();
	vi.restoreAllMocks();
});

describe("the confirmation", () => {
	it.each([
		["Cancel", false],
		["Enable", true],
	])("returns the focus to the control that asked after %s", async (text, expected) => {
		const onAnswer = vi.fn<(answer: boolean) => void>();
		act(() => {
			root.render(createElement(FluentProvider, { theme: webLightTheme }, createElement(DialogProvider, null, createElement(Asker, { onAnswer }))));
		});
		await answerWith(text);
		expect(onAnswer).toHaveBeenCalledWith(expected);
		expect(document.activeElement).toBe(asker());
	});
});
