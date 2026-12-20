import { type ExtensionSettings, type ThemePreference } from "@/shared/storage";

type KeysOfType<T> = {
	[K in keyof ExtensionSettings]: ExtensionSettings[K] extends T ? K : never;
}[keyof ExtensionSettings];

export type ToggleSettingKey = KeysOfType<boolean>;
export type ThemeSettingKey = KeysOfType<ThemePreference>;

interface SettingBase {
	section: string;
	title: string;
	label: string;
	tooltip: string;
}

export interface ToggleSetting extends SettingBase {
	kind: "toggle";
	key: ToggleSettingKey;
}

export interface ChoiceOptionDefinition<T extends string> {
	value: T;
	label: string;
	description: string;
}

export interface ThemeSetting extends SettingBase {
	kind: "choice";
	key: ThemeSettingKey;
	options: ChoiceOptionDefinition<ThemePreference>[];
}

export type SettingDefinition = ToggleSetting | ThemeSetting;

export const SETTING_SECTIONS = ["Extension", "Utilities", "Forms", "Security Management", "Environment Variables", "Plug-ins"] as const;

export const SETTING_DEFINITIONS: SettingDefinition[] = [
	{
		kind: "choice",
		key: "themeMode",
		section: "Extension",
		title: "Appearance",
		label: "Colour theme used by every Power Tools window",
		tooltip:
			"Match browser follows your browser and operating system setting, which means light unless you have asked for dark. Light and Dark ignore that and stay put.",
		options: [
			{ value: "system", label: "Match browser", description: "Follow your browser and system preference" },
			{ value: "light", label: "Light", description: "Always use the light theme" },
			{ value: "dark", label: "Dark", description: "Always use the dark theme" },
		],
	},
	{
		kind: "toggle",
		key: "openLastVisitedArea",
		section: "Extension",
		title: "Open Last Visited Page",
		label: "When the extension is opened, return to the last page you used",
		tooltip:
			"On by default. The last area you visited is remembered across the popup, the pinned window and the side panel, so moving between them keeps you where you were. Turn this off to open on the Admin area every time.",
	},
	{
		kind: "toggle",
		key: "openSidePanelOnActionClick",
		section: "Extension",
		title: "Open In Side Panel",
		label: "Clicking the Power Tools icon opens the side panel instead of the popup",
		tooltip:
			"When enabled, the toolbar icon docks Power Tools in the browser side panel, where it stays open while you move between records. The popup is no longer opened by the icon, and the pinned window is still available from the side panel.",
	},
	{
		kind: "toggle",
		key: "makerPortalUseCurrentEnvironment",
		section: "Utilities",
		title: "Open Maker Portal",
		label: "Default to the current environment when opening the maker portal",
		tooltip: "When enabled, the Maker Portal URL is selected automatically from your current environment instead of prompting",
	},
	{
		kind: "toggle",
		key: "controlEditorUseDefaultSolution",
		section: "Utilities",
		title: "Open Form/View Editor",
		label: "Default to the Default Solution when opening the control editor",
		tooltip: "When enabled, controls open in the Default Solution. When disabled, you are prompted to pick an unmanaged solution",
	},
	{
		kind: "toggle",
		key: "webResourceUseDefaultSolution",
		section: "Utilities",
		title: "Open Web Resource",
		label: "Default to the Default Solution when opening a web resource from Form Diagnostics",
		tooltip: "When enabled, web resources open in the Default Solution. When disabled, you are prompted to pick an unmanaged solution",
	},
	{
		kind: "toggle",
		key: "adminCenterUseCurrentEnvironment",
		section: "Utilities",
		title: "Open Admin Center",
		label: "Default to the current environment when opening the admin center",
		tooltip: "When enabled, the Power Platform Admin Center URL is selected automatically from your current environment",
	},
	{
		kind: "toggle",
		key: "formsRequireSaveConfirmation",
		section: "Forms",
		title: "Save Form XML",
		label: "Require confirmation before saving form XML",
		tooltip: "When enabled, a confirmation dialog appears before the form XML is overwritten in Dataverse",
	},
	{
		kind: "toggle",
		key: "securityRequireRemovalConfirmation",
		section: "Security Management",
		title: "Apply Security Role Changes",
		label: "Require confirmation when removing a user's security roles",
		tooltip: "When enabled, a confirmation dialog appears before security roles are removed from a user",
	},
	{
		kind: "toggle",
		key: "environmentVariablesRequireSaveConfirmation",
		section: "Environment Variables",
		title: "Save Variable Values",
		label: "Require confirmation before saving or removing an environment variable value",
		tooltip: "When enabled, a confirmation dialog appears before a current value is written to or removed from Dataverse",
	},
	{
		kind: "toggle",
		key: "pluginStepsRequireToggleConfirmation",
		section: "Plug-ins",
		title: "Enable or Disable Steps",
		label: "Require confirmation before enabling or disabling plug-in steps",
		tooltip:
			"When enabled, a confirmation dialog appears before Plug-in Registration or the Trace Viewer enables or disables a plug-in step for every user",
	},
];
