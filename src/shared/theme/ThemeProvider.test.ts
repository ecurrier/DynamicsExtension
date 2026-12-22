// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SETTINGS, settingsItem, type ThemePreference } from "@/shared/storage";

import { ThemeProvider } from "./ThemeProvider";

let host: HTMLElement;
let root: Root;

const prefer = (themeMode: ThemePreference): Promise<void> => settingsItem.setValue({ ...DEFAULT_SETTINGS, themeMode });

const systemIs = (dark: boolean): void => {
	vi.spyOn(window, "matchMedia").mockReturnValue({
		matches: dark,
		addEventListener: () => undefined,
		removeEventListener: () => undefined,
	} as unknown as MediaQueryList);
};

const render = (): Promise<void> =>
	act(async () => {
		root.render(createElement(ThemeProvider));
		await Promise.resolve();
	});

const expectScheme = (scheme: string): Promise<void> => vi.waitFor(() => expect(document.documentElement.style.colorScheme).toBe(scheme));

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
	document.documentElement.style.colorScheme = "";
	vi.restoreAllMocks();
});

describe("the color scheme of the page", () => {
	it.each([
		[true, "dark"],
		[false, "light"],
	])("follows the system when the preference is system (dark: %s)", async (dark, scheme) => {
		systemIs(dark);
		await prefer("system");
		await render();
		await expectScheme(scheme);
	});

	it("follows the preference against the system, and changes with it", async () => {
		systemIs(false);
		await prefer("dark");
		await render();
		await expectScheme("dark");
		await act(() => prefer("light"));
		await expectScheme("light");
	});
});
